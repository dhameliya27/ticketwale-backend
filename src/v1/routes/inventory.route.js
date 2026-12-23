const { requireWebsitePermission: permit, requestedEvent } = require("../middleware/websiteAccess");
const router = require("express").Router();
const controller = require("../controller/zones.controller");
const v = require("../validation/workspace");
router.get("/", permit("inventory.view", requestedEvent), v.zones, controller.listZones);
module.exports = router;
