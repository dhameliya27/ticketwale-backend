const router = require("express").Router();
const { verifyUser } = require("../../middleware/user.auth");
const { apiAuth } = require("../../middleware/apivalidate");
const paymentController = require("../controller/payment");
const validate = require("../../middleware/validate");
const paymentValidation = require("../validation/payment");


router.post("/create", verifyUser, validate(paymentValidation.createPaymentSchema), paymentController.createPayment);
router.get("/getOne/:id", verifyUser, paymentController.getPayment);
router.get("/getAll", verifyUser, paymentController.getAllPayment);
router.get("/refund", paymentController.refundPayment);

module.exports = router;
