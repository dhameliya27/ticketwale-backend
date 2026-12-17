const router = require('express').Router();
const { verifyUser } = require("../../middleware/user.auth");
const { apiAuth } = require("../../middleware/apivalidate");
const userController = require("../controller/user");

router.post('/login', userController.login);
router.get('/currentUser', apiAuth,verifyUser, userController.getUser);
router.post('/updateUser', apiAuth,verifyUser, userController.updateUser);
router.get('/logout', verifyUser,userController.logout);
router.post("/sendOtp", userController.sendOtp);
router.post('/update-fcm-token', verifyUser, userController.updateFcmToken);


module.exports = router;
