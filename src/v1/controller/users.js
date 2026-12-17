const service = require("../services/users.services");
const { DATABASE } = require("../../../common/errorMessage");

function respond(res, result) {
    return res.status(result.status).json(result.success ? result : { message: result.message });
}

exports.create = async (req, res) => {
    try {
        return respond(res, await service.createUser(req.management.body, req.websiteUser));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.list = async (req, res) => {
    try {
        return respond(res, await service.listUsers(req.management.query, req.websiteUser));
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
