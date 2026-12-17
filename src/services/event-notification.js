const notificationService = require('./notification');
const User = require('../../model/user.model');

const eventNotificationService = {
  // Send notification when new event is created
  notifyNewEvent: async (event) => {
    try {
      // Only proceed if event has required fields
      if (!event._id || !event.name) {
        console.log('Insufficient event data for notification');
        return null;
      }

      // Query users in the same city (if city field exists)
      let query = {};
      if (event.city) {
        query.city = event.city;
      }

      const users = await User.find(query).select('_id fcmToken notificationPreferences');

      if (users.length === 0) {
        console.log('No users found for event notification');
        return null;
      }

      // Filter users with FCM tokens and notification enabled
      const usersWithTokens = users.filter(
        (u) => u.fcmToken && u.notificationPreferences?.newEvents !== false
      );

      if (usersWithTokens.length === 0) {
        console.log('No users with valid FCM tokens');
        return null;
      }

      // Create notification payload
      const notification = {
        title: `New Event: ${event.name}`,
        body: event.city ? `A new event in ${event.city}` : 'A new event has been posted',
        imageUrl: event.main_image || undefined,
        data: {
          type: 'event_created',
          eventId: event._id.toString(),
          eventName: event.name,
          city: event.city || '',
          deepLink: `ticketwale://event/${event._id.toString()}`,
        },
      };

      // Send to all users
      const userIds = usersWithTokens.map((u) => u._id);
      const response = await notificationService.sendMulticast(userIds, notification);

      console.log('Event notification sent:', response);

      return response;
    } catch (error) {
      console.error('Error sending event notification:', error.message);
      return null;
    }
  },

  // Send notification when booking is confirmed
  notifyBookingConfirmation: async (booking, user, event, organizer) => {
    try {
      // Notification for buyer
      const buyerNotification = {
        title: '✓ Booking Confirmed!',
        body: `${event.name} - ${booking.quantity || 1} ticket(s)`,
        imageUrl: event.main_image || undefined,
        data: {
          type: 'booking_confirmed',
          bookingCode: booking.booking_code,
          eventId: event._id?.toString() || '',
          deepLink: `ticketwale://booking/${booking.booking_code}`,
        },
      };

      // Send to buyer
      if (user && user.fcmToken && user.notificationPreferences?.bookingConfirmation !== false) {
        await notificationService.sendToUser(user._id, buyerNotification);
      }

      // Notification for organizer
      if (organizer && organizer.fcmToken) {
        const organizerNotification = {
          title: 'New Booking!',
          body: `${user?.name || 'A customer'} booked ${booking.quantity || 1} ticket(s)`,
          imageUrl: event.main_image || undefined,
          data: {
            type: 'booking_for_organizer',
            bookingCode: booking.booking_code,
            eventId: event._id?.toString() || '',
            deepLink: `ticketwale://admin/booking/${booking.booking_code}`,
          },
        };

        await notificationService.sendToUser(organizer._id, organizerNotification);
      }

      return { success: true };
    } catch (error) {
      console.error('Error sending booking confirmation notification:', error.message);
      return { success: false, error: error.message };
    }
  },

  // Send reminder notification for event tomorrow
  notifyEventReminder: async (event, bookingUsers) => {
    try {
      if (!event._id || !event.name) {
        console.log('Insufficient event data for reminder');
        return null;
      }

      const notification = {
        title: 'Event Tomorrow!',
        body: `${event.name} starts tomorrow`,
        imageUrl: event.main_image || undefined,
        data: {
          type: 'event_reminder',
          eventId: event._id.toString(),
          eventName: event.name,
          deepLink: `ticketwale://event/${event._id.toString()}`,
        },
      };

      // Filter users with reminders enabled
      const usersWithReminders = bookingUsers.filter(
        (u) => u.fcmToken && u.notificationPreferences?.eventReminders !== false
      );

      if (usersWithReminders.length === 0) {
        console.log('No users with reminders enabled');
        return null;
      }

      const userIds = usersWithReminders.map((u) => u._id);
      const response = await notificationService.sendMulticast(userIds, notification);

      console.log('Event reminder notification sent:', response);

      return response;
    } catch (error) {
      console.error('Error sending event reminder notification:', error.message);
      return null;
    }
  },
};

module.exports = eventNotificationService;
