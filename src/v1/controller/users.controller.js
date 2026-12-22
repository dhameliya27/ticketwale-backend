const service = require("../services/users.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.create = async (req, res) => {
    try {
        const result = await service.createUser(req.management.body, req.websiteUser);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.list = async (req, res) => {
    try {
        const result = await service.listUsers(req.management.query, req.websiteUser);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
