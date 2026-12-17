const notificationService = require('../services/notification');
const errorMessage = require('../../common/errorMessage');

exports.sendTestNotification = async (req, res) => {
  try {
    const { userId, title, body, imageUrl } = req.body;

    if (!userId || !title || !body) {
      return res.status(400).json({
        success: false,
        message: 'userId, title, and body are required',
      });
    }

    const notification = {
      title,
      body,
      imageUrl,
      data: {
        type: 'test',
        timestamp: new Date().toISOString(),
      },
    };

    const response = await notificationService.sendToUser(userId, notification);

    return res.status(response.success ? 200 : 400).json(response);
  } catch (error) {
    console.error('Error in sendTestNotification:', error);
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

exports.subscribeToTopic = async (req, res) => {
  try {
    const { topic } = req.body;
    const userId = req.user._id;

    if (!topic) {
      return res.status(400).json({
        success: false,
        message: 'topic is required',
      });
    }

    const response = await notificationService.subscribeToTopic(userId, topic);

    return res.status(response.success ? 200 : 400).json(response);
  } catch (error) {
    console.error('Error subscribing to topic:', error);
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

exports.unsubscribeFromTopic = async (req, res) => {
  try {
    const { topic } = req.body;
    const userId = req.user._id;

    if (!topic) {
      return res.status(400).json({
        success: false,
        message: 'topic is required',
      });
    }

    const response = await notificationService.unsubscribeFromTopic(userId, topic);

    return res.status(response.success ? 200 : 400).json(response);
  } catch (error) {
    console.error('Error unsubscribing from topic:', error);
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};
