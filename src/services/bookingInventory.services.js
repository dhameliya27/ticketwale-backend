const Zone = require("../../model/zone.model");

const writeConcern = { w: "majority", j: true };
const count = value => Number.isSafeInteger(value) && value >= 0;
const exact = value => value === undefined ? { $exists: false } : value;

exports.writeConcern = writeConcern;
exports.move = async (booking, action) => {
    const key = "bookingReservations." + booking._id;
    const requested = new Map(booking.zoneCategory.map(row => [String(row.id), Number(row.quantity)]));
    const lines = new Map(booking.zoneCategory.map(row => [String(row.id), row]));
    const quantity = [...requested.values()].reduce((sum, value) => sum + value, 0);
    if (!requested.size || requested.size !== booking.zoneCategory.length || quantity > 29 ||
        [...requested.values()].some(value => !count(value) || !value)) return "unavailable";

    for (let attempt = 0; attempt < 12; attempt++) {
        const zone = await Zone.collection.findOne({ _id: booking.zone, eventId: booking.event });
        if (!zone) return "unavailable";
        const state = zone.bookingReservations?.[String(booking._id)];
        if ((action === "hold" && state) || (action === "sell" && state !== "held") ||
            (action === "release" && state !== "held")) return state ?? "missing";
        const reserve = action === "hold";
        const sell = action === "sell";
        const now = new Date();
        if ((reserve || sell) && booking.expiresAt <= now) return "expired";
        if (reserve && (zone.isSoldOut || !/^active$/i.test(zone.status ?? "active"))) return "unavailable";

        const available = zone.availableSeats;
        const held = zone.holdQuantity ?? 0;
        const sold = zone.soldSeats ?? 0;
        const capacity = zone.totalCapacity;
        if (![available, held, sold, capacity].every(count) || available + held + sold !== capacity ||
            (reserve ? available : held) < quantity) return "unavailable";

        const categories = zone.ticketCategories ?? [];
        let matched = 0;
        for (const category of categories) {
            const id = String(category._id);
            const units = requested.get(id);
            if (units === undefined) continue;
            matched++;
            const currentHeld = category.holdQuantity ?? 0;
            const currentSold = category.soldQuantity ?? 0;
            const currentAvailable = category.availableQuantity;
            if (![currentHeld, currentSold, currentAvailable, category.totalQuantity].every(count) ||
                currentAvailable + currentHeld + currentSold !== category.totalQuantity ||
                (reserve ? currentAvailable : currentHeld) < units) return "unavailable";
            if (reserve && (!category.isActive || !category.isEnabled || !(category.bookingStart <= now) ||
                !category.bookingStart || !(category.bookingEnd >= now) || category.price !== lines.get(id).price ||
                (booking.checkout.channel === "website" &&
                    ((category.personsPerTicket !== lines.get(id).personsPerTicket) ||
                    Boolean(category.isSeasonPass) !== lines.get(id).isSeasonPass ||
                    (category.isSeasonPass && +category.seasonPass?.validUntil !== +new Date(lines.get(id).scanEnd)))))) return "unavailable";
        }
        if (matched !== requested.size) return "unavailable";

        const next = reserve ? "held" : sell ? "sold" : "released";
        const filter = { _id: zone._id, eventId: zone.eventId, [key]: exact(state),
            updatedAt: exact(zone.updatedAt), ticketCategories: categories, "v1Inventory.pending.remove": { $ne: true },
            status: exact(zone.status), isSoldOut: exact(zone.isSoldOut),
            availableSeats: available, soldSeats: exact(zone.soldSeats), holdQuantity: exact(zone.holdQuantity),
            totalCapacity: capacity };
        if (reserve || sell) filter.$expr = { $lt: ["$$NOW", booking.expiresAt] };
        const updates = { [key]: next, updatedAt: now,
            availableSeats: available + (reserve ? -quantity : sell ? 0 : quantity),
            holdQuantity: held + (reserve ? quantity : -quantity), soldSeats: sold + (sell ? quantity : 0) };
        for (let index = 0; index < categories.length; index++) {
            const category = categories[index];
            const units = requested.get(String(category._id));
            if (units === undefined) continue;
            updates["ticketCategories." + index + ".availableQuantity"] = category.availableQuantity + (reserve ? -units : sell ? 0 : units);
            updates["ticketCategories." + index + ".holdQuantity"] = (category.holdQuantity ?? 0) + (reserve ? units : -units);
            updates["ticketCategories." + index + ".soldQuantity"] = (category.soldQuantity ?? 0) + (sell ? units : 0);
        }
        if ((await Zone.collection.updateOne(filter, { $set: updates }, { writeConcern })).modifiedCount) return next;
    }
    throw new Error("Inventory changed concurrently. Retry required.");
};

exports.legacyEditFilter = zone => ({
    _id: zone._id, updatedAt: exact(zone.updatedAt), ticketCategories: zone.ticketCategories,
    availableSeats: exact(zone.availableSeats), soldSeats: exact(zone.soldSeats), holdQuantity: exact(zone.holdQuantity),
});
