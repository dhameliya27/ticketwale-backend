const mongoose = require("mongoose");

const settingSchema = new mongoose.Schema({
    convenience_fee: {
        type: Number,
    },
    gst: {
        type: Number,
    },
    is_otp: {
        type: Boolean,
        default: false
    },
    is_whatsapp: {
        type: Boolean,
        default: false
    },
}, {
    timestamps: true,
    collection: 'setting'
});

module.exports = mongoose.model("setting", settingSchema);