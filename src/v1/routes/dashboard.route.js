const router = require("express").Router();
const controller = require("../controller/metrics.controller");
const v = require("../validation/workspace");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");
const access = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);
router.get("/summary", access, v.metrics, controller.getDashboard);
module.exports = router;
