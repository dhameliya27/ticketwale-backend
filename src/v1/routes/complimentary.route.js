const router = require("express").Router();
const controller = require("../controller/inventory.controller");
const v = require("../validation/workspace");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");
const access = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);
router.get("/", access, v.complimentary, controller.listComplimentary);
module.exports = router;
