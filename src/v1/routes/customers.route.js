const { requireWebsitePermission: permit } = require("../middleware/websiteAccess");
const router = require("express").Router();
const controller = require("../controller/customers.controller");
const v = require("../validation/workspace");
router.get("/", permit("customers.view"), v.customers, controller.listCustomers);
router.get("/:id", permit("customers.view"), v.id, v.scope, controller.getCustomer);
router.get("/:id/bookings", permit("customers.view"), v.id, v.bookings, controller.listCustomerBookings);
router.get("/:id/tickets", permit("customers.view"), v.id, v.tickets, controller.listCustomerTickets);
module.exports = router;
