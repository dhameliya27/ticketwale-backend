const service = require("../services/customers.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.listCustomers = async (req, res) => {
    try {
        const result = await service.listCustomers(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getCustomer = async (req, res) => {
    try {
        const result = await service.getCustomer(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listCustomerBookings = async (req, res) => {
    try {
        const result = await service.listCustomerBookings(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.listCustomerTickets = async (req, res) => {
    try {
        const result = await service.listCustomerTickets(req.workspaceInput, req.websiteUser);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
