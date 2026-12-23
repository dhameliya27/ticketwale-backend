const router = require("express").Router();
const controller = require("../controller/metrics.controller");
const v = require("../validation/workspace");
const { requireWebsitePermission } = require("../middleware/websiteAccess");
const access = requireWebsitePermission("dashboard.view");
router.get("/summary", access, v.metrics, controller.getDashboard);
module.exports = router;
