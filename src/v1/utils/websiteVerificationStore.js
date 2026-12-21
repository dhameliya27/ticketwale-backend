const { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } = require("node:crypto");
const User = require("../../../model/user.model");

const ttl = new WeakMap();
const otpLifetime = 10 * 60 * 1000;
const challengeLifetime = 30 * 60 * 1000;
const cooldown = 60 * 1000;
const limitWindow = 15 * 60 * 1000;
const cookiePath = "/api/v1/public-auth";
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

exports.cookieOptions = Object.freeze({ path: cookiePath, secure: true, httpOnly: true, sameSite: "strict" });
exports.cookieName = (role, flow) => "__Secure-tw-" + role + "-" + flow;
exports.digest = (value) => createHash("sha256").update(value).digest("hex");
exports.newToken = () => randomBytes(32).toString("base64url");
exports.secret = () => Buffer.byteLength(process.env.TICKETWALE_OTP_SECRET || "") >= 32 ? process.env.TICKETWALE_OTP_SECRET : null;

exports.collection = () => User.db.db.collection("v1_website_verifications");

exports.ensureIndexes = () => {
    const db = User.db.db;
    if (!ttl.has(db)) {
        const ready = exports.collection().createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "v1_website_verification_expiry" })
            .catch((error) => {
                ttl.delete(db);
                throw error;
            });
        ttl.set(db, ready);
    }
    return ttl.get(db);
};

exports.find = (token, role, flow) => {
    if (typeof token !== "string" || !tokenPattern.test(token)) return null;
    return exports.collection().findOne({ _id: exports.digest(token), role, flow, channel: "email", expiresAt: { $gt: new Date() } });
};

exports.rateLimit = async (bucket, value, maximum) => {
    const now = Date.now();
    const window = Math.floor(now / limitWindow);
    const _id = "rate:" + exports.digest(JSON.stringify([bucket, value, window]));
    try {
        await exports.collection().updateOne({ _id, count: { $lt: maximum } },
            { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 2) * limitWindow) } }, { upsert: true });
        return true;
    } catch (error) {
        if (error.code === 11000) return false;
        throw error;
    }
};

function otpDigest(challenge, code) {
    return createHmac("sha256", exports.secret()).update(JSON.stringify([
        challenge._id, challenge.role, challenge.flow, challenge.channel, challenge.destination, challenge.nonce, code,
    ])).digest("hex");
}

function issuedCodeKey(challenge, code) {
    return createHmac("sha256", exports.secret()).update(JSON.stringify(["issued", challenge._id, code])).digest("hex");
}

exports.nextOtp = (challenge, destination) => {
    const now = Date.now();
    const issued = challenge.issued ?? [];
    let code;
    let codeKey;
    do {
        code = String(randomInt(1_000_000)).padStart(6, "0");
        codeKey = issuedCodeKey(challenge, code);
    } while (issued.includes(codeKey));
    const next = { channel: "email", destination, nonce: randomBytes(16).toString("hex"), attempts: 0,
        issued: [...issued, codeKey],
        codeExpiresAt: new Date(now + otpLifetime), resendAt: new Date(now + cooldown),
        expiresAt: new Date(now + challengeLifetime), phase: "otp" };
    return { code, next: { ...next, codeHash: otpDigest({ ...challenge, ...next }, code) } };
};

exports.matchesCode = (challenge, code) => {
    if (typeof challenge.codeHash !== "string") return false;
    const submitted = Buffer.from(otpDigest(challenge, code), "hex");
    const expected = Buffer.from(challenge.codeHash, "hex");
    return expected.length === submitted.length && timingSafeEqual(submitted, expected);
};

function mask(challenge) {
    const [user, host] = (challenge.identifier ?? challenge.destination).split("@");
    return host ? user.slice(0, 1) + "•••@" + host : "•••@•••";
}

exports.challengeView = (challenge) => ({
    step: ["password", "finishing"].includes(challenge.phase) ? "password" : "otp",
    channel: challenge.channel,
    destination: mask(challenge),
    resendAt: Number(challenge.resendAt),
    expiresAt: Number(challenge.phase === "otp" ? challenge.codeExpiresAt : challenge.expiresAt),
});
