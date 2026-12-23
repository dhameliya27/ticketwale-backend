const router = require("express").Router();
const categories = require("../controller/ticketCategories.controller");
const validation = require("../validation/zones");
const { requireWebsiteRole, requireWebsitePermission } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");

const read = requireWebsitePermission(["zones.view", "zones.create", "zones.edit"], () => true);
const manage = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN);
router.get("/", read, validation.masterList, categories.listTicketCategories);
router.get("/:id", read, validation.masterId, categories.getTicketCategory);
router.post("/", manage, validation.createMaster, categories.createTicketCategory);
router.put("/:id", manage, validation.masterId, validation.updateMaster, categories.updateTicketCategory);
router.delete("/:id", manage, validation.masterId, categories.deleteTicketCategory);
module.exports = router;

