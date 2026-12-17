const ticketService = require("../../services/user/ticket");
const errorMessage = require("../../../common/errorMessage");

exports.getAllTicket = async (req, res) => {
    try {

        const response = await ticketService.getAllTicket(req.query, req.user);

        return res.status(response.status).json(response);

    } catch (error) {
        return res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1],
        });
    }
};

exports.getTicketById = async (req, res) => {
    try {

        const response = await ticketService.getTicketById(
            req.params,
            req.user
        );

        return res.status(response.status).json(response);

    } catch (error) {
        console.log(":::getEventById:::", error)
        return res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1],
        });
    }
};

exports.splitTicketById = async (req, res) => {
    try {

        const response = await ticketService.splitTicket(req.params, req.body, req.user);

        return res.status(response.status).json(response);

    } catch (error) {
        console.log(":::getEventById:::", error)
        return res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1],
        });
    }
};

exports.getSplitedTicket = async (req, res) => {
    try {

        const response = await ticketService.getSplitedTicket(req.params, req.user);

        return res.status(response.status).json(response);

    } catch (error) {
        console.log(":::getEventById:::", error)
        return res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1],
        });
    }
};

exports.revertSplitedTicket = async (req, res) => {
    try {

        const response = await ticketService.revertSplitedTicket(req.params, req.body, req.user);

        return res.status(response.status).json(response);

    } catch (error) {
        console.log(":::getEventById:::", error)
        return res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1],
        });
    }
};