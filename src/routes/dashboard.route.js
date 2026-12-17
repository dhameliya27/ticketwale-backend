const router = require('express').Router();
const { verifyUser } = require("../../middleware/user.auth");
const { apiAuth } = require("../../middleware/apivalidate");


const dashboardController = require("../controller/dashboard");

router.get('/get', apiAuth, dashboardController.get);


module.exports = router;
