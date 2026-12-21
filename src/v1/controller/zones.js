const service = require("../services/zones.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listZones = async (req, res) => {
    try {
        const result = await service.listZones(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getZone = async (req, res) => {
    try {
        const result = await service.getZone(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};


