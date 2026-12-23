const router = require("express").Router();
const { requireWebsitePermission: permit, requestedEvent } = require("../middleware/websiteAccess");
const v = require("../validation/operations");
const controller = require("../controller/support.controller");
router.get("/", permit("support.view", requestedEvent), v.supportList, controller.listCases);
router.get("/:id", permit("support.view", requestedEvent), v.id, v.supportScope, controller.getCase);
router.post("/", permit("support.create", (req, ids) => ids.includes(req.body?.eventId)), v.createCase, controller.createCase);
router.patch("/:id", permit("support.edit", requestedEvent), v.id, v.supportScope, v.updateCase, controller.updateCase);
module.exports = router;
