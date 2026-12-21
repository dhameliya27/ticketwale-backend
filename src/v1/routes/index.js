const express = require("express");
const cookieParser = require("cookie-parser");
const { getAuthConfig } = require("../config");
const { DATABASE } = require("../../../common/errorMessage");

exports.mount = (app, { organizerWritersIsolated = false } = {}) => {
    const { requestGuard } = require("../middleware/adminAuth");
    const router = express.Router();

    const groups = [
        ["/auth", require("./auth.route")],
        ["/organizers", require("./organizers.route")],
        ["/users", require("./users.route")],
        ["/master/event-categories", require("./eventCategories.route")],
        ["/events", require("./events.route")],
        ["/bookings", require("./bookings.route")],
        ["/customers", require("./customers.route")],
        ["/inventory", require("./inventory.route")],
        ["/tickets", require("./tickets.route")],
        ["/complimentary-allocations", require("./complimentary.route")],
        ["/gates", require("./gates.route")],
        ["/dashboard", require("./dashboard.route")],
        ["/analytics", require("./analytics.route")],
    ];
    router.use(groups.map(([prefix]) => prefix), requestGuard(getAuthConfig()), cookieParser(),
        (req, res, next) => {
            req.organizerWritersIsolated = organizerWritersIsolated === true;
            return next();
        },
        express.json({ limit: "32kb", type: (req) => (req.method === "POST" || req.method === "PATCH") &&
            req.baseUrl.endsWith("/organizers") && /^\/(?:[a-f0-9]{24}\/?)?$/i.test(req.path) && Boolean(req.is("application/json")) }),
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
