const { Schema, model } = require("mongoose");
const note = new Schema({ text: String, author: Schema.Types.ObjectId, createdAt: Date }, { _id: false });
const supportCase = new Schema({
    subject: { type: String, required: true },
    organizationId: { type: Schema.Types.ObjectId, required: true },
    eventId: Schema.Types.ObjectId,
    buyerId: Schema.Types.ObjectId,
    assigneeId: Schema.Types.ObjectId,
    priority: { type: String, enum: ["low", "normal", "high"], default: "normal" },
    status: { type: String, enum: ["open", "pending", "resolved"], default: "open" },
    notes: { type: [note], default: [] },
    resolution: String,
}, { timestamps: true });
supportCase.index({ organizationId: 1, updatedAt: -1 });
module.exports = model("WebsiteSupportCase", supportCase);
