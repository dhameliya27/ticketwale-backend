const { Schema, model } = require("mongoose");
const staffRole = new Schema({
    name: { type: String, required: true },
    key: { type: String, required: true },
    description: { type: String, default: "" },
    organizationId: { type: Schema.Types.ObjectId, default: null, immutable: true },
    permissions: { type: [String], required: true },
    active: { type: Boolean, default: true },
    archivedAt: Date,
}, { timestamps: true });
staffRole.index({ organizationId: 1, key: 1 }, { unique: true });
module.exports = model("WebsiteStaffRole", staffRole);
