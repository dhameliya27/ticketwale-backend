const service = require("../services/eventCategories.services");
const { DATABASE } = require("../../../common/errorMessage");

function respond(res, result) {
    return res.status(result.status).json(result.success ? result : { message: result.message });
}

exports.createEventCategory = async (req, res) => {
    try {
        return respond(res, await service.createEventCategory(req.eventInput.body));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getEventCategories = async (req, res) => {
    try {
        return respond(res, await service.getEventCategories(req.eventInput.query));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getEventCategoryById = async (req, res) => {
    try {
        return respond(res, await service.getEventCategoryById(req.eventInput.params.id));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateEventCategory = async (req, res) => {
    try {
        return respond(res, await service.updateEventCategory(req.eventInput.params.id, req.eventInput.body));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deleteEventCategory = async (req, res) => {
    try {
        return respond(res, await service.deleteEventCategory(req.eventInput.params.id));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
