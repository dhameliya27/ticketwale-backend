const service = require("../services/organizers.services");
const deletion = require("../services/organizerDeletion.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.createOrganizer = async (req, res) => {
    try {
        const result = await service.createOrganizer(req.management.body, req.file);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getAllOrganizers = async (req, res) => {
    try {
        const { organization, role, delegated } = req.websiteUser;
        if (role !== "super_admin" && !delegated) return res.status(403).json({ message: "Access denied." });
        const query = req.management.query;
        if (organization && query.organizationId && query.organizationId !== organization.id) {
            return res.status(403).json({ message: "Organization access denied." });
        }
        const result = await service.getAllOrganizers({ ...query, organizationId: organization?.id ?? query.organizationId });
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getOrganizerById = async (req, res) => {
    try {
        const result = await service.getOrganizerById(req.management.params.id, req.websiteUser);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateOrganizer = async (req, res) => {
    try {
        const result = await service.updateOrganizer(req.management.params.id, req.management.body, req.file);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deleteOrganizerPreview = async (req, res) => {
    try {
        const result = await deletion.deleteOrganizerPreview(req.management.params.id, req.organizerWritersIsolated);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.deleteOrganizer = async (req, res) => {
    try {
        const result = await deletion.deleteOrganizer(req.management.params.id, req.management.body, req.organizerWritersIsolated);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.updateOrganizerStatus = async (req, res) => {
    try {
        const result = await service.updateOrganizerStatus(req.management.params.id, req.management.body, req.websiteDelivery?.sendOrganizerActivation);
        if (!result.success) {
            return res.status(result.status).json({ message: result.message });
        }
        return res.status(result.status).json(result);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
