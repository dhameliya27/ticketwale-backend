const service = require("../services/support.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listCases = async (req, res) => {
    try {
        const result = await service.listCases(req.operationInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getCase = async (req, res) => {
    try {
        const result = await service.getCase(req.operationInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.createCase = async (req, res) => {
    try {
        const result = await service.createCase(req.operationInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateCase = async (req, res) => {
    try {
        const result = await service.updateCase(req.operationInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
