const router = require("express").Router();
const ticketController = require("../../controller/users/ticket");
const { verifyUser } = require("../../../middleware/user.auth")
const validate = require("../../../middleware/validate");
const ticketValidation = require("../../validation/users/ticket");

router.get("/getAll", verifyUser, ticketController.getAllTicket);
router.get("/getOne/:id", verifyUser, ticketController.getTicketById);

router.post("/split_ticket/:id", verifyUser, validate(ticketValidation.splitTicketSchema), ticketController.splitTicketById);
router.get("/get_split_ticket/:id", verifyUser, ticketController.getSplitedTicket);
router.post("/revet_split_ticket/:id", verifyUser, validate(ticketValidation.revertSplitTicketSchema), ticketController.revertSplitedTicket);

module.exports = router;
