const { Schema, model } = require("mongoose");
const acknowledgment = new Schema({
    _id: String,
    principal: { type: Schema.Types.ObjectId, required: true, index: true },
    reference: { type: String, required: true },
    acknowledgedAt: { type: Date, required: true },
});
module.exports = model("WebsiteAlertAcknowledgment", acknowledgment);
