const mongoose = require("mongoose");
require("dotenv").config();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const userSchema = new mongoose.Schema({
    userId: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ["user", "getStaff", "manager", "admin", "superAdmin", "organizer"],
        default: "user",
    },
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: false
    },
    password: {
        type: String,
        required: false
    },
    phone: {
        type: String,
        required: true
    },
    websiteOrganizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        select: false
    },
    customer_id: {
        type: String
    },
    otp: {
        type: String
    },
    otpExpire: {
        type: Date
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
    // fcmToken: {
    //     type: String,
    //     default: null,
    //       unique: true,
    //     sparse: true,
    // },
    fcmTokenUpdatedAt: {
        type: Date,
        default: null,
    },
    notificationPreferences: {
        newEvents: {
            type: Boolean,
            default: true,
        },
        bookingConfirmation: {
            type: Boolean,
            default: true,
        },
        eventReminders: {
            type: Boolean,
            default: true,
        },
        quietHours: {
            enabled: {
                type: Boolean,
                default: false,
            },
            startTime: {
                type: String,
                default: "22:00",
            },
            endTime: {
                type: String,
                default: "08:00",
            },
        },
    },
    
}, {
    timestamps: true
}, {
    collection: 'user'
});


userSchema.pre("save", async function (next) {
    if (this.isModified("password")) {
        this.password = await bcrypt.hash(this.password, 10);
    }
    next();
});

module.exports = mongoose.model("users", userSchema);
