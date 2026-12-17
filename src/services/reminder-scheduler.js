const cron = require('node-cron');
const Booking = require('../../model/booking.model');
const Event = require('../../model/event.model');
const User = require('../../model/user.model');
const eventNotificationService = require('./event-notification');

// Schedule daily reminder at 8:00 AM UTC
const scheduleEventReminders = () => {
  // Run every day at 8:00 AM
  cron.schedule('0 8 * * *', async () => {
    try {
      console.log('Running event reminder job at', new Date().toISOString());

      // Calculate tomorrow's date range
      const tomorrow = new Date();
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

      const startOfTomorrow = new Date(Date.UTC(
        tomorrow.getUTCFullYear(),
        tomorrow.getUTCMonth(),
        tomorrow.getUTCDate(),
        0,
        0,
        0,
      ));

      const endOfTomorrow = new Date(Date.UTC(
        tomorrow.getUTCFullYear(),
        tomorrow.getUTCMonth(),
        tomorrow.getUTCDate(),
        23,
        59,
        59,
      ));

      // Find events happening tomorrow
      const events = await Event.find({
        start_date: {
          $gte: startOfTomorrow,
          $lte: endOfTomorrow,
        },
      }).select('_id name main_image city organizer');

      if (events.length === 0) {
        console.log('No events found for tomorrow');
        return;
      }

      console.log(`Found ${events.length} events for tomorrow`);

      // For each event, find users with bookings and send reminders
      for (const event of events) {
        try {
          // Find all confirmed bookings for this event
          const bookings = await Booking.find({
            event: event._id,
            paymentStatus: 'paid',
          })
            .select('_id buyer')
            .populate({
              path: 'buyer',
              select: '_id fcmToken notificationPreferences',
            });

          if (bookings.length === 0) {
            console.log(`No bookings found for event ${event._id}`);
            continue;
          }

          // Extract unique users
          const uniqueUsers = [];
          const userIds = new Set();

          bookings.forEach((booking) => {
            if (booking.buyer && !userIds.has(booking.buyer._id.toString())) {
              uniqueUsers.push(booking.buyer);
              userIds.add(booking.buyer._id.toString());
            }
          });

          console.log(`Sending reminders to ${uniqueUsers.length} users for event ${event._id}`);

          // Send reminder notification
          await eventNotificationService.notifyEventReminder(event, uniqueUsers);
        } catch (eventError) {
          console.error(`Error processing event ${event._id}:`, eventError.message);
          continue;
        }
      }

      console.log('Event reminder job completed successfully');
    } catch (error) {
      console.error('Error in event reminder job:', error.message);
    }
  });

  console.log('Event reminder scheduler started (runs daily at 8:00 AM UTC)');
};

module.exports = { scheduleEventReminders };
