const mongoose = require("mongoose");
const { isConfiguredDatabase } = require("../config");

const interval = 10 * 60 * 1000;
const maxThrottleEntries = 4096;
const attempts = new Map();

exports.requestGuard = (config) => (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!config) {
        return res.status(503).json({ message: "Website authentication requires a valid development environment and admin origin." });
    }

    const origin = req.get("Origin");
    const crossSite = req.get("Sec-Fetch-Site") === "cross-site";
    const mutation = !["GET", "HEAD"].includes(req.method);

    if (crossSite || ((mutation || origin) && origin !== config.origin)) {
        return res.status(403).json({ message: "The request origin is not allowed. Check TICKETWALE_ADMIN_ORIGIN." });
    }

    if (!isConfiguredDatabase(mongoose.connection, config)) {
        return res.status(503).json({ message: "Authentication is temporarily unavailable." });
    }

    req.superAdminIds = config.superAdminIds;
    next();
};

exports.throttleLogin = (req, res, next) => {
    const now = Date.now();
    const keys = [
        ["address:" + req.socket.remoteAddress, 30],
        ["email:" + req.body.email.toLowerCase(), 6],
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
