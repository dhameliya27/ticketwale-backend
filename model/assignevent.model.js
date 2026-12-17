const mongoose = require("mongoose");

const assignEventSchema = new mongoose.Schema({
    event_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "event",
        required: true,
    },
    user_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "auth"
    },
    assign_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "auth"
    },


}, {
    timestamps: true,
    collection: 'assign_event'
});

assignEventSchema.index({ user_id: 1, event_id: 1 });
assignEventSchema.index({ user_id: 1 });
assignEventSchema.index({ event_id: 1 });

module.exports = mongoose.model("assign_event", assignEventSchema);