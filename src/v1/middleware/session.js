const { createHash, randomBytes } = require("node:crypto");

const absoluteLifetime = 8 * 60 * 60 * 1000;
const idleLifetime = 30 * 60 * 1000;
const rememberMeLifetime = 7 * 24 * 60 * 60 * 1000;
const maxSessions = 2048;
const sessions = new Map();
const userSessions = new Map();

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
    const store = sessions.has(key) ? sessions : userSessions;
    const session = store.get(key);

    if (!session || session.expiresAt <= now || session.idleExpiresAt <= now) {
        store.delete(key);
        return null;
    }

    return session;
};

exports.create = (
    principalId, stamp, previousToken, { rememberMe = false, now = Date.now() } = {},
) => {
    const store = principalId.startsWith("user:") ? userSessions : sessions;
    for (const [key, item] of store) {
        if (item.expiresAt <= now || item.idleExpiresAt <= now) {
            store.delete(key);
        }
    }

    const previousKey = findKey(previousToken);
    if (store.size >= maxSessions && !store.has(previousKey)) {
        return null;
    }

    store.delete(previousKey);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = now + (rememberMe ? rememberMeLifetime : absoluteLifetime);
    store.set(digest(token), {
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
    const key = findKey(token);
    sessions.delete(key);
    userSessions.delete(key);
};

exports.revokePrincipal = (principalId) => {
    const store = principalId.startsWith("user:") ? userSessions : sessions;
    for (const [key, session] of store) {
        if (session.principalId === principalId) {
            store.delete(key);
        }
    }
};
