const service = require("../services/events.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.createEvent = async (req, res) => {
    try {
        const result = await service.createEvent(req.eventInput.body, req.files, req.websiteUser, req.websitePrincipalId);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getAllEvents = async (req, res) => {
    try {
        const result = await service.getAllEvents(req.eventInput.query, req.websiteUser);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getEventById = async (req, res) => {
    try {
        const result = await service.getEventById(req.eventInput.params.id, req.websiteUser);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateEvent = async (req, res) => {
    try {
        const result = await service.updateEvent(req.eventInput.params.id, req.eventInput.body, req.files, req.websiteUser, req.websitePrincipalId);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
