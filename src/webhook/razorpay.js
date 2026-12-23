const gateway = require("../../helpers/razorpay");
const bookingPayments = require("../services/bookingPayments.services");

exports.webhook = async (req, res) => {
    try {
        if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
            return res.status(503).json({ success: false, message: "Razorpay webhook is not configured." });
        }
        if (!Buffer.isBuffer(req.body) || !gateway.verifyBookingWebhook(req.body, req.get("X-Razorpay-Signature"))) {
            return res.status(401).json({ success: false, message: "Invalid webhook signature." });
        }
        let body;
        try {
            body = JSON.parse(req.body.toString("utf8"));
        } catch {
            return res.status(400).json({ success: false, message: "Invalid webhook payload." });
        }
        // A failed attempt does not cancel an order. Razorpay permits another attempt until expiry.
        if (!["order.paid", "payment.captured"].includes(body?.event)) return res.status(200).json({ success: true });
        const payment = body.payload?.payment?.entity;
        if (typeof payment?.order_id !== "string" || typeof payment?.id !== "string") {
            return res.status(400).json({ success: false, message: "Missing order/payment ID" });
        }
        const result = await bookingPayments.processPayment(payment.order_id, payment.id);
        if (result.status === 409) return res.status(200).json({ success: true, message: result.message });
        if (result.status === 202) return res.status(503).json({ success: false, message: result.message });
        return res.status(result.status).json({ success: result.success });
    } catch {
        return res.status(500).json({ success: false, message: "Payment processing must be retried." });
    }
};

exports.cashfree = async (req, res) => {
    try {

    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
}

exports.getWhatsapp = async () => {
    try {
        const mode = req.query["hub.mode"];
        const token = req.query["hub.verify_token"];
        const challenge = req.query["hub.challenge"];

        if (mode === "subscribe" && token === "ticketwale") {
            console.log("✅ Webhook verified");
            return res.status(200).send(challenge);
        }

        console.warn("Webhook verification failed");
        return res.sendStatus(403);
    } catch (error) {

    }
};

exports.whatsapp = async () => {
    try {
        const body = req.body;
        console.log("webhook POST received:", JSON.stringify(body, null, 2));
        res.sendStatus(200);
    } catch (error) {
        console.error("Webhook error:", error.message);
        res.status(500);
    }
};