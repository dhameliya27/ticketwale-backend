const express = require("express");
const cookieParser = require("cookie-parser");
const { getAuthConfig } = require("../config");
const { DATABASE } = require("../../../common/errorMessage");
exports.mount = (app, { organizerWritersIsolated = false, websiteDelivery } = {}) => {
    const { requestGuard } = require("../middleware/adminAuth");
    const router = express.Router();
    const authConfig = getAuthConfig();
    router.post("/auth/organizer-handoff", cookieParser(), (req, res, next) => {
        res.set("Cache-Control", "no-store");
        if (!authConfig.publicOrigin || req.get("Origin") !== authConfig.publicOrigin) {
            return res.status(403).json({ message: "The sign-in transfer origin is not allowed." });
        }
        req.websiteAuthConfig = authConfig;
        return next();
    }, express.urlencoded({ extended: false, limit: "1kb", parameterLimit: 2 }), (req, res, next) => {
        if (!req.is("application/x-www-form-urlencoded") || Object.keys(req.query).length ||
            Object.keys(req.body ?? {}).length !== 1 || typeof req.body.code !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(req.body.code)) {
            return res.status(400).json({ message: "Invalid sign-in transfer." });
        }
        return next();
    }, require("../controller/publicAuth.controller").redeemHandoff);
    router.use("/public-auth", requestGuard({ ...authConfig, origin: authConfig.publicOrigin }), cookieParser(), express.json({ limit: "8kb" }), (req, res, next) => {
        req.websiteAuthConfig = authConfig;
        if (websiteDelivery)
            req.websiteDelivery = websiteDelivery;
        return next();
    }, require("./publicAuth.route"), (req, res) => res.status(404).json({ message: "Endpoint not found." }));
    router.use("/public/events", require("./publicEvents.route"));
    const groups = [
        ["/auth", require("./auth.route")],
        ["/organizers", require("./organizers.route")],
        ["/users", require("./users.route")],
        ["/master/event-categories", require("./eventCategories.route")],
        ["/ticket-categories", require("./ticketCategories.route")],
        ["/promo-codes", require("./promoCodes.route")],
        ["/events", require("./events.route")],
        ["/bookings", require("./bookings.route")],
        ["/customers", require("./customers.route")],
        ["/inventory", require("./inventory.route")],
        ["/tickets", require("./tickets.route")],
        ["/complimentary-allocations", require("./complimentary.route")],
        ["/gates", require("./gates.route")],
        ["/dashboard", require("./dashboard.route")],
        ["/analytics", require("./analytics.route")],
        ["/staff", require("./staff.route")],
        ["/finance", require("./finance.route")],
        ["/activity", require("./activity.route")],
        ["/reports", require("./reports.route")],
        ["/search", require("./search.route")],
        ["/support", require("./support.route")],
        ["/notifications", require("./notifications.route")],
    ];
    router.use(groups.map(([prefix]) => prefix), requestGuard(authConfig), cookieParser(), (req, res, next) => {
        req.organizerWritersIsolated = organizerWritersIsolated === true;
        if (websiteDelivery)
            req.websiteDelivery = websiteDelivery;
        return next();
    }, express.json({ limit: "32kb", type: (req) => (req.method === "POST" || req.method === "PATCH") &&
            req.baseUrl.endsWith("/organizers") && /^\/(?:[a-f0-9]{24}\/?)?$/i.test(req.path) && Boolean(req.is("application/json")) }),
    express.json({ limit: "48kb", type: (req) => (req.method === "POST" || req.method === "PUT") &&
        req.baseUrl.endsWith("/events") && /^\/[a-f0-9]{24}\/zones(?:\/[a-f0-9]{24})?\/?$/i.test(req.path) && Boolean(req.is("application/json")) }),
    express.json({ limit: "12kb", type: (req) => ["POST", "PUT", "PATCH"].includes(req.method) &&
        /\/(?:staff|support|notifications)$/.test(req.baseUrl) && Boolean(req.is("application/json")) }),
    express.json({ limit: "2kb" }));
    for (const [prefix, routes] of groups) {
        router.use(prefix, routes, (req, res) => res.status(404).json({ message: "Endpoint not found." }));
    }
    router.use((error, req, res, next) => {
        if (res.headersSent) {
            return next(error);
        }
        if (error.status >= 400 && error.status < 500) {
            return res.status(error.status).json({ message: "Invalid request body." });
        }
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    });
    app.use("/api/v1", router);
};
