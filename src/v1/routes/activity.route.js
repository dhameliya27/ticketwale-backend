const router = require("express").Router();
const controller = require("../controller/activity.controller");
const v = require("../validation/workspace");
const { requireWebsitePermission, requestedEvent } = require("../middleware/websiteAccess");
router.get("/records", requireWebsitePermission("activity.view", requestedEvent), v.activity, controller.listActivity);
router.get("/alerts", requireWebsitePermission("alerts.view", requestedEvent), v.activity, controller.listAlerts);
router.post("/alerts/:reference/acknowledge", requireWebsitePermission("alerts.acknowledge", requestedEvent),
    v.alertReference, v.activity, controller.acknowledge);
module.exports = router;
