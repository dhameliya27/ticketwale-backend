const mongoose = require("mongoose");

const assignTicketSchema = new mongoose.Schema(
  {
    authId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "auth",
      required: true,
    },
    action: {
      type: String
    },
    current_qty: {
      type: Number,
      required: true,
    },
    new_qty: {
      type: Number,
      required: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "event",
    },
    zoneId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "zones",
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "auth",
    },
    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "auth",
    },
  },
  {
    timestamps: true,
    collection: "add_ticket_history",
  },
);

module.exports = mongoose.model("add_ticket_history", assignTicketSchema);
