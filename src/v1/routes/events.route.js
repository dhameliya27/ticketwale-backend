const router = require("express").Router();
const events = require("../controller/events.controller");
const zones = require("../controller/zones.controller");
const zoneManagement = require("../controller/zoneManagement.controller");
const gates = require("../controller/gates.controller");
const metrics = require("../controller/metrics.controller");
const workspace = require("../validation/workspace");
const validation = require("../validation/events");
const { eventUpload } = require("../middleware/eventUpload");
const { zoneUpload } = require("../middleware/zoneUpload");
const zoneValidation = require("../validation/zones");
const { requireWebsiteRole } = require("../middleware/websiteAccess");
const { WEBSITE_ROLES } = require("../constants/roles");
const eventAccess = requireWebsiteRole(WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER);
router.get("/", eventAccess, validation.eventList, events.getAllEvents);
router.get("/:id", eventAccess, validation.id, events.getEventById);
router.get("/:id/zones", eventAccess, workspace.id, workspace.zones, zones.listZones);
router.get("/:id/zones/:zoneId", eventAccess, workspace.zoneId, workspace.scope, zones.getZone);
router.post("/:id/zones", eventAccess, zoneValidation.eventId, zoneValidation.scope,
    zoneUpload, zoneValidation.createZone, zoneManagement.createZone);
router.put("/:id/zones/:zoneId", eventAccess, zoneValidation.zoneId, zoneValidation.scope,
    zoneUpload, zoneValidation.updateZone, zoneManagement.updateZone);
router.get("/:id/zones/:zoneId/delete-preview", eventAccess, zoneValidation.zoneId, zoneValidation.scope,
    zoneManagement.previewZoneDeletion);
router.delete("/:id/zones/:zoneId", eventAccess, zoneValidation.zoneId, zoneValidation.scope,
    zoneValidation.confirmZoneDelete, zoneManagement.deleteZone);
router.get("/:id/assignments", eventAccess, workspace.id, workspace.assignments, gates.listAssignments);
router.get("/:id/metrics", eventAccess, workspace.id, workspace.metrics, metrics.getEventMetrics);
router.post("/", eventAccess, eventUpload, validation.event, events.createEvent);
router.put("/:id", eventAccess, validation.id, eventUpload, validation.event, events.updateEvent);
module.exports = router;
