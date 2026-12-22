const service = require("../services/publicEvents.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listPublicEvents = async (req, res) => {
    try {
        const result = await service.listPublicEvents(req.zoneInput.query);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getPublicEvent = async (req, res) => {
    try {
        const result = await service.getPublicEvent(req.zoneInput.params.id);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listPublicEventTickets = async (req, res) => {
    try {
        const result = await service.listPublicEventTickets(req.zoneInput.params.id);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

