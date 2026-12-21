const service = require("../services/metrics.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.getGateSummary = async (req, res) => {
    try {
        const result = await service.getGateSummary(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getDashboard = async (req, res) => {
    try {
        const result = await service.getDashboard(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getAnalytics = async (req, res) => {
    try {
        const result = await service.getAnalytics(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getEventMetrics = async (req, res) => {
    try {
        const result = await service.getEventMetrics(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
