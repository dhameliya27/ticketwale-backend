const router = require('express').Router();


const userRoute = require("./users.routes");
router.use('/user', userRoute);

const organizerRoute = require("./organizer.routes");
router.use("/organizer" , organizerRoute);

const eventRoute = require("./event.route");
router.use("/event" , eventRoute);

const dashboardRoute = require("./dashboard.route");
router.use("/dashboard" , dashboardRoute);

router.use("/upload", require("./upload.route"));
router.use("/auth", require("./auth.route"));
router.use("/zone", require("./zone.route"));

// Payment 
router.use("/payment", require("./payment.route"));

// Notifications
router.use("/notification", require("./notification.route"));
router.use("/webhook", require("./webhook.route"));

// Ticket Scanning
router.use("/ticket", require("./ticket.route"));

// User Api
router.use("/user/event", require("./user/event"));
router.use("/user/ticket", require("./user/ticket"));

module.exports = router;