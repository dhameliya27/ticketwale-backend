const mongoose = require("mongoose");
const { EVENT_STATUS, REFUND_POLICY } = require("../src/v1/constants/events");

const eventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      unique: true,
    },

    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      unique: true,
    },

    description: {
      type: String,
      required: true,
    },

    category: {
      type: String,
    },
    event_category_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventCategory",
    },
    refund_policy: {
      type: String,
      enum: Object.values(REFUND_POLICY),
    },

    main_image: String,

    g_images: [String],

    venue_name: {
      type: String,
      required: true,
    },

    address: {
      type: String,
      required: true,
    },

    city: String,

    state: String,

    location_link: String,

    start_date: {
      type: Date,
      required: true,
    },

    end_date: {
      type: Date,
      required: true,
    },

    booking_start: {
      type: Date,
      required: true,
    },

    booking_end: {
      type: Date,
      required: true,
    },
    total_zone: {
      type: Number,
      default: 0,
    },
    total_capacity: {
      type: Number,
      default: 0,
    },
    v1ZoneDeltas: { type: mongoose.Schema.Types.Mixed, select: false },

    total_sold: {
      type: Number,
      default: 0,
    },
    available_seats: {
      type: Number,
      default: 0,
    },
    reserved_seats: {
      type: Number,
      default: 0,
    },
    max_book: {
      type: Number,
    },
    status: {
      type: String,
    },
    pincode: { type: String, required() { return !this.event_category_id; } },
    t_c: String,
    lat: String,
    long: String,
    isBanner: { type: Boolean, default: false },
    isTicket: { type: Boolean, default: false },
    isTrending: { type: Boolean, default: false },
    isSport: { type: Boolean, default: false },

    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "auth",
    },

    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "auth",
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ organizer: 1, status: 1 });

eventSchema.statics.publicVisibility = function () {
    return { $or: [{ event_category_id: null }, { status: EVENT_STATUS.PUBLISHED }] };
};

module.exports = mongoose.model("event", eventSchema);
