const service = require("../services/events.services");
const { DATABASE } = require("../../../common/errorMessage");

function respond(res, result) {
    return res.status(result.status).json(result.success ? result : { message: result.message });
}

exports.createEvent = async (req, res) => {
    try {
        return respond(res, await service.createEvent(req.eventInput.body, req.files, req.websiteUser, req.websitePrincipalId));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getAllEvents = async (req, res) => {
    try {
        return respond(res, await service.getAllEvents(req.eventInput.query, req.websiteUser));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getEventById = async (req, res) => {
    try {
        return respond(res, await service.getEventById(req.eventInput.params.id, req.websiteUser));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateEvent = async (req, res) => {
    try {
        return respond(res, await service.updateEvent(req.eventInput.params.id, req.eventInput.body, req.files, req.websiteUser, req.websitePrincipalId));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
