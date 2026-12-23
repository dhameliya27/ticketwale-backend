const router = require("express").Router();
const controller = require("../controller/reports.controller");
const v = require("../validation/workspace");
const { requireWebsitePermission, requestedEvent } = require("../middleware/websiteAccess");
router.get("/", requireWebsitePermission("reports.view", () => true), controller.listReports);
router.get("/:report", requireWebsitePermission("reports.view", requestedEvent), v.report, v.reportParams, controller.preview);
router.get("/:report/export", requireWebsitePermission("reports.export", requestedEvent), v.report, v.reportParams, controller.exportCsv);
module.exports = router;
