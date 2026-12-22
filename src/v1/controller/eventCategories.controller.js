const service = require("../services/eventCategories.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.createEventCategory = async (req, res) => {
    try {
        const result = await service.createEventCategory(req.eventInput.body);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getEventCategories = async (req, res) => {
    try {
        const result = await service.getEventCategories(req.eventInput.query);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getEventCategoryById = async (req, res) => {
    try {
        const result = await service.getEventCategoryById(req.eventInput.params.id);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateEventCategory = async (req, res) => {
    try {
        const result = await service.updateEventCategory(req.eventInput.params.id, req.eventInput.body);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deleteEventCategory = async (req, res) => {
    try {
        const result = await service.deleteEventCategory(req.eventInput.params.id);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
