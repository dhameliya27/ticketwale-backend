const mongoose = require("mongoose");

const ticketCategorySchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        description: {
            type: String,
            default: ""
        },
        type: String,
        masterCategoryId: { type: mongoose.Schema.Types.ObjectId, select: false },
        v1DraftOnly: { type: Boolean, select: false },

        price: {
            type: Number,
            required: true,
            min: 0
        },

        // How many people one ticket represents
        personsPerTicket: {
            type: Number,
            default: 1,
            min: 1
        },

        // Ticket/category enabled or disabled
        isActive: {
            type: Boolean,
            default: false
        },

        // Toggle category availability
        isEnabled: {
            type: Boolean,
            default: true
        },
        // Quantity available for this category
        totalQuantity: {
            type: Number,
            default: 0
        },
        soldQuantity: {
            type: Number,
            default: 0
        },
        availableQuantity: {
            type: Number,
            default: 0
        },
        holdQuantity: {
            type: Number,
            default: 0
        },
        bookingStart: {
            type: Date,
            default: null
        },
        bookingEnd: {
            type: Date,
            default: null
        },
        isSeasonPass: {
            type: Boolean,
            default: false
        },
        seasonPass: {
            enabled: Boolean,
            validFrom: {
                type: Date,
                default: null
            },
            validUntil: {
                type: Date,
                default: null
            },
            maxEntries: {
                type: Number,
            }
        }
    },
    { _id: true }
);

const zoneSchema = new mongoose.Schema(
    {
        zoneId: {
            type: String,
        },
        eventId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "event",
            required: true,
        },
        orgId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Organization",
            required: true,
        },
        zoneName: {
            type: String,
            required: true,
        },
        slug: String,
        main_image: String,
        g_images: [String],
        description: String,
        price: {
            type: Number,
            min: 0,
        },
        totalCapacity: {
            type: Number,
        },
        availableSeats: {
            type: Number,
        },
        soldSeats: {
            type: Number,
            default: 0,
        },
        holdQuantity: {
            type: Number,
            default: 0
        },
        status: {
            type: String,
            default: "active"
        },
        isSoldOut: { type: Boolean, default: false },
        ticketCategories: {
            type: [ticketCategorySchema],
            default: []
        },
        v1Inventory: { type: mongoose.Schema.Types.Mixed, select: false },
        bookingReservations: { type: mongoose.Schema.Types.Mixed, select: false },
        created_by: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "auth"
        },
        updated_by: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "auth"
        },
    },
    {
        timestamps: true,
        collection: 'zones'
    }
);

zoneSchema.index({
    orgId: 1,
    eventId: 1
});

module.exports = mongoose.model("zones", zoneSchema);
