const router = require('express').Router();
const { verifyUser } = require("../../middleware/admin.auth");
const { apiAuth } = require("../../middleware/apivalidate");
const validate = require("../../middleware/validate");
const authValidation = require("../validation/auth");
const authController = require("../controller/auth");


router.post('/register', validate(authValidation.registerSchema), authController.register);
router.post('/login', validate(authValidation.loginValidationSchema), authController.login);
router.put('/update/:id', verifyUser, validate(authValidation.updateAuthSchema), authController.updateAuth);
router.post('/changePassword', verifyUser,validate(authValidation.changePasswordValidationSchema), authController.changePassword);
router.get('/currentUser', verifyUser, authController.getAuth);
router.get('/users', verifyUser, authController.getAllUser);
router.get('/logout', verifyUser,authController.logout);

// Create Sub Api
router.post("/createSub", verifyUser, validate(authValidation.registerUserSchema), authController.createSubUser)
router.get("/getById/:id", verifyUser, authController.getSubUser)
router.get("/getAllSub", verifyUser, authController.getAllSubUser)
router.post("/deleteSub/:id", verifyUser, validate(authValidation.deleteSubUserValidationSchema), authController.deleteSubUser)
router.post('/changePassword/:id', verifyUser,validate(authValidation.changeUserPasswordValidationSchema), authController.changeUserPassword);


module.exports = router;
