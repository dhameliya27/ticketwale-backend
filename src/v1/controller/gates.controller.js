const service = require("../services/gates.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listEventStaff = async (req, res) => {
    try {
        const result = await service.listEventStaff(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};

exports.createAssignment = async (req, res) => {
    try {
        const result = await service.createAssignment({ ...req.workspaceInput, body: req.operationInput.body },
            req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};
exports.removeAssignment = async (req, res) => {
    try {
        const result = await service.removeAssignment(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch { return res.status(DATABASE[0]).json({ message: DATABASE[1] }); }
};

exports.listCheckIns = async (req, res) => {
    try {
        const result = await service.listCheckIns(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listAssignments = async (req, res) => {
    try {
        const result = await service.listAssignments(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listStaff = async (req, res) => {
    try {
        const result = await service.listStaff(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
