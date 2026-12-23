const service = require("../services/staff.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.getPermissions = async (req, res) => {
    try {
        const result = await service.getPermissions(req.staffInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listPlatformMembers = async (req, res) => {
    try {
        const result = await service.listPlatformMembers(req.staffInput, req.websiteUser);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listRoles = async (req, res) => {
    try {
        const result = await service.listRoles(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getRole = async (req, res) => {
    try {
        const result = await service.getRole(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.createRole = async (req, res) => {
    try {
        const result = await service.createRole(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateRole = async (req, res) => {
    try {
        const result = await service.updateRole(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deleteRole = async (req, res) => {
    try {
        const result = await service.deleteRole(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listMembers = async (req, res) => {
    try {
        const result = await service.listMembers(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getMember = async (req, res) => {
    try {
        const result = await service.getMember(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.createMember = async (req, res) => {
    try {
        const result = await service.createMember(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateMember = async (req, res) => {
    try {
        const result = await service.updateMember(req.staffInput, req.websiteUser, req.websitePrincipalId);
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
