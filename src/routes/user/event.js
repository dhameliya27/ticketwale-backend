const router = require("express").Router();
const eventController = require("../../controller/users/event");

router.get("/home", eventController.home);
router.get("/getAll", eventController.getAllEvents);
router.get("/getOne/:id", eventController.getEventById);

module.exports = router;
