const router = require("express").Router();
const categories = require("../controller/eventCategories");
const validation = require("../validation/events");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");

const readAccess = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);
const manage = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN);
router.get("/", readAccess, validation.categoryList, categories.getEventCategories);
router.get("/:id", readAccess, validation.id, categories.getEventCategoryById);
router.post("/", manage, validation.category, categories.createEventCategory);
router.put("/:id", manage, validation.id, validation.category, categories.updateEventCategory);
router.delete("/:id", manage, validation.id, categories.deleteEventCategory);

module.exports = router;
