const { Schema, model } = require("mongoose");
const schema = new Schema({
    organizationId: Schema.Types.ObjectId,
    eventId: { type: Schema.Types.ObjectId, default: null },
    title: { type: String, required: true },
    record: { type: Schema.Types.ObjectId, required: true },
    principal: { type: Schema.Types.ObjectId, required: true },
}, { timestamps: true });
schema.index({ organizationId: 1, createdAt: -1 });
module.exports = model("WebsiteAdminActivity", schema);
