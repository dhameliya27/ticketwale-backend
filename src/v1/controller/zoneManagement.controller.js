const service = require("../services/zoneManagement.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.createZone = async (req, res) => {
    try {
        const result = await service.createZone(req.zoneInput.params.id, req.zoneInput.query.organizationId, req.zoneInput.body, req.files,
            req.websiteUser, req.websitePrincipalId);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateZone = async (req, res) => {
    try {
        const result = await service.updateZone(req.zoneInput.params.id, req.zoneInput.params.zoneId, req.zoneInput.query.organizationId,
            req.zoneInput.body, req.files, req.websiteUser, req.websitePrincipalId);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.previewZoneDeletion = async (req, res) => {
    try {
        const result = await service.previewZoneDeletion(req.zoneInput.params.id, req.zoneInput.params.zoneId, req.zoneInput.query.organizationId, req.websiteUser);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deleteZone = async (req, res) => {
    try {
        const result = await service.deleteZone(req.zoneInput.params.id, req.zoneInput.params.zoneId, req.zoneInput.query.organizationId,
            req.zoneInput.body.password, req.websiteUser, req.websitePrincipalId);
        if (!result.success) return res.status(result.status).json({ message: result.message });
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

