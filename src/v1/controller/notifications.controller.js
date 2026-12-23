const service = require("../services/notifications.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listNotifications = async (req, res) => {
    try {
        const result = await service.listNotifications(req.operationInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getNotification = async (req, res) => {
    try {
        const result = await service.getNotification(req.operationInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.createNotification = async (req, res) => {
    try {
        const result = await service.createNotification(req.operationInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.sendNotification = async (req, res) => {
    try {
        const result = await service.sendNotification(req.operationInput, req.websiteUser, req.websiteDelivery);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
