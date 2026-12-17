const router = require("express").Router();
const { verifyUser } = require("../../middleware/admin.auth");
const { apiAuth } = require("../../middleware/apivalidate");
const organizerController = require("../controller/organizer");
const validate = require("../../middleware/validate");
const organizerValidation = require("../validation/organizer");


router.post("/create", verifyUser, validate(organizerValidation.createOraganizerSchema), organizerController.createOrganizer);
router.put("/update/:id", verifyUser, validate(organizerValidation.updateOraganizerSchema), organizerController.updateOrganizer);
router.get("/getOne", verifyUser, organizerController.getOrganizer);

router.post("/free", verifyUser, validate(organizerValidation.freeTicketSchema), organizerController.createFreeTicket)

router.get("/allticket", verifyUser, organizerController.manageAllTicket)
router.get("/analytics", verifyUser, organizerController.manageAnalytics)
router.get("/analyticsEvent/:eventId", verifyUser, organizerController.manageAnalyticsEvent)
router.get("/dashboard", verifyUser, organizerController.dashboard)

router.post("/addticket", verifyUser, organizerController.addTicket);
router.get("/getticket", verifyUser, organizerController.getTicket);

router.post("/transferAdmin", verifyUser, validate(organizerValidation.transferAdminSchema), organizerController.transferAdmin)
router.post("/returnTicket", verifyUser, organizerController.returnTicket)

module.exports = router;
