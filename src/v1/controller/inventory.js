const service = require("../services/inventory.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listTickets = async (req, res) => {
    try {
        const result = await service.listTickets(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getTicket = async (req, res) => {
    try {
        const result = await service.getTicket(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listComplimentary = async (req, res) => {
    try {
        const result = await service.listComplimentary(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
