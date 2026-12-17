const admin = require('../../helpers/firebase');
const Booking = require('../../model/booking.model');

const notificationService = {
  // Send notification to single user (supports multiple devices)
  sendToUser: async (userId, notification) => {
    try {
      const User = require('../../model/user.model');
      const user = await User.findById(userId);

      if (!user || !user.fcmToken || user.fcmToken.length === 0) {
        return {
          success: false,
          message: 'User or FCM token not found',
        };
      }

      // Handle both single token (string) and multiple tokens (array)
      const tokens = Array.isArray(user.fcmToken) ? user.fcmToken : [user.fcmToken];

      // If user has only one token, send single message
      if (tokens.length === 1) {
        const response = await admin.messaging().send({
          token: tokens[0],
          notification: {
            title: notification.title,
            body: notification.body,
            imageUrl: notification.imageUrl || undefined,
          },
          data: notification.data || {},
          android: {
            priority: notification.priority || 'high',
            ttl: 86400, // 24 hours
          },
        });

        console.log('Notification sent to user (single device):', response);
        return {
          success: true,
          messageId: response,
        };
      }

      // If user has multiple tokens, send to all devices
      const message = {
        notification: {
          title: notification.title,
          body: notification.body,
          imageUrl: notification.imageUrl || undefined,
        },
        data: notification.data || {},
        android: {
          priority: notification.priority || 'high',
          ttl: 86400,
        },
      };

      const response = await admin.messaging().sendMulticast({
        tokens,
        ...message,
      });

      console.log(`Notification sent to user (${tokens.length} devices):`, {
        successCount: response.successCount,
        failureCount: response.failureCount,
      });

      // Remove invalid tokens
      response.responses.forEach((resp, index) => {
        if (!resp.success) {
          const error = resp.error;
          if (
            error.code === 'messaging/invalid-registration-token' ||
            error.code === 'messaging/registration-token-not-registered'
          ) {
            console.log(`Removing invalid token: ${tokens[index]}`);
            User.findByIdAndUpdate(userId, { $pull: { fcmToken: tokens[index] } }).catch((err) =>
              console.error('Error removing invalid token:', err),
            );
          }
        }
      });

      return {
        success: true,
        successCount: response.successCount,
        failureCount: response.failureCount,
      };
    } catch (error) {
      console.error('Error sending notification to user:', error.message);
      return {
        success: false,
        message: error.message,
      };
    }
  },

  // Send notification to multiple users (batch) - supports multi-device per user
  sendMulticast: async (userIds, notification) => {
    try {
      const User = require('../../model/user.model');
      const users = await User.find({ _id: { $in: userIds }, fcmToken: { $exists: true, $not: { $size: 0 } } });

      if (users.length === 0) {
        return {
          success: false,
          message: 'No users with FCM tokens found',
        };
      }

      // Flatten all tokens from all users (handles multiple devices per user)
      const tokenMap = []; // Keep track of token to userId mapping
      const tokens = [];
      
      users.forEach((user) => {
        const userTokens = Array.isArray(user.fcmToken) ? user.fcmToken : [user.fcmToken];
        userTokens.forEach((token) => {
          tokens.push(token);
          tokenMap.push({ token, userId: user._id });
        });
      });

      if (tokens.length === 0) {
        return {
          success: false,
          message: 'No valid FCM tokens found',
        };
      }

      const message = {
        notification: {
          title: notification.title,
          body: notification.body,
          imageUrl: notification.imageUrl || undefined,
        },
        data: notification.data || {},
        android: {
          priority: notification.priority || 'high',
          ttl: 86400,
        },
      };

      const response = await admin.messaging().sendMulticast({
        tokens,
        ...message,
      });

      console.log(`Notification sent to ${tokens.length} devices across ${users.length} users. Success: ${response.successCount}, Failed: ${response.failureCount}`);

      // Remove invalid tokens
      response.responses.forEach((resp, index) => {
        if (!resp.success) {
          const error = resp.error;
          if (
            error.code === 'messaging/invalid-registration-token' ||
            error.code === 'messaging/registration-token-not-registered'
          ) {
            const tokenInfo = tokenMap[index];
            console.log(`Removing invalid token: ${tokenInfo.token}`);
            User.findByIdAndUpdate(tokenInfo.userId, { $pull: { fcmToken: tokenInfo.token } }).catch((err) =>
              console.error('Error removing invalid token:', err),
            );
          }
        }
      });

      return {
        success: true,
        totalDevices: tokens.length,
        successCount: response.successCount,
        failureCount: response.failureCount,
      };
    } catch (error) {
      console.error('Error sending multicast notification:', error.message);
      return {
        success: false,
        message: error.message,
      };
    }
  },

  // Send notification to users based on topic
  sendToTopic: async (topic, notification) => {
    try {
      const response = await admin.messaging().send({
        topic,
        notification: {
          title: notification.title,
          body: notification.body,
          imageUrl: notification.imageUrl || undefined,
        },
        data: notification.data || {},
        android: {
          priority: notification.priority || 'high',
          ttl: 86400,
        },
      });

      console.log('Notification sent to topic:', response);

      return {
        success: true,
        messageId: response,
      };
    } catch (error) {
      console.error('Error sending notification to topic:', error.message);
      return {
        success: false,
        message: error.message,
      };
    }
  },

  // Subscribe user to topic (supports multiple devices)
  subscribeToTopic: async (userId, topic) => {
    try {
      const User = require('../../model/user.model');
      const user = await User.findById(userId);

      if (!user || !user.fcmToken || user.fcmToken.length === 0) {
        return {
          success: false,
          message: 'User or FCM token not found',
        };
      }

      const tokens = Array.isArray(user.fcmToken) ? user.fcmToken : [user.fcmToken];

      // Subscribe all devices to topic
      await admin.messaging().subscribeToTopic(tokens, topic);

      console.log(`User ${userId} (${tokens.length} devices) subscribed to topic: ${topic}`);

      return {
        success: true,
        message: `Subscribed to topic: ${topic}`,
        devicesSubscribed: tokens.length,
      };
    } catch (error) {
      console.error('Error subscribing to topic:', error.message);
      return {
        success: false,
        message: error.message,
      };
    }
  },

  // Unsubscribe user from topic (supports multiple devices)
  unsubscribeFromTopic: async (userId, topic) => {
    try {
      const User = require('../../model/user.model');
      const user = await User.findById(userId);

      if (!user || !user.fcmToken || user.fcmToken.length === 0) {
        return {
          success: false,
          message: 'User or FCM token not found',
        };
      }

      const tokens = Array.isArray(user.fcmToken) ? user.fcmToken : [user.fcmToken];

      // Unsubscribe all devices from topic
      await admin.messaging().unsubscribeFromTopic(tokens, topic);

      console.log(`User ${userId} (${tokens.length} devices) unsubscribed from topic: ${topic}`);

      return {
        success: true,
        message: `Unsubscribed from topic: ${topic}`,
        devicesUnsubscribed: tokens.length,
      };
    } catch (error) {
      console.error('Error unsubscribing from topic:', error.message);
      return {
        success: false,
        message: error.message,
      };
    }
  },
};

module.exports = notificationService;
