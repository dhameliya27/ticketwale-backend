const router = require("express").Router();
const controller = require("../controller/gates");
const metrics = require("../controller/metrics");
const v = require("../validation/workspace");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");
const access = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);

router.get("/check-ins", access, v.tickets, controller.listCheckIns);
router.get("/staff", access, v.assignments, controller.listAssignments);
router.get("/summary", access, v.metrics, metrics.getGateSummary);

module.exports = router;
