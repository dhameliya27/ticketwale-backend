const service = require("../services/reports.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listReports = async (req, res) => {
    try {
        const result = await service.listReports(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};
exports.preview = async (req, res) => {
    try {
        const result = await service.preview(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};
exports.exportCsv = async (req, res) => {
    try {
        const result = await service.exportCsv(req.workspaceInput, req.websiteUser);
        if (!result.success) return res.status(result.status).json(result);
        return res.attachment(result.fileName).type("text/csv").send(result.csv);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};
