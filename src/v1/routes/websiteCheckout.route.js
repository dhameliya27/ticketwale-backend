const router = require("express").Router();
const controller = require("../controller/websiteCheckout.controller");
const { requirePublicUser } = require("../middleware/publicUser");
const input = require("../validation/websiteCommerce");

router.use(requirePublicUser);
router.post("/quote", input.quote, controller.getQuote);
router.post("/create-order", input.order, controller.createOrder);
router.post("/verify-payment", input.verifyPayment, controller.verifyPayment);
module.exports = router;
