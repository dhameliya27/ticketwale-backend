const interval = 10 * 60 * 1000;
const maxThrottleEntries = 4096;
const attempts = new Map();
const { normalizePhone, normalizeEmail } = require("../utils/websiteIdentity");

exports.requestGuard = (config) => (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.get("Origin");
    const fetchSite = req.get("Sec-Fetch-Site");
    const mutation = !["GET", "HEAD"].includes(req.method);
    const requestOrigin = req.protocol + "://" + req.get("Host");
    const allowedOrigin = config.origin
        ? origin === config.origin
        : origin === requestOrigin || fetchSite === "same-origin";
    if (fetchSite === "cross-site" || ((mutation || origin) && (!origin || !allowedOrigin))) {
        return res.status(403).json({ message: "The request origin is not allowed." });
    }

    req.superAdminIds = config.superAdminIds;
    next();
};

exports.throttleLogin = (req, res, next) => {
    const now = Date.now();
    const identifier = req.body.email || req.body.phone || req.body.identifier;
    const keys = [
        ["address:" + req.socket.remoteAddress, 30],
        ["identifier:" + (normalizePhone(identifier) || normalizeEmail(identifier)), 6],
    ];

    for (const [key, entry] of attempts) {
        if (entry.until <= now) {
            attempts.delete(key);
        }
    }

    const newEntries = keys.filter(([key]) => !attempts.has(key)).length;
    if (attempts.size + newEntries > maxThrottleEntries ||
        keys.some(([key, limit]) => (attempts.get(key)?.count || 0) >= limit)) {
        res.set("Retry-After", String(interval / 1000));
        return res.status(429).json({ message: "Too many sign-in attempts. Try again later." });
    }

    for (const [key] of keys) {
        const entry = attempts.get(key) || { count: 0, until: now + interval };
        entry.count += 1;
        attempts.set(key, entry);
    }

    next();
};
