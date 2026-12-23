const service = require("../services/websiteCheckout.services");
const { DATABASE } = require("../../../common/errorMessage");

exports.getQuote = async (req, res) => {
    try {
        const result = await service.getQuote(req.commerceInput.body, req.publicAccount);
        return res.status(result.status).json(result.success ? result : { message: result.message });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.createOrder = async (req, res) => {
    try {
        const result = await service.createOrder(req.commerceInput.body, req.publicAccount);
        return res.status(result.status).json(result.success ? result : { message: result.message, code: result.code });
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.verifyPayment = async (req, res) => {
    try {
        const result = await service.verifyPayment(req.commerceInput.body, req.publicAccount);
        return res.status(result.status).json(result.status < 400 ? { success: true, data: result.data } : { message: result.message });
    } catch {
        return res.status(503).json({ message: "Payment status could not be verified. Check My Bookings for updates." });
    }
};
