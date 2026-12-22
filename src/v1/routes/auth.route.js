const router = require("express").Router();
const authController = require("../controller/auth.controller");
const validation = require("../validation/auth");
const { throttleLogin } = require("../middleware/adminAuth");
router.post(
  "/login",
  validation.validateLogin,
  throttleLogin,
  authController.login,
);
router.get(
  "/currentUser",
  validation.validateSession,
  authController.getCurrentUser,
);
router.delete("/session", validation.validateSession, authController.logout);
router.get(
  "/organizations",
  validation.validateOrganizations,
  authController.listOrganizations,
);
module.exports = router;
