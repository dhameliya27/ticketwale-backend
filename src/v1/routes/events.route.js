const router = require("express").Router();
const events = require("../controller/events");
const zones = require("../controller/zones");
const gates = require("../controller/gates");
const metrics = require("../controller/metrics");
const workspace = require("../validation/workspace");
const validation = require("../validation/events");
const { eventUpload } = require("../middleware/eventUpload");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");

const eventAccess = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);
router.get("/", eventAccess, validation.eventList, events.getAllEvents);
router.get("/:id", eventAccess, validation.id, events.getEventById);
router.get("/:id/zones", eventAccess, workspace.id, workspace.zones, zones.listZones);
router.get("/:id/zones/:zoneId", eventAccess, workspace.zoneId, workspace.scope, zones.getZone);
router.get("/:id/assignments", eventAccess, workspace.id, workspace.assignments, gates.listAssignments);
router.get("/:id/metrics", eventAccess, workspace.id, workspace.metrics, metrics.getEventMetrics);
router.post("/", eventAccess, eventUpload, validation.event, events.createEvent);
router.put("/:id", eventAccess, validation.id, eventUpload, validation.event, events.updateEvent);

module.exports = router;
