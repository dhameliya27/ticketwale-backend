const router = require("express").Router();
const organizers = require("../controller/organizers");
const validation = require("../validation/management");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");

const superAdmin = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN);
const organizerAccess = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);

router.get("/", superAdmin, validation.listOrganizers, organizers.getAllOrganizers);
router.post("/", superAdmin, validation.createOrganizer, organizers.createOrganizer);
router.get("/:id", organizerAccess, validation.getOrganizer, organizers.getOrganizerById);
router.patch("/:id", superAdmin, validation.updateOrganizer, organizers.updateOrganizer);
router.patch("/:id/status", superAdmin, validation.setOrganizerStatus, organizers.updateOrganizerStatus);

module.exports = router;
