const service = require("../services/websiteAccount.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listMyBookings = async (req, res) => {
    try {
        const result = await service.listMyBookings(req.commerceInput.query, req.publicAccount);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getMyBooking = async (req, res) => {
    try {
        const result = await service.getMyBooking(req.commerceInput.params.id, req.publicAccount);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listMyTickets = async (req, res) => {
    try {
        const result = await service.listMyTickets(req.commerceInput.query, req.publicAccount);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getMyTicket = async (req, res) => {
    try {
        const result = await service.getMyTicket(req.commerceInput.params.id, req.publicAccount);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getMyTicketPayload = async (req, res) => {
    try {
        const result = await service.getMyTicketPayload(req.commerceInput.params.id, req.publicAccount);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
