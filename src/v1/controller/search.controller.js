const service = require("../services/search.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.searchRecords = async (req, res) => {
    try {
        const result = await service.searchRecords(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};
