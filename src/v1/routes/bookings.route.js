const { requireWebsitePermission: permit, requestedEvent } = require("../middleware/websiteAccess");
const bookingEvent = async (req, ids) => /^[a-f0-9]{24}$/i.test(req.params.id) && Boolean(await require("../../../model/booking.model").exists({ _id: req.params.id, event: { $in: ids } }));
const router = require("express").Router();
const controller = require("../controller/bookings.controller");
const v = require("../validation/workspace");
router.get("/", permit("bookings.view", requestedEvent), v.bookings, controller.listBookings);
router.get("/:id", permit("bookings.view", bookingEvent), v.id, v.scope, controller.getBooking);
router.get("/:id/tickets", permit("tickets.view", bookingEvent), v.id, v.tickets, controller.listBookingTickets);
module.exports = router;
