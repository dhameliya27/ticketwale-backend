const errorMessage = require("../../../common/errorMessage");
const { randomBytes } = require("node:crypto");
const bcrypt = require("bcrypt");
const { Types } = require("mongoose");
const Organization = require("../../../model/organizer.model");
const Auth = require("../../../model/auth.model");
const { uniqueNumber } = require("../../../common/commonFunction");
const { LEGACY_AUTH_ROLES, WEBSITE_ROLES } = require("../constants/roles");
const { ORGANIZER_STATUS, isActiveAccount } = require("../constants/organizerStatus");
const { revokePrincipal } = require("../middleware/session");
const assets = require("../utils/organizerAssets");
const { EventImageError } = require("../utils/eventImages");
const { operations, writeConcern, withOrganizerWrite } = require("../utils/organizerOperations");
const { identities, readIdentity, matchVerifiedIdentifier } = require("../utils/websiteIdentity");
const { sendOrganizerActivation } = require("../utils/websiteDelivery");
const { queryTimeout, ensureIdentityIndexes, findDuplicateIdentity, ownerStages, findOrganizer, organizerInfo, searchFilter } = require("../utils/management");
const duplicateOrganizer = () => ({ success: false, status: 409, message: "An account already uses this contact email or phone." });
const organizerReservation = {
    websiteManagedOrganizer: true,
    role: { $exists: false },
    is_status: false,
    org_id: null,
    organization_id: { $type: "objectId" },
};
const standaloneWriteConcern = { w: 1, j: true };
const profileKeys = ["logo", "t_c", "notes", "contact_person", "contact_email", "contact_phone"];
const contactEmailIndexes = new WeakMap();

function ensureOrganizerContactEmails() {
    const db = Organization.db.db;
    if (!contactEmailIndexes.has(db)) {
        const index = Organization.collection.createIndex({ contact_email: 1 }, {
            name: "v1_organizer_contact_email",
            unique: true,
            collation: { locale: "en", strength: 2 },
            partialFilterExpression: { contact_email: { $type: "string" } },
        }).catch((error) => {
            contactEmailIndexes.delete(db);
            throw error;
        });
        contactEmailIndexes.set(db, index);
    }
    return contactEmailIndexes.get(db);
}

async function profileChanges(id, body, image, written) {
    const changes = Object.fromEntries(profileKeys.filter((key) => body[key] !== undefined).map((key) => [key, body[key]]));
    if (image) {
        const key = String(id);
        if (!written.has(key)) {
            written.set(key, await assets.writeLogo(id, image));
        }
        changes.logo = written.get(key);
    }
    return changes;
}

async function cleanAssets(references) {
    for (const reference of references) {
        if (!reference) {
            continue;
        }
        await assets.removeAsset(reference).catch(() => console.error("Could not remove an unreferenced organizer logo."));
    }
}

async function finishOrganizerReservation(owner, body, session, image, written) {
    if (!await Auth.exists({ _id: owner._id, ...organizerReservation }).session(session ?? null).maxTimeMS(queryTimeout)) {
        return undefined;
    }
    const link = { _id: owner.organization_id, authId: owner._id };
    const now = new Date();
    const organization = await Organization.findOneAndUpdate(link, {
        $setOnInsert: {
            orgId: await uniqueNumber("org"),
            name: owner.name,
            initialEventName: body.eventName,
            createdAt: now,
            updatedAt: now,
        },
    }, {
        new: true,
        upsert: true,
        runValidators: true,
        timestamps: false,
        ...(session ? { session } : { writeConcern: standaloneWriteConcern }),
    })
        .select("+initialEventName")
        .maxTimeMS(queryTimeout);
    if (organization.name !== owner.name || organization.initialEventName !== body.eventName) {
        return undefined;
    }
    const profile = await profileChanges(organization._id, body, image, written);
    const previousLogo = assets.logoPath(organization._id, organization.logo);
    organization.set(profile);
    await organization.save(session ? { session } : { writeConcern: standaloneWriteConcern });
    if (!session && previousLogo !== organization.logo) {
        await cleanAssets([previousLogo]);
    }
    // Keep the reservation protected if another request finished it during bcrypt.
    owner.$where = {
        ...organizerReservation,
        organization_id: organization._id,
        name: owner.name,
        email: owner.email,
        phone: owner.phone,
        status: owner.status,
        password: owner.password,
    };
    owner.role = LEGACY_AUTH_ROLES.ORGANIZER;
    owner.is_status = true;
    owner.password = body.password;
    await owner.save(session ? { session } : standaloneWriteConcern);
    return organizerInfo(organization, owner);
}

async function saveOrganizer(body, session, image, written) {
    const { contact_person: name, contact_email: email, contact_phone: phone, password, eventName, status } = body;
    const reserved = await Auth.findOne({
        ...organizerReservation,
        name,
        email,
        phone,
        status,
    })
        .session(session ?? null)
        .maxTimeMS(queryTimeout);
    if (await findDuplicateIdentity(Auth, { email, phone }, session, reserved?._id)) {
        return undefined;
    }
    if (reserved) {
        const finish = () => finishOrganizerReservation(reserved, body, session, image, written);
        if (session) {
            return finish();
        }
        return withOrganizerWrite(reserved.organization_id, finish);
    }
    const owner = new Auth({
        authId: await uniqueNumber("auth"),
        organization_id: new Types.ObjectId(),
        role: session ? LEGACY_AUTH_ROLES.ORGANIZER : undefined,
        name,
        email,
        phone,
        // The legacy login checks passwords even on inactive accounts.
        password: session ? password : randomBytes(32).toString("base64url"),
        status,
        is_status: Boolean(session),
        websiteManagedOrganizer: true,
    });
    if (!session) {
        await owner.save(standaloneWriteConcern);
        return withOrganizerWrite(owner.organization_id, () => finishOrganizerReservation(owner, body, undefined, image, written));
    }
    const organization = new Organization({
        _id: owner.organization_id,
        orgId: await uniqueNumber("org"),
        name,
        authId: owner._id,
        initialEventName: eventName,
        ...await profileChanges(owner.organization_id, body, image, written),
    });
    await organization.save({ session });
    await owner.save({ session });
    return organizerInfo(organization, owner);
}

exports.createOrganizer = async (body, file) => {
    const written = new Map();
    let settled = false;
    try {
        const image = await assets.prepareLogo(file);
        const topology = await Auth.db.db.admin().command({ hello: 1 });
        const supportsTransactions = topology.setName || topology.msg === "isdbgrid";
        if (!supportsTransactions && topology.isWritablePrimary !== true) {
            return { success: false, status: 503, message: "Organizer creation requires a writable database." };
        }
        await ensureIdentityIndexes(Auth, { websiteManagedOrganizer: true });
        await ensureOrganizerContactEmails();
        let created;
        if (supportsTransactions) {
            await Auth.db.transaction(async (session) => {
                created = await saveOrganizer(body, session, image, written);
            });
        }
        else {
            created = await saveOrganizer(body, undefined, image, written);
        }
        settled = true;
        if (created?.success === false) {
            return created;
        }
        return created
            ? { success: true, status: 201, message: "Organizer created.", data: created }
            : duplicateOrganizer();
    } catch (error) {
        if (error instanceof EventImageError) {
            return { success: false, status: 400, message: error.message };
        }
        if (error.code === 11000 || error.name === "DocumentNotFoundError") {
            return duplicateOrganizer();
        }
        console.error("V1 management storage error", "createOrganizer");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
    finally {
        if (settled) {
            await cleanAssets(written.values());
        }
    }
};
const organizerAccountFilter = (id) => ({
    organization_id: id,
    role: LEGACY_AUTH_ROLES.ORGANIZER,
    org_id: null,
});

function registrationInfo(identity, owner) {
    if (!identity) {
        return null;
    }
    return {
        registeredAt: identity.registeredAt,
        emailVerified: matchVerifiedIdentifier(identity, owner, "email", identity.email),
        phoneVerified: matchVerifiedIdentifier(identity, owner, "sms", identity.phone),
    };
}

async function updateRegisteredOrganizer(organization, owner, identity, status, sendActivation) {
    const { ACTIVE, DISABLED } = ORGANIZER_STATUS;
    const registration = registrationInfo(identity, owner);
    const current = organizerInfo(organization, owner);
    if (current.status === status) {
        return { success: true, status: 200, message: "Organizer status updated.", data: { ...current, registration } };
    }
    const activating = status === ACTIVE;
    const currentlyActive = isActiveAccount(owner);
    const identityFilter = { _id: owner._id, role: WEBSITE_ROLES.ORGANIZER, state: "ready" };
    const accountUpdate = { status, is_status: activating };
    if (activating) {
        if (!registration.emailVerified ||
            !/^\$2[ab]\$\d\d\$[./A-Za-z0-9]{53}$/.test(identity.pendingPasswordHash ?? "")) {
            return {
                success: false,
                status: 409,
                message: "The organizer's credentials or verified contact could not be confirmed."
            };
        }
        accountUpdate.password = identity.pendingPasswordHash;
    }
    else if (status === DISABLED) {
        if (currentlyActive) {
            // Stage the active credential before closing access so a retry can safely publish a replacement.
            const staged = await identities().updateOne(identityFilter, {
                $set: { pendingPasswordHash: owner.password, approvedAt: identity.approvedAt ?? new Date() },
            }, { writeConcern });
            if (!staged.matchedCount) {
                return { success: false, status: 409, message: "The registration changed. Refresh and try again." };
            }
            accountUpdate.password = await bcrypt.hash(randomBytes(32).toString("base64url"), 10);
        }
        accountUpdate.tokens = [];
    }
    const updated = await Auth.findOneAndUpdate({ _id: owner._id, ...organizerAccountFilter(organization._id), status: owner.status ?? null,
        is_status: owner.is_status, email: owner.email, phone: owner.phone, password: owner.password }, { $set: accountUpdate }, { new: true, runValidators: true, writeConcern }).select("name email phone status is_status").maxTimeMS(queryTimeout).lean();
    if (!updated) {
        return { success: false, status: 409, message: "The organizer account changed. Refresh and try again." };
    }
    const data = { ...organizerInfo(organization, updated), registration };
    if (!activating) {
        revokePrincipal(String(owner._id));
    }
    else {
        await identities().updateOne({ ...identityFilter, pendingPasswordHash: identity.pendingPasswordHash }, {
            $set: { approvedAt: identity.approvedAt ?? new Date() }, $unset: { pendingPasswordHash: "" },
        }, { writeConcern }).catch(() => console.error("V1 could not finalize Organizer approval metadata."));
        if (!identity.approvedAt) {
            const delivery = await sendActivation({
                email: updated.email, name: updated.name, phoneVerified: registration.phoneVerified,
            }).catch(() => ({ status: "failed" }));
            data.activationNotification = delivery?.status ?? "failed";
        }
    }
    return { success: true, status: 200, message: "Organizer status updated.", data: data };
}

async function syncStandaloneContact(operation) {
    const { _id, operationId, contactEdit } = operation;
    const { ownerId, authBefore, orgBefore, editedAt, account, profile, clearEvent, previousLogo, uploadedLogo } = contactEdit;
    const scope = { _id: ownerId, ...organizerAccountFilter(_id) };
    const options = { runValidators: true, timestamps: false, writeConcern };
    const lock = { _id, operationId, state: "contactSync" };
    // Both writes are guarded by the versions accepted during validation. A restart or
    // concurrent retry can replay the same intent without overwriting a later edit.
    const organizerScope = { _id, authId: ownerId };
    let orgWrite;
    try {
        // Claim the unique organization email before exposing a new Auth email.
        orgWrite = await Organization.updateOne({ ...organizerScope, updatedAt: orgBefore }, { $set: { ...profile, updatedAt: editedAt }, ...(clearEvent && { $unset: { initialEventName: "" } }) }, options).maxTimeMS(queryTimeout);
    } catch (error) {
        if (error.code === 11000) {
            await operations().deleteOne(lock, { writeConcern });
            await cleanAssets([uploadedLogo]);
            return duplicateOrganizer();
        }
        throw error;
    }
    if (!orgWrite.matchedCount && !await Organization.exists({ ...organizerScope, ...profile, updatedAt: editedAt,
        ...(clearEvent && { initialEventName: { $exists: false } }) }).maxTimeMS(queryTimeout)) {
        throw new Error("Organization changed during contact synchronization.");
    }
    const authWrite = await Auth.updateOne({ ...scope, updatedAt: authBefore }, { $set: { ...account, updatedAt: editedAt } }, options).maxTimeMS(queryTimeout);
    if (!authWrite.matchedCount && !await Auth.exists({ ...scope, ...account, updatedAt: editedAt }).maxTimeMS(queryTimeout)) {
        throw new Error("Organizer account changed during contact synchronization.");
    }
    if (account.email || account.status === ORGANIZER_STATUS.DISABLED) {
        revokePrincipal(String(ownerId));
    }
    if (previousLogo && Object.hasOwn(profile, "logo") && previousLogo !== profile.logo) {
        await cleanAssets([previousLogo]);
    }
    await operations().deleteOne(lock, { writeConcern });
}

exports.getAllOrganizers = async (query) => {
    try {
        const { organizationId, page, pageSize, status } = query;
        const statusFilter = status
            ? { $match: { websiteStatus: status } }
            : { $match: {} };
        const [result] = await Organization.aggregate([
            ...(organizationId
                ? [{ $match: { _id: new Types.ObjectId(organizationId) } }]
                : []),
            ...ownerStages(),
            {
                $match: searchFilter(query.q, [
                    "contact_person",
                    "owner.name",
                    "owner.email",
                    "contact_phone",
                    "owner.phone",
                    "name",
                    "initialEventName",
                ]),
            },
            {
                $set: {
                    websiteStatus: {
                        $switch: {
                            branches: [
                                {
                                    case: { $eq: ["$owner.status", ORGANIZER_STATUS.PENDING_APPROVAL] },
                                    then: ORGANIZER_STATUS.PENDING_APPROVAL,
                                },
                                {
                                    case: {
                                        $and: [
                                            { $eq: ["$owner.is_status", true] },
                                            {
                                                $eq: [
                                                    {
                                                        $toLower: {
                                                            $trim: {
                                                                input: { $convert: {
                                                                        input: "$owner.status", to: "string", onError: "", onNull: ORGANIZER_STATUS.ACTIVE,
                                                                    } },
                                                            },
                                                        },
                                                    },
                                                    ORGANIZER_STATUS.ACTIVE,
                                                ],
                                            },
                                        ],
                                    },
                                    then: ORGANIZER_STATUS.ACTIVE,
                                },
                            ],
                            default: ORGANIZER_STATUS.DISABLED,
                        },
                    },
                },
            },
            {
                $facet: {
                    rows: [
                        statusFilter,
                        { $sort: { _id: query.sort === "oldest" ? 1 : -1 } },
                        { $skip: (page - 1) * pageSize },
                        { $limit: pageSize },
                        { $project: { name: 1, initialEventName: 1, logo: 1, contact_person: 1, contact_phone: 1, owner: 1 } },
                    ],
                    count: [statusFilter, { $count: "total" }],
                    statusCounts: [
                        { $group: { _id: "$websiteStatus", count: { $sum: 1 } } },
                    ],
                },
            },
        ]).option({ maxTimeMS: queryTimeout });
        const counts = Object.fromEntries(result.statusCounts.map(({ _id, count }) => [_id, count]));
        const active = counts[ORGANIZER_STATUS.ACTIVE] ?? 0;
        const disabled = counts[ORGANIZER_STATUS.DISABLED] ?? 0;
        const pendingApproval = counts[ORGANIZER_STATUS.PENDING_APPROVAL] ?? 0;
        const data = {
            items: result.rows.map((organization) => organizerInfo(organization, organization.owner)),
            page,
            pageSize,
            total: result.count[0]?.total ?? 0,
            summary: { total: active + disabled + pendingApproval, active, disabled, ...(pendingApproval > 0 && { pendingApproval }) },
        };
        return { success: true, status: 200, message: "Organizers fetched.", data: data };
    } catch {
        console.error("V1 management storage error", "listOrganizers");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getOrganizerById = async (id, actor) => {
    try {
        if (actor.role === WEBSITE_ROLES.ORGANIZER && actor.organization &&
            actor.organization.id !== id) {
            return { success: false, status: 403, message: "Organization access denied." };
        }
        const organization = await findOrganizer(id);
        if (!organization) {
            return { success: false, status: 404, message: "Organizer not found." };
        }
        const pending = actor.role === WEBSITE_ROLES.SUPER_ADMIN &&
            await operations().findOne({ _id: new Types.ObjectId(id), state: "contactSync" }, { projection: { _id: 1 } });
        const registration = actor.role === WEBSITE_ROLES.SUPER_ADMIN &&
            registrationInfo(await readIdentity(organization.owner._id, WEBSITE_ROLES.ORGANIZER), organization.owner);
        return {
            success: true,
            status: 200,
            message: "Organizer fetched.",
            data: {
                ...organizerInfo(organization, organization.owner),
                reference: organization.orgId ?? null,
                createdAt: organization.createdAt ?? null,
                description: organization.description ?? null,
                address: organization.address ?? null,
                ...(pending && { contactSyncPending: true }),
                ...(registration && { registration }),
            }
        };
    } catch {
        console.error("V1 management storage error", "getOrganizer");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.updateOrganizer = async (id, body, file) => {
    const { contact_person: name, contact_email: email, contact_phone: phone, password, eventName, status } = body;
    const written = new Map();
    let previousLogo;
    let settled = false;
    let synchronizing = false;
    try {
        const image = await assets.prepareLogo(file);
        const pending = await operations().findOne({ _id: new Types.ObjectId(id), state: "contactSync" });
        if (pending) {
            synchronizing = true;
            const conflict = await syncStandaloneContact(pending);
            synchronizing = false;
            if (conflict) {
                return conflict;
            }
        }
        if (email !== undefined || phone !== undefined) {
            await ensureIdentityIndexes(Auth, { websiteManagedOrganizer: true });
            if (email !== undefined) {
                await ensureOrganizerContactEmails();
            }
        }
        return await withOrganizerWrite(id, async (lock) => {
            const topology = await Auth.db.db.admin().command({ hello: 1 });
            const supportsTransactions = topology.setName || topology.msg === "isdbgrid";
            if (!supportsTransactions && topology.isWritablePrimary !== true) {
                return { success: false, status: 503, message: "Organizer updates require a writable database." };
            }
            if (!supportsTransactions && password !== undefined) {
                return {
                    success: false,
                    status: 503,
                    message: "Password changes require MongoDB transactions. Leave Password blank to save contact and profile changes."
                };
            }
            let result;
            let principalToRevoke;
            const save = async (session) => {
                principalToRevoke = undefined;
                previousLogo = undefined;
                const organization = await Organization.findById(id)
                    .select("+initialEventName")
                    .session(session)
                    .maxTimeMS(queryTimeout);
                const owner = organization?.authId &&
                    (await Auth.findOne({
                        _id: organization.authId,
                        ...organizerAccountFilter(organization._id),
                    })
                        .session(session)
                        .maxTimeMS(queryTimeout));
                if (!owner) {
                    result = { success: false, status: 404, message: "Organizer not found." };
                    return;
                }
                const identity = await readIdentity(owner._id, WEBSITE_ROLES.ORGANIZER);
                if ((identity || owner.status === ORGANIZER_STATUS.PENDING_APPROVAL) &&
                    (status !== undefined || password !== undefined ||
                        (email !== undefined && email !== owner.email) || (phone !== undefined && phone !== owner.phone))) {
                    result = {
                        success: false,
                        status: 409,
                        message: "Use Organizer approval and verified password recovery to change account access."
                    };
                    return;
                }
                if (status === ORGANIZER_STATUS.ACTIVE && owner.is_status !== true) {
                    result = { success: false, status: 409, message: "The legacy account is inactive." };
                    return;
                }
                const emailChanged = email !== undefined && owner.email !== email;
                const phoneChanged = phone !== undefined && owner.phone !== phone;
                if ((emailChanged || phoneChanged) &&
                    (await findDuplicateIdentity(Auth, {
                        email: emailChanged ? email : undefined,
                        phone: phoneChanged ? phone : undefined,
                    }, session, owner._id))) {
                    result = duplicateOrganizer();
                    return;
                }
                const account = {
                    ...(name !== undefined && owner.name !== name && { name }),
                    ...(emailChanged && { email }),
                    ...(phoneChanged && { phone }),
                    ...(status !== undefined && owner.status !== status && { status }),
                };
                const oldLogo = organization.logo;
                const profile = await profileChanges(id, body, image, written);
                const standaloneSync = !session && Object.keys(account).length > 0;
                if (standaloneSync) {
                    const editedAt = new Date(Math.max(Date.now(), Number(owner.updatedAt ?? 0) + 1, Number(organization.updatedAt ?? 0) + 1));
                    const contactEdit = {
                        ownerId: owner._id, authBefore: owner.updatedAt ?? null, orgBefore: organization.updatedAt ?? null, editedAt, account,
                        profile: { ...profile, ...(eventName && { initialEventName: eventName }) },
                        clearEvent: eventName === "",
                        previousLogo: assets.logoPath(id, oldLogo),
                        uploadedLogo: image ? profile.logo : null,
                    };
                    synchronizing = true;
                    const saved = await operations().updateOne({ ...lock, state: "write" }, { $set: { state: "contactSync", contactEdit } }, { writeConcern });
                    if (!saved.matchedCount) {
                        throw new Error("Organizer contact reservation changed.");
                    }
                    const conflict = await syncStandaloneContact({ ...lock, contactEdit });
                    synchronizing = false;
                    if (conflict) {
                        result = conflict;
                        return;
                    }
                }
                if (eventName !== undefined) {
                    organization.initialEventName = eventName || undefined;
                }
                owner.set(account);
                if (password) {
                    owner.password = password;
                }
                organization.set(profile);
                if (!standaloneSync) {
                    await organization.save(session ? { session } : { writeConcern: standaloneWriteConcern });
                }
                if (session) {
                    await owner.save({ session });
                }
                if (!standaloneSync && oldLogo !== organization.logo) {
                    previousLogo = assets.logoPath(id, oldLogo);
                }
                result = { success: true, status: 200, message: "Organizer updated.", data: organizerInfo(organization, owner) };
                if (!standaloneSync && (password || emailChanged || status === ORGANIZER_STATUS.DISABLED)) {
                    principalToRevoke = String(owner._id);
                }
            };
            if (supportsTransactions) {
                await Auth.db.transaction(save);
            }
            else {
                await save(null);
            }
            settled = true;
            if (principalToRevoke) {
                revokePrincipal(principalToRevoke);
            }
            await cleanAssets([previousLogo]);
            return result;
        });
    } catch (error) {
        if (error instanceof EventImageError) {
            return { success: false, status: 400, message: error.message };
        }
        if (synchronizing) {
            return {
                success: false,
                status: 503,
                message: "Contact synchronization did not finish. Reopen the organizer and retry the edit."
            };
        }
        if (error.code === 11000) {
            return duplicateOrganizer();
        }
        if (error.code === 20) {
            return {
                success: false,
                status: 503,
                message: "Organizer updates require a MongoDB deployment that supports transactions."
            };
        }
        console.error("V1 management storage error", "updateOrganizer");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
    finally {
        if (settled) {
            await cleanAssets(written.values());
        }
    }
};

exports.updateOrganizerStatus = async (id, { status }, sendActivation = sendOrganizerActivation) => {
    try {
        return await withOrganizerWrite(id, async () => {
            const organization = await findOrganizer(id);
            if (!organization) {
                return { success: false, status: 404, message: "Organizer not found." };
            }
            const identity = await readIdentity(organization.owner._id, WEBSITE_ROLES.ORGANIZER);
            if (identity) {
                const registeredOwner = await Auth.findOne({ _id: organization.owner._id, ...organizerAccountFilter(organization._id) })
                    .select("name email phone status is_status password").maxTimeMS(queryTimeout).lean();
                if (!registeredOwner) {
                    return { success: false, status: 409, message: "The organizer's account link changed." };
                }
                return updateRegisteredOrganizer(organization, registeredOwner, identity, status, sendActivation);
            }
            if (organization.owner.status === ORGANIZER_STATUS.PENDING_APPROVAL) {
                return { success: false, status: 409, message: "The organizer's verification has not completed." };
            }
            const activating = status === ORGANIZER_STATUS.ACTIVE;
            const owner = await Auth.findOneAndUpdate({
                _id: organization.owner._id,
                ...organizerAccountFilter(organization._id),
                ...(activating ? { is_status: true } : {}),
            }, { $set: { status } }, { new: true, runValidators: true })
                .select("name email phone status is_status")
                .maxTimeMS(queryTimeout)
                .lean();
            if (!owner) {
                return {
                    success: false,
                    status: 409,
                    message: "The legacy account is inactive or its organization link changed."
                };
            }
            if (!activating) {
                revokePrincipal(String(owner._id));
            }
            return {
                success: true,
                status: 200,
                message: "Organizer status updated.",
                data: organizerInfo(organization, owner)
            };
        });
    } catch {
        console.error("V1 management storage error", "setOrganizerStatus");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
