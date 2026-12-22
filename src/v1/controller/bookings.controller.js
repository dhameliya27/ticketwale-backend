const service = require("../services/bookings.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listBookings = async (req, res) => {
    try {
        const result = await service.listBookings(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getBooking = async (req, res) => {
    try {
        const result = await service.getBooking(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listBookingTickets = async (req, res) => {
    try {
        const result = await service.listBookingTickets(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
