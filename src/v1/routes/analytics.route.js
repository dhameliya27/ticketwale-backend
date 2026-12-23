const { requireWebsitePermission: permit, requestedEvent } = require("../middleware/websiteAccess");
const router = require("express").Router();
const controller = require("../controller/metrics.controller");
const v = require("../validation/workspace");
router.get("/:section", permit("analytics.view", requestedEvent), v.section, v.metrics, controller.getAnalytics);
module.exports = router;
