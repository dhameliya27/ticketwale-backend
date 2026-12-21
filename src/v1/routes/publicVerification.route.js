const router = require("express").Router();
const controller = require("../controller/publicVerification");
const validate = require("../validation/publicVerification");

router.get("/verification", validate.state, controller.getState);
router.post("/user/register", validate.user, controller.registerUser);
router.post("/organizer/register", validate.organizer, controller.registerOrganizer);
router.post("/register/verify-otp", validate.otp, controller.verifyRegistration);
router.post("/register/resend-otp", validate.resend, controller.resendRegistration);
router.post("/register/set-password", validate.password, controller.setPassword);
router.post("/forgot-password", validate.recovery, controller.forgotPassword);
router.post("/forgot-password/verify-otp", validate.otp, controller.verifyRecovery);
router.post("/forgot-password/resend-otp", validate.recoveryResend, controller.resendRecovery);
router.post("/reset-password", validate.password, controller.resetPassword);

module.exports = router;
