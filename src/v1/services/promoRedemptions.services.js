const { PromoCode, PromoRedemption } = require("../models/promoCode");
const { writeConcern } = require("../../services/bookingInventory.services");

exports.usage = async (promo, buyer) => {
    const previous = { promoId: promo._id, managedCheckout: { $ne: true },
        $or: [{ state: "completed" }, { state: "reserved", expiresAt: { $gt: new Date() } }] };
    const entries = Object.values(promo.checkoutUses ?? {}).filter(entry => entry.state !== "released");
    const [total, personal] = await Promise.all([
        promo.maxUses ? PromoRedemption.countDocuments(previous) : 0,
        promo.maxUsesPerUser ? PromoRedemption.countDocuments({ ...previous, buyer }) : 0,
    ]);
    return { total: entries.length + total,
        personal: entries.filter(entry => entry.buyer === String(buyer)).length + personal };
};

exports.move = async (booking, state) => {
    const reference = booking.checkout.promo;
    if (!reference) return true;
    const key = String(booking._id);
    const path = "checkoutUses." + key;
    const buyer = String(booking.buyer);
    for (let attempt = 0; attempt < 12; attempt++) {
        const promo = await PromoCode.findById(reference.id).select("+checkoutUses").lean();
        if (!promo) return state === "released";
        const current = promo.checkoutUses?.[key];
        if (current && current.buyer !== buyer) throw new Error("Promo owner mismatch.");
        if (state === current?.state) return true;
        if (state === "completed" && current?.state !== "reserved") return false;
        if (state === "released" && current?.state !== "reserved") return current?.state !== "completed";
        const filter = { _id: promo._id, [path]: current ?? { $exists: false } };
        if (state === "reserved") {
            const now = new Date();
            if (current || !promo.isActive || promo.deletedAt || promo.validFrom > now || promo.validUntil < now ||
                +promo.updatedAt !== +reference.updatedAt || booking.expiresAt <= now) return false;
            const usage = await exports.usage(promo, booking.buyer);
            if ((promo.maxUses && usage.total >= promo.maxUses) ||
                (promo.maxUsesPerUser && usage.personal >= promo.maxUsesPerUser)) return false;
            filter.checkoutUses = promo.checkoutUses ?? { $exists: false };
            filter.updatedAt = promo.updatedAt;
            filter.$expr = { $lt: ["$$NOW", booking.expiresAt] };
        }
        if ((await PromoCode.collection.updateOne(filter, { $set: { [path]: { buyer, state } } },
            { writeConcern })).modifiedCount) return true;
    }
    throw new Error("Promo usage changed concurrently. Retry required.");
};

exports.record = async (booking, state) => {
    if (!booking.checkout.promo) return;
    await PromoRedemption.updateOne({ _id: booking._id, booking: booking._id }, { $set: { state },
        $setOnInsert: { promoId: booking.checkout.promo.id, buyer: booking.buyer,
            expiresAt: booking.expiresAt, managedCheckout: true } }, { upsert: true, writeConcern }).catch(error => {
        if (error.code !== 11000) throw error;
    });
};
