const service = require("../services/ticketCategories.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listTicketCategories = async (req, res) => {
    try {
        const result = await service.listTicketCategories(req.zoneInput.query, req.websiteUser);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getTicketCategory = async (req, res) => {
    try {
        const result = await service.getTicketCategory(req.zoneInput.params.id, req.websiteUser);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.createTicketCategory = async (req, res) => {
    try {
        const result = await service.createTicketCategory(req.zoneInput.body);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateTicketCategory = async (req, res) => {
    try {
        const result = await service.updateTicketCategory(req.zoneInput.params.id, req.zoneInput.body);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deleteTicketCategory = async (req, res) => {
    try {
        const result = await service.deleteTicketCategory(req.zoneInput.params.id);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

