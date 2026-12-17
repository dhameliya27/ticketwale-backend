const router = require('express').Router();
const razorpayController = require("../webhook/razorpay");


router.post('/razorpay',  razorpayController.webhook);
router.post('/cashfree',  razorpayController.cashfree);
router.get('/whatsapp',  razorpayController.getWhatsapp);
router.post('/whatsapp',  razorpayController.whatsapp);


module.exports = router;
