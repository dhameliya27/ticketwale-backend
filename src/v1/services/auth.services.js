const bcrypt = require("bcrypt");
const { createHash, randomBytes } = require("node:crypto");
const Auth = require("../../../model/auth.model");
const Organization = require("../../../model/organizer.model");
const errorMessage = require("../../../common/errorMessage");
const sessions = require("../middleware/session");
const { LEGACY_AUTH_ROLES, WEBSITE_ROLES } = require("../constants/roles");
const { isActiveAccount } = require("../constants/organizerStatus");

const projection = "name email role password is_status status org_id organization_id";
const queryTimeout = 5000;
const pageSize = 50;
let dummyHash;

function failure(status, message) {
    return { success: false, status, message };
}

function databaseError(operation) {
    console.error("V1 admin auth storage error", operation);
    return failure(...errorMessage.DATABASE);
}

function databaseUnavailable() {
    return failure(503, "Authentication is temporarily unavailable.");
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

exports.login = async (body, previousToken, superAdminIds) => {
    let obj = {};

    try {
        if (Auth.db.readyState !== 1) {
            return databaseUnavailable();
        }
        const candidates = await Auth.find({ email: body.email })
            .collation({ locale: "en", strength: 2 })
            .select(projection).limit(2).maxTimeMS(queryTimeout).lean();
        const account = candidates.length === 1 ? candidates[0] : null;
        const hash = typeof account?.password === "string" &&
            /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(account.password) ? account.password : null;

        if (!hash) {
            dummyHash ??= bcrypt.hash(randomBytes(24).toString("base64url"), 10);
        }

        const verified = await bcrypt.compare(body.password, hash || await dummyHash);
        const user = verified && hash ? await getAccess(account, superAdminIds) : null;
        if (!user) {
            return failure(errorMessage.UNAUTHORIZED[0], errorMessage.LOGIN_ISSUE[1]);
        }

        const session = sessions.create(String(account._id), accountStamp(account), previousToken, {
            rememberMe: body.rememberMe === true,
        });
        if (!session) {
            return failure(503, "Authentication is temporarily unavailable.");
        }

        obj = { success: true, status: 200, message: "Login successful", data: user, session };
        return obj;
    } catch {
        return databaseError("login");
    }
};

exports.getCurrentUser = async (token, superAdminIds) => {
    let obj = {};

    try {
        const session = sessions.read(token);
        if (!session) {
            return failure(...errorMessage.UNAUTHORIZED);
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
            return failure(...errorMessage.UNAUTHORIZED);
        }

        obj = { success: true, status: 200, message: "Auth details fetched", data: user };
        return obj;
    } catch {
        return databaseError("currentUser");
    }
};

exports.logout = async (token) => {
    let obj = {};

    try {
        sessions.revoke(token);
        obj = { success: true, status: 200, message: "Logged out" };
        return obj;
    } catch {
        return databaseError("logout");
    }
};

exports.listOrganizations = async (query, token, superAdminIds) => {
    let obj = {};

    try {
        const current = await exports.getCurrentUser(token, superAdminIds);
        if (!current.success) {
            return current;
        }

        const { cursor, organizationId } = query;
        const user = current.data;
        let items;
        let nextCursor = null;

        if (user.role === WEBSITE_ROLES.ORGANIZER) {
            if (cursor || (organizationId && organizationId !== user.organization.id)) {
                return failure(403, "Organization access denied.");
            }
            items = [user.organization];
        } else if (user.role === WEBSITE_ROLES.SUPER_ADMIN) {
            const filter = organizationId ? { _id: organizationId } : cursor ? { _id: { $gt: cursor } } : {};
            const rows = await Organization.find(filter).select("name")
                .sort({ _id: 1 }).limit(pageSize + 1).maxTimeMS(queryTimeout).lean();
            if (organizationId && !rows.length) {
                return failure(404, "Organization not found.");
            }
            if (!sessions.read(token)) {
                return failure(...errorMessage.UNAUTHORIZED);
            }
            items = rows.slice(0, pageSize).map(organizationInfo);
            nextCursor = rows.length > pageSize ? items[pageSize - 1].id : null;
        } else {
            return failure(403, "Organization access denied.");
        }

        obj = { success: true, status: 200, message: "Organizations fetched", data: { items, nextCursor } };
        return obj;
    } catch {
        return databaseError("organizations");
    }
};
