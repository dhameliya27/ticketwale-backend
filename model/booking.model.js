const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
    {
        booking_code: {
            type: String,
            unique: true,
        },
        buyer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "users",
            required: true,
        },
        event: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "event",
            required: true,
        },
        zone: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "zones",
            required: true,
        },
        zoneCategory: [{ type: mongoose.Schema.Types.Mixed }],
        organizer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
        },
        orderId: String,
        paymentId: String,
        subtotal: Number,
        discount: {
            type: Number,
            default: 0,
        },
        tax: {
            type: Number,
            default: 0,
        },
        convenienceFee: {
            type: Number,
            default: 0,
        },
        totalAmount: Number,
        bookingStatus: {
            type: String,
        },
        paymentStatus: {
            type: String,
        },
        bookingSource: {
            type: String,
            enum: [
                "user",
                "complimentary",
                "staff",
                "sponsor",
                "media"
            ],
            default: "user"
        },
        paymentMethod: {
            type: String,
            default: "razorpay",
        },
        eventDate: { type: Date },
        expiresAt: Date,
        checkout: { type: mongoose.Schema.Types.Mixed, select: false },
        ticketProcessingStatus: String,
        ticketToken: {
            type: String,
            unique: true,
            sparse: true,
        },
        qrPayload: String,
    },
    {
        timestamps: true,
    }
);

bookingSchema.index({ organizer: 1, buyer:1, event:1, zone:1 });
bookingSchema.index({ ticketToken: 1 });
bookingSchema.index({ booking_code: 1 });
bookingSchema.index({ paymentStatus: 1 });
bookingSchema.index({ "checkout.version": 1, paymentStatus: 1, expiresAt: 1 });
bookingSchema.index({ orderId: 1 });

module.exports = mongoose.model("Booking", bookingSchema);
