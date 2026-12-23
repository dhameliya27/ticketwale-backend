const { requireWebsitePermission: permit, requestedEvent } = require("../middleware/websiteAccess");
const ticketEvent = async (req, ids) => /^[a-f0-9]{24}$/i.test(req.params.id) && Boolean(await require("../../../model/ticket.model").exists({ _id: req.params.id, eventId: { $in: ids } }));
const router = require("express").Router();
const controller = require("../controller/inventory.controller");
const v = require("../validation/workspace");
router.get("/", permit("tickets.view", requestedEvent), v.tickets, controller.listTickets);
router.get("/:id", permit("tickets.view", ticketEvent), v.id, v.scope, controller.getTicket);
module.exports = router;
