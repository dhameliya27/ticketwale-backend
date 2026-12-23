const { requireWebsitePermission: permit, routeEvent } = require("../middleware/websiteAccess");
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
const operations = require("../validation/operations");
router.get("/", permit("events.view", () => true), validation.eventList, events.getAllEvents);
router.get("/:id", permit("events.view", routeEvent), validation.id, events.getEventById);
router.get("/:id/zones", permit("zones.view", routeEvent), workspace.id, workspace.zones, zones.listZones);
router.get("/:id/zones/:zoneId", permit("zones.view", routeEvent), workspace.zoneId, workspace.scope, zones.getZone);
router.post("/:id/zones", permit("zones.create", routeEvent), zoneValidation.eventId, zoneValidation.scope,
    zoneUpload, zoneValidation.createZone, zoneManagement.createZone);
router.put("/:id/zones/:zoneId", permit("zones.edit", routeEvent), zoneValidation.zoneId, zoneValidation.scope,
    zoneUpload, zoneValidation.updateZone, zoneManagement.updateZone);
router.get("/:id/zones/:zoneId/delete-preview", permit("zones.delete", routeEvent), zoneValidation.zoneId, zoneValidation.scope,
    zoneManagement.previewZoneDeletion);
router.delete("/:id/zones/:zoneId", permit("zones.delete", routeEvent), zoneValidation.zoneId, zoneValidation.scope,
    zoneValidation.confirmZoneDelete, zoneManagement.deleteZone);
router.get("/:id/assignments", permit("gates.view", routeEvent), workspace.id, workspace.assignments, gates.listAssignments);
router.get("/:id/gate-staff", permit("gates.assign", routeEvent), workspace.id, workspace.staff, gates.listEventStaff);
router.post("/:id/assignments", permit("gates.assign", routeEvent), workspace.id, workspace.scope, operations.assignment, gates.createAssignment);
router.delete("/:id/assignments/:assignmentId", permit("gates.assign", routeEvent), workspace.assignmentId, workspace.scope, gates.removeAssignment);
router.get("/:id/metrics", permit("analytics.view", routeEvent), workspace.id, workspace.metrics, metrics.getEventMetrics);
router.post("/", permit("events.create"), eventUpload, validation.event, events.createEvent);
router.put("/:id", permit("events.edit", routeEvent), validation.id, eventUpload, validation.event, events.updateEvent);
module.exports = router;
