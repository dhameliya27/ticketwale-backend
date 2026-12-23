const service = require("../services/finance.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listRefunds = async (req, res) => {
    try {
        const result = await service.listRefunds(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};

exports.getOverview = async (req, res) => {
    try {
        const result = await service.getOverview(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listPayments = async (req, res) => {
    try {
        const result = await service.listPayments(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getPayment = async (req, res) => {
    try {
        const result = await service.getPayment(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
