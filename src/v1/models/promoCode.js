const { Schema, model } = require("mongoose");

const schema = new Schema(
  {
    code: { type: String, required: true, immutable: true },
    description: { type: String, default: "" },
    discountType: {
      type: String,
      enum: ["PERCENTAGE", "FIXED_AMOUNT"],
      required: true,
    },
    discountValue: { type: Number, min: 0, required: true },
    maxDiscount: Number,
    minSubtotal: Number,
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    organizationId: {
      type: Schema.Types.ObjectId,
      default: null,
      immutable: true,
    },
    eventId: Schema.Types.ObjectId,
    zoneId: Schema.Types.ObjectId,
    categoryId: Schema.Types.ObjectId,
    maxUses: Number,
    maxUsesPerUser: Number,
    isActive: { type: Boolean, default: true },
    deletedAt: Date,
    checkoutUses: { type: Schema.Types.Mixed, select: false },
  },
  { timestamps: true },
);
schema.index(
  { organizationId: 1, code: 1 },
  { unique: true, name: "promo_scope_code" },
);

const redemption = new Schema(
  {
    promoId: { type: Schema.Types.ObjectId, required: true },
    buyer: { type: Schema.Types.ObjectId, required: true },
    booking: { type: Schema.Types.ObjectId, required: true, unique: true },
    state: {
      type: String,
      enum: ["reserved", "completed", "released"],
      required: true,
    },
    expiresAt: Date,
    managedCheckout: Boolean,
  },
  { timestamps: true },
);
redemption.index({ promoId: 1, state: 1, buyer: 1 });

exports.PromoCode = model("WebsitePromoCode", schema);
exports.PromoRedemption = model("WebsitePromoRedemption", redemption);
