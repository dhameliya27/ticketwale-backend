const router = require('express').Router();
const notificationController = require('../controller/notification');
const { verifyUser } = require('../../middleware/user.auth');

// Send test notification (for testing)
router.post('/send-test', verifyUser, notificationController.sendTestNotification);

// Subscribe to topic
router.post('/subscribe', verifyUser, notificationController.subscribeToTopic);

// Unsubscribe from topic
router.post('/unsubscribe', verifyUser, notificationController.unsubscribeFromTopic);

module.exports = router;
