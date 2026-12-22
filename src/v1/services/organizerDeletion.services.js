const errorMessage = require("../../../common/errorMessage");
const { createHash } = require("node:crypto");
const { Types } = require("mongoose");
const Organization = require("../../../model/organizer.model");
const Auth = require("../../../model/auth.model");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const AssignEvent = require("../../../model/assignevent.model");
const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const Payment = require("../../../model/payment.model");
const AddTicket = require("../../../model/addticket");
const AddTicketHistory = require("../../../model/addtickethistory");
const User = require("../../../model/user.model");
const Setting = require("../../../model/setting");
const EventCategory = require("../models/eventCategory");
const { LEGACY_AUTH_ROLES } = require("../constants/roles");
const { revokePrincipal } = require("../middleware/session");
const { queryTimeout } = require("../utils/management");
const { operations, writeConcern, busy } = require("../utils/organizerOperations");
const assets = require("../utils/organizerAssets");
const isolationMessage = "Deletion is blocked while legacy writers can access this database. An isolated maintenance runtime is required.";
const staleMessage = "The organizer or affected records changed. Refresh the deletion review before confirming again.";
const limit = 1000;
const ownedStaffRoles = ["staff", "getStaff"];
const stringId = (value) => String(value ?? "");
const ids = (rows) => rows.map((row) => row._id);
const inIds = (list) => ({ $in: list });
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const entry = (label, count) => ({ label, count });
const revision = "_id updatedAt";

async function rows(model, query, projection) {
    return model.find(query).select(revision + " " + projection).sort({ _id: 1 })
        .limit(limit + 1).maxTimeMS(queryTimeout).lean();
}

function actorReferences(ownerIds) {
    return ["created_by", "updated_by"].map((field) => ({ [field]: inIds(ownerIds) }));
}

function matchedAssetReferences(organization, events, zones) {
    const gallery = (item) => Array.isArray(item.g_images) ? item.g_images : [];
    return [
        { stored: organization.logo, local: assets.logoPath(organization._id, organization.logo) },
        ...events.flatMap((event) => [event.main_image, ...gallery(event)].map((stored) => ({
            stored, local: assets.eventImagePath(organization._id, event._id, stored),
        }))),
        ...zones.flatMap((zone) => [zone.main_image, ...gallery(zone)].map((stored) => ({ stored, local: null }))),
    ].filter(({ stored }) => Boolean(stored));
}

async function review(id, isolated) {
    const organization = await Organization.findById(id).select("authId name logo updatedAt").maxTimeMS(queryTimeout).lean();
    if (!organization) {
        return null;
    }
    const owner = organization.authId && await Auth.findOne({
        _id: organization.authId, organization_id: id, org_id: null, role: LEGACY_AUTH_ROLES.ORGANIZER,
    }).select("_id role organization_id org_id is_status status updatedAt +websiteManagedOrganizer")
        .maxTimeMS(queryTimeout).lean();
    const ownerId = owner?._id ?? organization.authId;
    const [accounts, events, customers] = await Promise.all([
        rows(Auth, { $or: [{ organization_id: id }, ...(ownerId ? [{ org_id: ownerId }] : [])] }, "role organization_id org_id is_status status"),
        rows(Event, { organizer: id }, "organizer status event_category_id main_image g_images"),
        rows(User, { websiteOrganizationId: id }, "websiteOrganizationId"),
    ]);
    const staff = accounts.filter((account) => stringId(account._id) !== stringId(ownerId));
    const accountIds = [...new Set([...(ownerId ? [ownerId] : []), ...ids(accounts)])];
    const eventIds = ids(events);
    const categoryIds = [...new Set(events.map((event) => stringId(event.event_category_id)).filter((value) => /^[a-f0-9]{24}$/.test(value)))];
    const eventSet = new Set(eventIds.map(stringId));
    const zones = await rows(Zone, { $or: [{ orgId: id }, { eventId: inIds(eventIds) }] }, "orgId eventId main_image g_images");
    const zoneIds = ids(zones);
    const zoneEvents = new Map(zones.map((zone) => [stringId(zone._id), stringId(zone.eventId)]));
    const targetQuota = { $or: [
            { authId: inIds(accountIds) }, { eventId: inIds(eventIds) }, { zoneId: inIds(zoneIds) }, ...actorReferences(accountIds),
        ] };
    const [bookings, tickets, assignments, quota, history, otherOrg, foreignAuth, foreignEvents, foreignZones, settings, categories] = await Promise.all([
        rows(Booking, { $or: [{ organizer: inIds([id, ...accountIds]) }, { event: inIds(eventIds) }, { zone: inIds(zoneIds) }] }, "organizer event zone buyer bookingStatus paymentStatus"),
        rows(Ticket, { $or: [{ organizer: inIds([id, ...accountIds]) }, { eventId: inIds(eventIds) }, { zoneId: inIds(zoneIds) },
                { scanned_by: inIds(accountIds) }, { scannedByStaff: inIds(accountIds) }] }, "organizer eventId zoneId authId bookId scanStatus"),
        rows(AssignEvent, { $or: [{ event_id: inIds(eventIds) }, { user_id: inIds(accountIds) }, { assign_by: inIds(accountIds) }] }, "event_id user_id assign_by"),
        rows(AddTicket, targetQuota, "authId eventId zoneId created_by updated_by"),
        rows(AddTicketHistory, targetQuota, "authId eventId zoneId created_by updated_by"),
        Organization.exists({ _id: { $ne: id }, authId: inIds(accountIds) }).maxTimeMS(queryTimeout),
        Auth.exists({ _id: { $nin: accountIds }, $or: [...actorReferences(accountIds), { org_id: inIds(accountIds) }] }).maxTimeMS(queryTimeout),
        Event.exists({ organizer: { $ne: id }, $or: actorReferences(accountIds) }).maxTimeMS(queryTimeout),
        Zone.exists({ orgId: { $ne: id }, $or: actorReferences(accountIds) }).maxTimeMS(queryTimeout),
        Setting.countDocuments().maxTimeMS(queryTimeout),
        EventCategory.countDocuments({ _id: inIds(categoryIds) }).maxTimeMS(queryTimeout),
    ]);
    const payments = await rows(Payment, { $or: [
            { organizer: inIds([id, ...accountIds]) }, { event: inIds(eventIds) }, { booking: inIds(ids(bookings)) },
        ] }, "booking organizer event buyer status");
    const users = new Set(accountIds.map(stringId));
    const quotaIsOwned = (record) => users.has(stringId(record.authId)) && eventSet.has(stringId(record.eventId)) &&
        zoneEvents.get(stringId(record.zoneId)) === stringId(record.eventId);
    const blockers = [];
    if (!isolated) {
        blockers.push(isolationMessage);
    }
    if (!owner || owner.websiteManagedOrganizer !== true) {
        blockers.push("Exclusive website-managed organizer ownership could not be verified.");
    }
    if (otherOrg || foreignAuth || foreignEvents || foreignZones ||
        staff.some((account) => stringId(account.organization_id) !== stringId(id) ||
            stringId(account.org_id) !== stringId(ownerId) || !ownedStaffRoles.includes(account.role))) {
        blockers.push("Organizer accounts have shared, inconsistent, or unsupported Auth relationships.");
    }
    if (categories !== categoryIds.length || events.some((event) => event.status !== "draft" || !(event.event_category_id instanceof Types.ObjectId))) {
        blockers.push("Published or legacy events require an approved retirement process.");
    }
    if (zones.some((zone) => stringId(zone.orgId) !== stringId(id) || !eventSet.has(stringId(zone.eventId))) ||
        assignments.some((assignment) => !eventSet.has(stringId(assignment.event_id))) ||
        [...quota, ...history].some((record) => !quotaIsOwned(record))) {
        blockers.push("A zone, assignment or complimentary quota has inconsistent or shared ownership.");
    }
    if (bookings.length || payments.length || tickets.length) {
        blockers.push("Booking, payment or issued-ticket records must be retained. Review pending and historical activity before retirement.");
    }
    const groups = [accounts, events, zones, assignments, quota, history, customers, bookings, tickets, payments];
    const truncated = groups.some((group) => group.length > limit);
    if (truncated) {
        blockers.push("A dependency group exceeds the limit for a reviewed deletion.");
    }
    const media = matchedAssetReferences(organization, events, zones);
    const files = [];
    let retainedFiles = new Set(media.map((item) => item.stored)).size;
    const candidates = [...new Set(media.flatMap(({ local }) => local ? [local] : []))];
    for (const reference of candidates.slice(0, limit)) {
        try {
            if (await assets.assetExists(reference) && !await assets.isShared(reference, { organizations: [id], events: eventIds, zones: zoneIds })) {
                files.push(reference);
                retainedFiles -= 1;
            }
        } catch {
            blockers.push("A managed upload path could not be verified.");
            break;
        }
    }
    if (candidates.length > limit) {
        blockers.push("The managed upload list exceeds the deletion review limit.");
    }
    const plan = { accounts: accountIds, events: eventIds, zones: zoneIds, assignments: ids(assignments),
        quota: ids(quota), history: ids(history), customers: ids(customers), files };
    const sharedCustomers = new Set([...ids(customers), ...bookings.map((row) => row.buyer),
        ...payments.map((row) => row.buyer), ...tickets.map((row) => row.authId)].filter(Boolean).map(stringId));
    const preview = {
        organizationName: organization.name,
        previewRef: digest([organization, owner, groups, files, blockers, categories, settings]),
        blockers,
        canDelete: blockers.length === 0,
        truncated: truncated || candidates.length > limit,
        phase: "review",
        deleted: [entry("Organization", 1), entry("Organizer account", owner ? 1 : 0), entry("Staff accounts", staff.length),
            entry("Events", events.length), entry("Zones", zones.length), entry("Event assignments", assignments.length),
            entry("Complimentary allocations", quota.length), entry("Complimentary allocation history", history.length)],
        retained: [entry("Customer accounts", sharedCustomers.size), entry("Global settings", settings),
            entry("Referenced event categories", categories),
            entry("External, unverified or shared file references", retainedFiles)],
        special: [entry("Customer organization links to remove", customers.length), entry("Bookings retained", bookings.length),
            entry("Payments retained", payments.length), entry("Issued tickets retained", tickets.length),
            entry("Payment operations not terminal", payments.filter((row) => ["pending", "created"].includes(row.status)).length)],
        uploads: files.length,
    };
    return { preview, plan };
}

exports.deleteOrganizerPreview = async (id, isolated) => {
    try {
        const operation = await operations().findOne({ _id: new Types.ObjectId(id) });
        if (operation?.state === "complete") {
            return { success: false, status: 404, message: "Organizer already deleted." };
        }
        if (operation?.preview) {
            const blocked = isolated ? [] : [isolationMessage];
            return {
                success: true,
                status: 200,
                message: "Organizer deletion review fetched.",
                data: { ...operation.preview,
                    phase: operation.state, canDelete: isolated, blockers: blocked }
            };
        }
        const reviewed = await review(new Types.ObjectId(id), isolated);
        if (!reviewed) {
            return { success: false, status: 404, message: "Organizer not found." };
        }
        if (["write", "contactSync"].includes(operation?.state)) {
            reviewed.preview.canDelete = false;
            reviewed.preview.blockers.push("Another organizer write is in progress. Refresh the review.");
        }
        return { success: true, status: 200, message: "Organizer deletion review fetched.", data: reviewed.preview };
    } catch {
        console.error("V1 management storage error", "deleteOrganizerPreview");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

async function removeRecords(id, plan, session) {
    const options = session ? { session } : { writeConcern };
    const remove = (model, list, scope = {}) => model.deleteMany({ _id: inIds(list), ...scope }, options).maxTimeMS(queryTimeout);
    await User.updateMany({ _id: inIds(plan.customers), websiteOrganizationId: id }, { $unset: { websiteOrganizationId: "" } }, options).maxTimeMS(queryTimeout);
    await remove(AddTicketHistory, plan.history);
    await remove(AddTicket, plan.quota);
    await remove(AssignEvent, plan.assignments, { event_id: inIds(plan.events) });
    await remove(Zone, plan.zones, { orgId: id, eventId: inIds(plan.events) });
    await remove(Event, plan.events, { organizer: id });
    await remove(Auth, plan.accounts, { organization_id: id });
    for (const [model, list] of [[AddTicketHistory, plan.history], [AddTicket, plan.quota], [AssignEvent, plan.assignments],
        [Zone, plan.zones], [Event, plan.events], [Auth, plan.accounts]]) {
        if (await model.exists({ _id: inIds(list) }).session(session ?? null).maxTimeMS(queryTimeout)) {
            throw new Error("Reviewed dependent records remain.");
        }
    }
    const scopeIds = inIds([id, ...plan.accounts]);
    const allocationScope = { $or: [{ authId: inIds(plan.accounts) }, { eventId: inIds(plan.events) },
            { zoneId: inIds(plan.zones) }, ...actorReferences(plan.accounts)] };
    for (const [model, filter] of [
        [User, { websiteOrganizationId: id }], [Auth, { organization_id: id }],
        [Event, { organizer: id }], [Zone, { $or: [{ orgId: id }, { eventId: inIds(plan.events) }] }],
        [AssignEvent, { $or: [{ event_id: inIds(plan.events) }, { user_id: inIds(plan.accounts) },
                    { assign_by: inIds(plan.accounts) }] }],
        [AddTicket, allocationScope], [AddTicketHistory, allocationScope],
        [Booking, { $or: [{ organizer: scopeIds }, { event: inIds(plan.events) }, { zone: inIds(plan.zones) }] }],
        [Payment, { $or: [{ organizer: scopeIds }, { event: inIds(plan.events) }] }],
        [Ticket, { $or: [{ organizer: scopeIds }, { eventId: inIds(plan.events) }, { zoneId: inIds(plan.zones) }] }],
    ]) {
        if (await model.exists(filter).session(session ?? null).maxTimeMS(queryTimeout)) {
            throw new Error("New or unresolved organizer dependencies remain.");
        }
    }
    await remove(Organization, [id]);
    if (await Organization.exists({ _id: id }).session(session ?? null).maxTimeMS(queryTimeout)) {
        throw new Error("The organizer record remains.");
    }
}

exports.deleteOrganizer = async (value, { confirmation, previewRef }, isolated) => {
    if (!isolated) {
        return { success: false, status: 409, message: isolationMessage };
    }
    const id = new Types.ObjectId(value);
    const collection = operations();
    const key = { _id: id, previewRef, confirmationDigest: digest(confirmation) };
    try {
        let operation = await collection.findOne({ _id: id });
        if (!operation) {
            const first = await review(id, true);
            if (!first) {
                return { success: false, status: 404, message: "Organizer not found." };
            }
            if (first.preview.organizationName !== confirmation) {
                return { success: false, status: 400, message: "Type the exact current organization name." };
            }
            if (first.preview.previewRef !== previewRef) {
                return { success: false, status: 409, message: staleMessage };
            }
            if (!first.preview.canDelete) {
                return { success: false, status: 409, message: first.preview.blockers.join(" ") };
            }
            try {
                await collection.insertOne({ ...key, state: "checking", preview: first.preview }, { writeConcern });
            } catch (error) {
                if (error.code !== 11000) {
                    throw error;
                }
            }
            operation = await collection.findOne({ _id: id });
        }
        if (["write", "contactSync"].includes(operation?.state)) {
            return busy();
        }
        if (operation?.confirmationDigest !== key.confirmationDigest) {
            return { success: false, status: 400, message: "Type the exact current organization name." };
        }
        if (operation.previewRef !== previewRef) {
            return { success: false, status: 409, message: staleMessage };
        }
        if (operation.state === "complete") {
            return { success: true, status: 200, message: "Organizer deleted.", data: { id: value } };
        }
        if (operation.state === "checking") {
            const latest = await review(id, true);
            if (!latest || latest.preview.previewRef !== previewRef || !latest.preview.canDelete) {
                const released = await collection.deleteOne({ ...key, state: "checking" }, { writeConcern });
                if (released.deletedCount) {
                    return { success: false, status: 409, message: staleMessage };
                }
            }
            else {
                await collection.updateOne({ ...key, state: "checking" }, { $set: { state: "approved", plan: latest.plan } }, { writeConcern });
            }
            operation = await collection.findOne(key);
            if (!operation) {
                return { success: false, status: 409, message: staleMessage };
            }
        }
        if (operation.state === "approved") {
            const topology = await Auth.db.db.admin().command({ hello: 1 });
            const transactional = topology.setName || topology.msg === "isdbgrid";
            if (!transactional && topology.isWritablePrimary !== true) {
                return { success: false, status: 503, message: "Deletion requires a writable database." };
            }
            await Auth.updateMany({ _id: inIds(operation.plan.accounts), organization_id: id }, { $set: { is_status: false, tokens: [] } }, { writeConcern }).maxTimeMS(queryTimeout);
            operation.plan.accounts.forEach((account) => revokePrincipal(String(account)));
            if (transactional) {
                await Auth.db.transaction((session) => removeRecords(id, operation.plan, session), { writeConcern });
            }
            else {
                await removeRecords(id, operation.plan);
            }
            await collection.updateOne({ ...key, state: "approved" }, { $set: { state: "files" } }, { writeConcern });
            operation = await collection.findOne(key);
        }
        if (operation.state === "files") {
            for (const reference of operation.plan.files) {
                await assets.removeAsset(reference);
                if (await assets.assetExists(reference)) {
                    return {
                        success: false,
                        status: 409,
                        message: "A managed file became shared. It was retained. Deletion cleanup needs review."
                    };
                }
            }
            await collection.updateOne({ ...key, state: "files" }, { $set: { state: "complete" }, $unset: { plan: "", preview: "" } }, { writeConcern });
        }
        return { success: true, status: 200, message: "Organizer deleted.", data: { id: value } };
    } catch (error) {
        console.error("V1 organizer deletion did not complete", error.name);
        return {
            success: false,
            status: 503,
            message: "Deletion did not complete. Reopen the review to retry safely."
        };
    }
};
