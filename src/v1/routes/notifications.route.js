const router = require("express").Router();
const { requireWebsitePermission: permit, requestedEvent } = require("../middleware/websiteAccess");
const v = require("../validation/operations");
const controller = require("../controller/notifications.controller");
router.get("/", permit("notifications.view", requestedEvent), v.notificationsList, controller.listNotifications);
router.get("/:id", permit("notifications.view", requestedEvent), v.id, v.supportScope, controller.getNotification);
router.post("/", permit("notifications.create", (req, ids) => ids.includes(req.body?.eventId)), v.createNotification, controller.createNotification);
router.post("/:id/send", permit("notifications.send", requestedEvent), v.id, v.supportScope, controller.sendNotification);
module.exports = router;
