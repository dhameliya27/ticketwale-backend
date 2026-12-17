const router = require("express").Router();
const {verifyUser} = require("../../middleware/admin.auth");
const {apiAuth} = require("../../middleware/apivalidate");
const eventValidation = require("../validation/event");
const validate = require("../../middleware/validate");
const eventController = require("../controller/event");

router.post("/create", verifyUser, validate(eventValidation.createEventSchema), eventController.createEvent);
router.put("/update/:id", verifyUser, validate(eventValidation.updateEventSchema), eventController.updateEvent);
router.get("/getAll",verifyUser, eventController.getAllEvents);
router.get("/getOne/:id",verifyUser, eventController.getEventById);
router.delete("/delete/:id"  ,verifyUser, validate(eventValidation.deleteEventValidationSchema), eventController.deleteEvent);
router.post("/assign/:id" ,verifyUser, validate(eventValidation.assignEventValidationSchema), eventController.assignEvent);
router.post("/deleteAssign/:id" ,verifyUser, eventController.deleteAssignEvent);
router.get("/getAssign" ,verifyUser, eventController.getAssignEvent);

router.get("/publicEvent", eventController.publicEvent);
router.get("/publicEventById/:id",verifyUser, eventController.publicGetEventById);

module.exports = router;
