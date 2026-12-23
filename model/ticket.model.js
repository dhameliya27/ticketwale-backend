const mongoose = require("mongoose");

const ticketSchema = new mongoose.Schema(
    {
        authId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "users",
        },
        organizer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
        },
        eventId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "event",
            required: true,
        },
        zoneId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "zones",
            required: true,
        },
        zoneCateId: {
            type: mongoose.Schema.Types.ObjectId,
        },
        bookId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Booking",
        },
        paymentId: {
            type: String,
        },
        orderId: {
            type: String,
        },
        ticket_number: {
            type: String,
        },
        date: Date,
        person: {
            type: Number,
            min: 0,
        },
        avalable_ticket: {
            type: Number,
            min: 0,
        },
        isFree: {
            type: Boolean,
            default: false,
        },
        status: {
            type: String,
        },
        scanned_by: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "auth"
        },
        scanned_date: {
            type: Date
        },
        scan_end_date: {
            type: Date
        },
        isSeason: {
            type: Boolean,
            default: false
        },
        scanStatus: {
            type: String,
            enum: ["NOT_SCANNED", "SCANNED", "CANCELLED"],
            default: "NOT_SCANNED",
        },
        scannedAt: Date,
        transferBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
        },
        pareteTicketId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "tickets",
        },
        scannedByStaff: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "auth",
        },
        qrPayload: String,
    },
    {
        timestamps: true,
        collection: 'tickets'
    }
);

ticketSchema.index({ organizer: 1, createdAt: -1, scanned_date: 1 });
ticketSchema.index({ bookId: 1 });
ticketSchema.index({ scanStatus: 1 });
ticketSchema.index({ qrPayload: 1 });

module.exports = mongoose.model("tickets", ticketSchema);
