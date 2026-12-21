const router = require("express").Router();
const controller = require("../controller/customers");
const v = require("../validation/workspace");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");
const access = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);

router.get("/", access, v.customers, controller.listCustomers);
router.get("/:id", access, v.id, v.scope, controller.getCustomer);
router.get("/:id/bookings", access, v.id, v.bookings, controller.listCustomerBookings);
router.get("/:id/tickets", access, v.id, v.tickets, controller.listCustomerTickets);

module.exports = router;
