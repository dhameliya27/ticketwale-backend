const bcrypt = require("bcrypt");
const { createHash, randomBytes } = require("node:crypto");
const Auth = require("../../../model/auth.model");
const Organization = require("../../../model/organizer.model");
const StaffRole = require("../models/staffRole");
const Event = require("../../../model/event.model");
const errorMessage = require("../../../common/errorMessage");
const sessions = require("../middleware/session");
const { LEGACY_AUTH_ROLES, WEBSITE_ROLES, WEBSITE_STAFF_IDENTITY } = require("../constants/roles");
const { organizerStaffPermissionKeys } = require("../constants/permissions");
const { isActiveAccount } = require("../constants/organizerStatus");
const { readIdentity, normalizePhone } = require("../utils/websiteIdentity");
const { identifierQuery, isVerifiedIdentifier } = require("../utils/websiteIdentifier");
const projection = "name email phone role password is_status status org_id organization_id +websiteStaffRoleId +websiteStaffEventIds";
const queryTimeout = 5000;
const pageSize = 50;
let dummyHash;

function databaseUnavailable() {
    return { success: false, status: 503, message: "Authentication is temporarily unavailable." };
}

function organizationInfo(organization) {
    return { id: String(organization._id), name: organization.name };
}

function accountStamp(account) {
    return createHash("sha256").update(JSON.stringify([
        account.email, account.role, account.password, account.org_id, account.organization_id,
    ])).digest("hex");
}

async function getAccess(account, superAdminIds) {
    if (!isActiveAccount(account)) {
        return null;
    }
    if (account.role === LEGACY_AUTH_ROLES.PLATFORM_OPERATOR && superAdminIds.has(String(account._id)) &&
        !account.org_id && !account.organization_id) {
        return { name: account.name, role: WEBSITE_ROLES.SUPER_ADMIN, organization: null };
    }
    if (account.role === WEBSITE_STAFF_IDENTITY) {
        if (!account.organization_id || !account.org_id || !account.websiteStaffRoleId) return null;
        const role = await StaffRole.findOne({ _id: account.websiteStaffRoleId, organizationId: account.organization_id,
            active: true, archivedAt: null }).maxTimeMS(queryTimeout).lean();
        if (!role) return null;
        const organization = await Organization.findOne({
            _id: account.organization_id, authId: account.org_id,
        }).select("name authId").maxTimeMS(queryTimeout).lean();
        if (!organization) return null;
        const owner = await Auth.findOne({
            _id: organization.authId, role: LEGACY_AUTH_ROLES.ORGANIZER, organization_id: organization._id,
            org_id: null,
        }).select("is_status status").maxTimeMS(queryTimeout).lean();
        if (!isActiveAccount(owner)) return null;
        const events = account.websiteStaffEventIds === undefined ? null : await Event.find({
            _id: { $in: account.websiteStaffEventIds }, organizer: organization._id,
        }).select("_id name").maxTimeMS(queryTimeout).lean();
        return { name: account.name, role: WEBSITE_ROLES.ORGANIZER, organization: organizationInfo(organization),
            delegated: { name: role.name, permissions: role.permissions.filter(key => organizerStaffPermissionKeys.includes(key)),
                events: events?.map(event => ({ id: String(event._id), name: event.name })) ?? null } };
    }
    if (account.role !== LEGACY_AUTH_ROLES.ORGANIZER || account.org_id || !account.organization_id) {
        return null;
    }
    const ownedOrganization = await Organization.findOne({
        _id: account.organization_id,
        authId: account._id,
    }).select("name").maxTimeMS(queryTimeout).lean();
    if (!ownedOrganization) {
        return null;
    }
    return { name: account.name, role: WEBSITE_ROLES.ORGANIZER, organization: organizationInfo(ownedOrganization) };
}
const organizerPending = "Your organizer account is currently under review.\n\nWe have received your registration successfully. Our team will contact you via your registered email address once your account has been activated.";
const denied = () => ({ success: false, status: errorMessage.UNAUTHORIZED[0], message: errorMessage.LOGIN_ISSUE[1] });

async function checkCredentials(identifier, password) {
    const candidates = await Auth.find(identifierQuery(identifier))
        .collation({ locale: "en", strength: 2 })
        .select(projection).limit(2).maxTimeMS(queryTimeout).lean();
    const account = candidates.length === 1 ? candidates[0] : null;
    const identity = account?.role === LEGACY_AUTH_ROLES.ORGANIZER
        ? await readIdentity(account._id, WEBSITE_ROLES.ORGANIZER)
        : null;
    const websiteProofRequired = Boolean(identity || normalizePhone(identifier));
    const candidateHash = identity && !isActiveAccount(account)
        ? identity.pendingPasswordHash
        : account?.password;
    const hash = (!websiteProofRequired || isVerifiedIdentifier(identity, account, identifier)) &&
        typeof candidateHash === "string" && /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(candidateHash) ? candidateHash : null;
    if (!hash) {
        dummyHash ??= bcrypt.hash(randomBytes(24).toString("base64url"), 10);
    }
    return await bcrypt.compare(password, hash || await dummyHash) && hash ? account : null;
}

async function organizerState(account) {
    if (account.role !== LEGACY_AUTH_ROLES.ORGANIZER || isActiveAccount(account)) {
        return null;
    }
    if (account.org_id || !account.organization_id ||
        !await Organization.exists({ _id: account.organization_id, authId: account._id }).maxTimeMS(queryTimeout)) {
        return null;
    }
    if (account.status === "pending_approval") {
        return { success: false, status: 403, message: organizerPending, code: "ORGANIZER_PENDING_APPROVAL" };
    }
    return { success: false, status: 403, message: "Your organizer account is disabled. Contact Ticketwale support.", code: "ORGANIZER_DISABLED" };
}

exports.verifyOrganizer = async (identifier, password) => {
    if (Auth.db.readyState !== 1) {
        return databaseUnavailable();
    }
    const account = await checkCredentials(identifier, password);
    if (account?.role !== LEGACY_AUTH_ROLES.ORGANIZER) {
        return denied();
    }
    const blocked = await organizerState(account);
    if (blocked) {
        return blocked;
    }
    const user = await getAccess(account, new Set());
    return user ? { success: true, account, user, stamp: accountStamp(account) } : denied();
};

exports.redeemOrganizer = async (principalId, stamp, previousToken) => {
    const account = await Auth.findById(principalId).select(projection).maxTimeMS(queryTimeout).lean();
    if (account?.role !== LEGACY_AUTH_ROLES.ORGANIZER || accountStamp(account) !== stamp) {
        return null;
    }
    const user = await getAccess(account, new Set());
    return user ? sessions.create(String(account._id), stamp, previousToken) : null;
};

exports.login = async (body, previousToken, superAdminIds) => {
    try {
        if (Auth.db.readyState !== 1) {
            return databaseUnavailable();
        }
        const account = await checkCredentials(body.email || body.phone, body.password);
        if (!account) {
            return denied();
        }
        if (account.role === LEGACY_AUTH_ROLES.ORGANIZER) {
            const blocked = await organizerState(account);
            if (blocked) {
                return blocked;
            }
        }
        const user = await getAccess(account, superAdminIds);
        if (!user) {
            return denied();
        }
        const session = sessions.create(String(account._id), accountStamp(account), previousToken, {
            rememberMe: body.rememberMe === true,
        });
        if (!session) {
            return { success: false, status: 503, message: "Authentication is temporarily unavailable." };
        }
        return { success: true, status: 200, message: "Login successful", data: user, session };
    } catch {
        console.error("V1 admin auth storage error", "login");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getCurrentUser = async (token, superAdminIds) => {
    try {
        const session = sessions.read(token);
        if (!session || !/^[a-f0-9]{24}$/.test(session.principalId)) {
            return { success: false, status: errorMessage.UNAUTHORIZED[0], message: errorMessage.UNAUTHORIZED[1] };
        }
        if (Auth.db.readyState !== 1) {
            return databaseUnavailable();
        }
        const account = await Auth.findById(session.principalId)
            .select(projection).maxTimeMS(queryTimeout).lean();
        const user = account && accountStamp(account) === session.stamp ?
            await getAccess(account, superAdminIds) : null;
        if (!user || !sessions.touch(token, session)) {
            sessions.revoke(token);
            return { success: false, status: errorMessage.UNAUTHORIZED[0], message: errorMessage.UNAUTHORIZED[1] };
        }
        return { success: true, status: 200, message: "Auth details fetched", data: user };
    } catch {
        console.error("V1 admin auth storage error", "currentUser");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.logout = async (token) => {
    try {
        sessions.revoke(token);
        return { success: true, status: 200, message: "Logged out" };
    } catch {
        console.error("V1 admin auth storage error", "logout");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listOrganizations = async (query, token, superAdminIds) => {
    try {
        const current = await exports.getCurrentUser(token, superAdminIds);
        if (!current.success) {
            return current;
        }
        const { cursor, organizationId } = query;
        const user = current.data;
        let items;
        let nextCursor = null;
        if (user.role === WEBSITE_ROLES.ORGANIZER && user.organization) {
            if (cursor || (organizationId && organizationId !== user.organization.id)) {
                return { success: false, status: 403, message: "Organization access denied." };
            }
            items = [user.organization];
        }
        else if (user.role === WEBSITE_ROLES.SUPER_ADMIN) {
            const filter = organizationId ? { _id: organizationId } : cursor ? { _id: { $gt: cursor } } : {};
            const rows = await Organization.find(filter).select("name")
                .sort({ _id: 1 }).limit(pageSize + 1).maxTimeMS(queryTimeout).lean();
            if (organizationId && !rows.length) {
                return { success: false, status: 404, message: "Organization not found." };
            }
            if (!sessions.read(token)) {
                return { success: false, status: errorMessage.UNAUTHORIZED[0], message: errorMessage.UNAUTHORIZED[1] };
            }
            items = rows.slice(0, pageSize).map(organizationInfo);
            nextCursor = rows.length > pageSize ? items[pageSize - 1].id : null;
        }
        else {
            return { success: false, status: 403, message: "Organization access denied." };
        }
        return { success: true, status: 200, message: "Organizations fetched", data: { items, nextCursor } };
    } catch {
        console.error("V1 admin auth storage error", "organizations");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
