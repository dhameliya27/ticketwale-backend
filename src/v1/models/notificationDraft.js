const { Schema, model } = require("mongoose");
const draft = new Schema({
    organizationId: { type: Schema.Types.ObjectId, required: true },
    eventId: { type: Schema.Types.ObjectId, required: true },
    buyerId: { type: Schema.Types.ObjectId, required: true },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, enum: ["draft", "sending", "accepted", "failed"], default: "draft" },
    acceptedAt: Date,
}, { timestamps: true });
draft.index({ organizationId: 1, createdAt: -1 });
module.exports = model("WebsiteNotification", draft);
