const router = require("express").Router();
const v = require("../validation/staff");
const controller = require("../controller/staff.controller");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");

router.get("/platform-members", requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN), v.query, controller.listPlatformMembers);
router.use(requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER));
router.get("/permissions", v.organization, controller.getPermissions);
router.get("/roles", v.query, controller.listRoles);
router.get("/roles/:id", v.organization, v.id, controller.getRole);
router.post("/roles", v.organization, v.role, controller.createRole);
router.put("/roles/:id", v.organization, v.id, v.role, controller.updateRole);
router.delete("/roles/:id", v.organization, v.id, controller.deleteRole);
router.get("/members", v.memberQuery, controller.listMembers);
router.get("/members/:id", v.organization, v.id, controller.getMember);
router.post("/members", v.organization, v.createMember, controller.createMember);
router.put("/members/:id", v.organization, v.id, v.updateMember, controller.updateMember);
module.exports = router;
