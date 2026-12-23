const router = require("express").Router();
const controller = require("../controller/promoCodes.controller");
const input = require("../validation/websiteCommerce");
const { WEBSITE_ROLES } = require("../constants/roles");
const { requireWebsiteRole } = require("../middleware/websiteAccess");

router.use(requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER));
router.get("/", input.promoList, controller.listPromoCodes);
router.post("/", input.createPromo, controller.createPromoCode);
router.get("/:id", input.id, controller.getPromoCode);
router.put("/:id", input.id, input.updatePromo, controller.updatePromoCode);
router.delete("/:id", input.id, controller.deletePromoCode);

module.exports = router;
