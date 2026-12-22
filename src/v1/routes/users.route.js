const router = require("express").Router();
const users = require("../controller/users.controller");
const validation = require("../validation/management");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");
const organizerAccess = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);
router.get("/", organizerAccess, validation.listUsers, users.list);
router.post("/", organizerAccess, validation.createUser, users.create);
module.exports = router;
