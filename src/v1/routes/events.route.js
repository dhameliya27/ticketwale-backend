const router = require("express").Router();
const events = require("../controller/events");
const validation = require("../validation/events");
const { eventUpload } = require("../middleware/eventUpload");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");

const eventAccess = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);
router.get("/", eventAccess, validation.eventList, events.getAllEvents);
router.get("/:id", eventAccess, validation.id, events.getEventById);
router.post("/", eventAccess, eventUpload, validation.event, events.createEvent);
router.put("/:id", eventAccess, validation.id, eventUpload, validation.event, events.updateEvent);

module.exports = router;
