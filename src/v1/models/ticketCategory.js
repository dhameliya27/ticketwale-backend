const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true },
    description: { type: String, default: "" },
    personsPerTicket: { type: Number, required: true, min: 1 },
    isSeasonPass: { type: Boolean, required: true },
    isActive: { type: Boolean, default: true },
    pendingWrites: { type: [mongoose.Schema.Types.ObjectId], default: [] },
}, { timestamps: true });

module.exports = mongoose.model("TicketCategoryMaster", schema);

