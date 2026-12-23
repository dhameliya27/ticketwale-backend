const errorMessage = require("../../../common/errorMessage");
const bcrypt = require("bcrypt");
const { createHash, randomBytes } = require("node:crypto");
const User = require("../../../model/user.model");
const sessions = require("../middleware/session");
const adminAuth = require("./auth.services");
const { readIdentity } = require("../utils/websiteIdentity");
const { identifierQuery, isVerifiedIdentifier } = require("../utils/websiteIdentifier");
const { WEBSITE_ROLES } = require("../constants/roles");
const { queryTimeout } = require("../utils/management");
const publicRole = WEBSITE_ROLES.USER;
const projection = "name email phone role password +websiteOrganizationId";
const handoffLifetime = 60 * 1000;
const handoffs = new Map();
const handoffLimit = 1024;
let dummyHash;

exports.publicCookieName = "__Secure-tw-user-v1";

exports.publicCookieOptions = Object.freeze({ ...sessions.cookieOptions, path: "/api/v1/public-auth" });

exports.userIdentity = (user) => ({ name: user.name, email: user.email, role: publicRole });
const userAccount = (user) => user?.role === publicRole && !user.websiteOrganizationId;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const stamp = (user) => digest(JSON.stringify([user.email, user.phone, user.password, user.role]));
const invalid = () => ({ success: false, status: 401, message: "Invalid email or mobile number or password." });
const unavailable = () => ({ success: false, status: 503, message: "Authentication is temporarily unavailable." });

exports.createUserSession = (user, previousToken) => userAccount(user)
    ? sessions.create("user:" + user._id, stamp(user), previousToken)
    : null;

function secureOrigin(value) {
    if (!value) {
        return false;
    }
    const { protocol, hostname } = new URL(value);
    return protocol === "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

function issueHandoff(verified, config, now = Date.now()) {
    if (!secureOrigin(config.origin) || !secureOrigin(config.publicOrigin)) {
        return {
            success: false,
            status: 503,
            message: "Organizer handoff requires the configured website and Admin origins."
        };
    }
    for (const [key, handoff] of handoffs) {
        if (handoff.expiresAt <= now) {
            handoffs.delete(key);
        }
    }
    if (handoffs.size >= handoffLimit) {
        return unavailable();
    }
    const code = randomBytes(32).toString("base64url");
    handoffs.set(digest(code), {
        principalId: String(verified.account._id),
        stamp: verified.stamp,
        expiresAt: now + handoffLifetime,
        adminOrigin: config.origin,
        publicOrigin: config.publicOrigin,
    });
    return {
        success: true,
        status: 200,
        message: "Continue to Organizer Admin.",
        data: {
            name: verified.user.name,
            role: WEBSITE_ROLES.ORGANIZER,
            handoff: { endpoint: config.origin + "/api/v1/auth/organizer-handoff", code },
        }
    };
}

exports.redeemHandoff = async (code, config, previousToken, now = Date.now()) => {
    const key = digest(code);
    const handoff = handoffs.get(key);
    if (!handoff || handoff.expiresAt <= now ||
        handoff.adminOrigin !== config.origin || handoff.publicOrigin !== config.publicOrigin) {
        return null;
    }
    handoffs.delete(key);
    return adminAuth.redeemOrganizer(handoff.principalId, handoff.stamp, previousToken);
};

exports.login = async ({ context, identifier, password }, previousToken, config) => {
    try {
        if (context === WEBSITE_ROLES.ORGANIZER) {
            const verified = await adminAuth.verifyOrganizer(identifier, password);
            return verified.success ? issueHandoff(verified, config) : verified;
        }
        if (User.db.readyState !== 1) {
            return unavailable();
        }
        const candidates = await User.find(identifierQuery(identifier))
            .collation({ locale: "en", strength: 2 })
            .select(projection).limit(2).maxTimeMS(queryTimeout).lean();
        const user = candidates.length === 1 && userAccount(candidates[0]) ? candidates[0] : null;
        const proof = user ? await readIdentity(user._id, publicRole) : null;
        const hash = isVerifiedIdentifier(proof, user, identifier) &&
            typeof user?.password === "string" && /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(user.password) ? user.password : null;
        if (!hash) {
            dummyHash ??= bcrypt.hash(randomBytes(24).toString("base64url"), 10);
        }
        if (!await bcrypt.compare(password, hash || await dummyHash) || !hash) {
            return invalid();
        }
        const session = exports.createUserSession(user, previousToken);
        return session
            ? { success: true, status: 200, message: "Login successful.", data: exports.userIdentity(user), session }
            : unavailable();
    } catch {
        console.error("V1 management storage error", "publicLogin");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getAuthenticatedUser = async (token) => {
    try {
        const session = sessions.read(token);
        if (!session || !/^user:[a-f0-9]{24}$/.test(session.principalId)) {
            return { success: false, status: 401, message: "Sign in to continue." };
        }
        if (User.db.readyState !== 1) {
            return unavailable();
        }
        const user = await User.findById(session.principalId.slice(5)).select(projection).maxTimeMS(queryTimeout).lean();
        if (!userAccount(user) || session.stamp !== stamp(user) ||
            !await readIdentity(user._id, publicRole) || !sessions.touch(token, session)) {
            sessions.revoke(token);
            return { success: false, status: 401, message: "Sign in to continue." };
        }
        return { success: true, status: 200, message: "User fetched.", data: exports.userIdentity(user),
            account: { id: String(user._id), name: user.name, email: user.email, phone: user.phone ?? null } };
    } catch {
        console.error("V1 management storage error", "publicCurrentUser");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getCurrentUser = async (token) => {
    const { account, ...result } = await exports.getAuthenticatedUser(token);
    return result;
};

exports.logout = (token) => {
    if (sessions.read(token)?.principalId.startsWith("user:")) {
        sessions.revoke(token);
    }
    return { success: true, status: 200, message: "Logged out.", data: undefined };
};
