const router = require("express").Router();
const ticketController = require("../controller/ticket");
const { verifyUser } = require("../../middleware/admin.auth");

// router.post("/generate", verifyUser, ticketController.generateTickets);

// router.post("/verify", ticketController.verifyTicket);

// router.post("/scan", verifyUser, ticketController.scanTicket);
router.post("/new_scan", verifyUser, ticketController.newScan);

// router.get("/:bookingCode", verifyUser, ticketController.getTicketDetails);

// router.get("/booking/:bookingId", verifyUser, ticketController.getBookingTickets);

module.exports = router;
