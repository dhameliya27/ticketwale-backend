const router = require("express").Router();
const { requireWebsitePermission } = require("../middleware/websiteAccess");
const v = require("../validation/workspace");
const controller = require("../controller/search.controller");
router.get("/", requireWebsitePermission(["organizations.view", "events.view", "customers.view", "bookings.view", "tickets.view"], () => true),
    v.search, controller.searchRecords);
module.exports = router;
