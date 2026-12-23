const { requireWebsitePermission: permit, requestedEvent } = require("../middleware/websiteAccess");
const router = require("express").Router();
const controller = require("../controller/gates.controller");
const metrics = require("../controller/metrics.controller");
const v = require("../validation/workspace");
router.get("/check-ins", permit("gates.view", requestedEvent), v.tickets, controller.listCheckIns);
router.get("/staff", permit("gates.view", requestedEvent), v.assignments, controller.listAssignments);
router.get("/summary", permit("gates.view", requestedEvent), v.metrics, metrics.getGateSummary);
module.exports = router;
