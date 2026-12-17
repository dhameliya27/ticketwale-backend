const express = require("express");
const cookieParser = require("cookie-parser");
const { getConfig } = require("../config");
const { DATABASE } = require("../../../common/errorMessage");

exports.mount = (app) => {
    const config = getConfig();
    if (!config) {
        console.warn("Website authentication configuration is unavailable. Check NODE_ENV, DB_URL, TICKETWALE_ADMIN_ORIGIN, and any configured Super Admin IDs.");
    }

    const { requestGuard } = require("../middleware/adminAuth");
    const router = express.Router();

    const groups = [
        ["/auth", require("./auth.route")],
        ["/organizers", require("./organizers.route")],
        ["/users", require("./users.route")],
    ];
    router.use(groups.map(([prefix]) => prefix), requestGuard(config), cookieParser(), express.json({ limit: "2kb" }));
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
