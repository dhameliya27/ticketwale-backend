const service = require("../services/activity.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listActivity = async (req, res) => {
    try {
        const result = await service.listActivity(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listAlerts = async (req, res) => {
    try {
        const result = await service.listAlerts(req.workspaceInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.acknowledge = async (req, res) => {
    try {
        const result = await service.acknowledge(req.workspaceInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};
