const router = require("express").Router();
const controller = require("../controller/websiteAccount.controller");
const { requirePublicUser } = require("../middleware/publicUser");
const input = require("../validation/websiteCommerce");

router.use(requirePublicUser);
router.get("/bookings", input.history, controller.listMyBookings);
router.get("/bookings/:id", input.id, controller.getMyBooking);
router.get("/tickets", input.history, controller.listMyTickets);
router.get("/tickets/:id", input.id, controller.getMyTicket);
router.get("/tickets/:id/qr", input.id, controller.getMyTicketPayload);
module.exports = router;
