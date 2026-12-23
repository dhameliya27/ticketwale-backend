const service = require("../services/promoCodes.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listPromoCodes = async (req, res) => {
    try {
        const result = await service.listPromoCodes(req.commerceInput.query, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getPromoCode = async (req, res) => {
    try {
        const result = await service.getPromoCode(req.commerceInput.params.id, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.createPromoCode = async (req, res) => {
    try {
        const result = await service.createPromoCode(req.commerceInput.body, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updatePromoCode = async (req, res) => {
    try {
        const result = await service.updatePromoCode(req.commerceInput.params.id, req.commerceInput.body, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deletePromoCode = async (req, res) => {
    try {
        const result = await service.deletePromoCode(req.commerceInput.params.id, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
