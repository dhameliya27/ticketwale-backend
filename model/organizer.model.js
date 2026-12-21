const mongoose = require("mongoose");

const OrganizerSchema = new mongoose.Schema({
    orgId : {
        type: String,
        required: true
    },
    authId : {
       type: mongoose.Schema.Types.ObjectId,
        ref: "auth"
    },
    name : {
        type: String,
        required: true
    },
    initialEventName: {
        type: String,
        select: false
    },
    description: {
        type: String
    },
    website: {
        type: String
    },
    logo : {
        type: String
    },
    t_c : {
        type: String
    },
    notes : {
        type: String
    },
    contact_person : {
        type: String
    },
    contact_email : {
        type: String,
        select: false
    },
    contact_phone : {
        type: String
    },
    address : {
        type: String
    },
    gstNumber : {
        type: String
    },
    status: {
        type: String,
    }
},{
    timestamps: true
});

module.exports = mongoose.model("Organization" , OrganizerSchema);
