const router = require("express").Router();
const gates = require("../controller/gates");
const workspace = require("../validation/workspace");
const organizers = require("../controller/organizers");
const validation = require("../validation/management");
const { organizerUpload } = require("../middleware/organizerUpload");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");

const superAdmin = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN);
const organizerAccess = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);

router.get("/", superAdmin, validation.listOrganizers, organizers.getAllOrganizers);
router.post("/", superAdmin, organizerUpload, validation.createOrganizer, organizers.createOrganizer);
router.get("/:id", organizerAccess, validation.getOrganizer, organizers.getOrganizerById);
router.get("/:id/team", organizerAccess, workspace.id, workspace.staff, gates.listStaff);
router.patch("/:id", superAdmin, organizerUpload, validation.updateOrganizer, organizers.updateOrganizer);
router.patch("/:id/status", superAdmin, validation.setOrganizerStatus, organizers.updateOrganizerStatus);
router.get("/:id/delete-preview", superAdmin, validation.deleteOrganizerPreview, organizers.deleteOrganizerPreview);
router.delete("/:id", superAdmin, validation.deleteOrganizer, organizers.deleteOrganizer);

module.exports = router;
