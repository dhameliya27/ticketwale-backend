const mongoose = require("mongoose");
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    // Keep prior names reserved so legacy string references remain identifiable.
    names: { type: [String], required: true },
    pendingWrites: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);
module.exports = mongoose.model("EventCategory", schema);
