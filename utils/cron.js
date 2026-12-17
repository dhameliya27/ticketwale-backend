// const cron = require("node-cron");
// const mongoose = require("mongoose");

// const Booking = require("../model/booking.model");
// const bookingHelper = require("../helpers/booking.helper");

// cron.schedule("*/30 * * * * *", async () => {

//     console.log("Running Booking Expiry Cron...");

//     const session = await mongoose.startSession();

//     try {

//         session.startTransaction();

//         const expiredBookings = await Booking.find({
//             bookingStatus: "pending",
//             paymentStatus: "pending",
//             expiresAt: {
//                 $lte: new Date(),
//             },
//         }).session(session);

//         if (!expiredBookings.length) {
//             await session.commitTransaction();
//             session.endSession();
//             return;
//         }

//         for (const booking of expiredBookings) {

//             const event = await bookingHelper.validateBooking(
//                 booking.event,
//                 session
//             );

//             if (!event) {
//                 continue;
//             }

//             await bookingHelper.releaseReservedSeats(
//                 event,
//                 booking.items,
//                 session
//             );

//             booking.bookingStatus = "expired";
//             booking.paymentStatus = "failed";

//             await booking.save({ session });

//             console.log(
//                 `Booking ${booking.bookingNumber} expired.`
//             );
//         }

//         await session.commitTransaction();

//     } catch (error) {

//         console.log(error);

//         await session.abortTransaction();

//     } finally {

//         session.endSession();

//     }

// });