const router = require("express").Router();
const events = require("../controller/publicEvents.controller");
const validation = require("../validation/zones");

router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

router.get("/", validation.publicPage, events.listPublicEvents);
router.get("/:id", validation.eventId, events.getPublicEvent);
router.get("/:id/tickets", validation.eventId, events.listPublicEventTickets);
module.exports = router;

