const { createHash, randomBytes } = require("node:crypto");

const absoluteLifetime = 8 * 60 * 60 * 1000;
const idleLifetime = 30 * 60 * 1000;
const rememberMeLifetime = 7 * 24 * 60 * 60 * 1000;
const maxSessions = 2048;
const sessions = new Map();

exports.cookieName = "__Secure-tw-admin-v1";
exports.cookieOptions = Object.freeze({
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/api/v1",
});

const digest = (token) => createHash("sha256").update(token).digest("hex");

function findKey(token) {
    if (typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token)) {
        return digest(token);
    }

    return null;
}

exports.read = (token, now = Date.now()) => {
    const key = findKey(token);
    const session = sessions.get(key);

    if (!session || session.expiresAt <= now || session.idleExpiresAt <= now) {
        sessions.delete(key);
        return null;
    }

    return session;
};

exports.create = (
    principalId, stamp, previousToken, { rememberMe = false, now = Date.now() } = {},
) => {
    for (const [key, item] of sessions) {
        if (item.expiresAt <= now || item.idleExpiresAt <= now) {
            sessions.delete(key);
        }
    }

    const previousKey = findKey(previousToken);
    if (sessions.size >= maxSessions && !sessions.has(previousKey)) {
        return null;
    }

    sessions.delete(previousKey);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = now + (rememberMe ? rememberMeLifetime : absoluteLifetime);
    sessions.set(digest(token), {
        principalId,
        stamp,
        rememberMe,
        expiresAt,
        idleExpiresAt: rememberMe ? expiresAt : now + idleLifetime,
    });

    return { token, maxAge: rememberMe ? rememberMeLifetime : undefined };
};

exports.touch = (token, session, now = Date.now()) => {
    if (exports.read(token, now) !== session) {
        return false;
    }

    if (!session.rememberMe) {
        session.idleExpiresAt = Math.min(now + idleLifetime, session.expiresAt);
    }
    return true;
};

exports.revoke = (token) => {
    sessions.delete(findKey(token));
};

exports.revokePrincipal = (principalId) => {
    for (const [key, session] of sessions) {
        if (session.principalId === principalId) {
            sessions.delete(key);
        }
    }
};
