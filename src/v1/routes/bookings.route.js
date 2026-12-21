const router = require("express").Router();
const controller = require("../controller/bookings");
const v = require("../validation/workspace");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");
const access = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);

router.get("/", access, v.bookings, controller.listBookings);
router.get("/:id", access, v.id, v.scope, controller.getBooking);
router.get("/:id/tickets", access, v.id, v.tickets, controller.listBookingTickets);

module.exports = router;
