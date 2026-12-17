const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
    {
        paymentNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },

        booking: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "booking",
            required: true,
            index: true,
        },

        buyer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true,
            index: true,
        },

        organizer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "organizer",
            required: true,
            index: true,
        },

        event: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "event",
            required: true,
            index: true,
        },

        gateway: {
            type: String,
            enum: [
                "razorpay",
                "stripe",
                "payu",
                "cashfree",
                "offline"
            ],
            default: "razorpay",
        },

        currency: {
            type: String,
            default: "INR",
            uppercase: true,
        },

        amount: {
            type: Number,
            required: true,
            min: 0,
        },

        convenienceFee: {
            type: Number,
            default: 0,
        },

        tax: {
            type: Number,
            default: 0,
        },

        discount: {
            type: Number,
            default: 0,
        },

        totalAmount: {
            type: Number,
            required: true,
        },

        // Razorpay Order ID
        orderId: {
            type: String,
            index: true,
        },

        // Razorpay Payment ID
        paymentId: {
            type: String,
            index: true,
        },

        // Razorpay Signature
        signature: {
            type: String,
        },

        method: {
            type: String,
            default: null,
        },

        status: {
            type: String,
            enum: [
                "created",
                "pending",
                "paid",
                "failed",
                "cancelled",
                "refunded"
            ],
            default: "created",
            index: true,
        },

        paidAt: {
            type: Date,
        },

        failureReason: {
            type: String,
        },

        refundAmount: {
            type: Number,
            default: 0,
        },

        refundedAt: {
            type: Date,
        },

        remarks: {
            type: String,
            trim: true,
        },

    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model("payment", paymentSchema);