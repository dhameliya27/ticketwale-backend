const mongoose = require("mongoose");
require("dotenv").config();
const bcrypt = require("bcrypt");

const authSchema = new mongoose.Schema({
    authId: {
        type: String,
        required: true
    },
    role: {
        type: String,
    },
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true
    },
    password: {
        type: String,
        required: true
    },
    phone: {
        type: String,
        required: true
    },
    is_status: {
        type: Boolean,
        default: true
    },
    status: {
        type: String
    },
    websiteManagedOrganizer: {
        type: Boolean,
        select: false
    },
    websiteStaffRoleId: { type: mongoose.Schema.Types.ObjectId, select: false },
    websiteStaffEventIds: { type: [mongoose.Schema.Types.ObjectId], default: undefined, select: false },
    created_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "auth"
    },
    updated_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "auth"
    },
    org_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "auth"
    },
    organization_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
    },
    is_first: {
        type: Boolean,
        default: false
    },
    tokens: [
        {
            token: {
                type: String,
                required: true
            },
            hashId: String,
        }
    ],
    fcmToken: {
        type: [String],
        default: []
    },

}, {
    timestamps: true,
    collection: 'auth'
});
authSchema.index({ email: 1, role: 1 }, { unique: true, partialFilterExpression: { role: "website_staff" } });


authSchema.pre("save", async function (next) {
    if (this.isModified("password")) {
        this.password = await bcrypt.hash(this.password, 10);
    }
    next();
});

module.exports = mongoose.model("auth", authSchema);
