const express = require("express");
const cookieParser = require("cookie-parser");
const { getAuthConfig } = require("../config");
const { DATABASE } = require("../../../common/errorMessage");

exports.mount = (app) => {
    const { requestGuard } = require("../middleware/adminAuth");
    const router = express.Router();

    const groups = [
        ["/auth", require("./auth.route")],
        ["/organizers", require("./organizers.route")],
        ["/users", require("./users.route")],
        ["/master/event-categories", require("./eventCategories.route")],
        ["/events", require("./events.route")],
    ];
    router.use(groups.map(([prefix]) => prefix), requestGuard(getAuthConfig()), cookieParser(), express.json({ limit: "2kb" }));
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
