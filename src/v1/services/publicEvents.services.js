const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const Category = require("../models/ticketCategory");
const { DATABASE } = require("../../../common/errorMessage");
const { EVENT_STATUS } = require("../constants/events");
const { queryTimeout } = require("../utils/management");

const eventFields = "name description category venue_name address city state main_image g_images start_date end_date booking_start booking_end";
const quantity = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const price = value => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const date = value => value instanceof Date && Number.isFinite(+value) ? value : null;

function image(reference) {
    if (typeof reference !== "string") return null;
    if (/^(?:\/api\/|\/)?uploads\/(?:[\w-]+\/)*[\w-]+\.[\w]+$/.test(reference)) return reference;
    try {
        const url = new URL(reference);
        if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch { /* Invalid legacy references have no public image. */ }
    return null;
}

function eventInfo(event) {
    return {
        id: String(event._id), name: event.name, description: event.description, category: event.category ?? null,
        venue: event.venue_name, address: event.address, city: event.city ?? null, state: event.state ?? null,
        mainImage: image(event.main_image), gallery: (event.g_images ?? []).map(image).filter(Boolean),
        startsAt: date(event.start_date), endsAt: date(event.end_date),
        bookingStart: date(event.booking_start), bookingEnd: date(event.booking_end),
    };
}

function bookingState(start, end, now) {
    if (!start || !end || start >= end) return "unavailable";
    if (now < start) return "upcoming";
    if (now > end) return "closed";
    return "open";
}

exports.listPublicEvents = async ({ page, pageSize }) => {
    try {
        const filter = { status: EVENT_STATUS.PUBLISHED, end_date: { $gte: new Date() } };
        const [events, total] = await Promise.all([
            Event.find(filter).select(eventFields).sort({ start_date: 1, _id: 1 })
                .skip((page - 1) * pageSize).limit(pageSize).maxTimeMS(queryTimeout).lean(),
            Event.countDocuments(filter).maxTimeMS(queryTimeout),
        ]);
        return { success: true, status: 200, message: "Events fetched.",
            data: { items: events.map(eventInfo), page, pageSize, total } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.getPublicEvent = async (id) => {
    try {
        const event = await Event.findOne({ _id: id, status: EVENT_STATUS.PUBLISHED, end_date: { $gte: new Date() } })
            .select(eventFields).maxTimeMS(queryTimeout).lean();
        if (!event) return { success: false, status: 404, message: "Event not found." };
        return { success: true, status: 200, message: "Event fetched.", data: eventInfo(event) };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.listPublicEventTickets = async (id) => {
    try {
        const now = new Date();
        const event = await Event.findOne({ _id: id, status: EVENT_STATUS.PUBLISHED, end_date: { $gte: now } })
            .select("organizer booking_start booking_end end_date").maxTimeMS(queryTimeout).lean();
        if (!event) return { success: false, status: 404, message: "Event not found." };

        const zones = await Zone.aggregate([
            { $match: { eventId: event._id, orgId: event.organizer, status: /^(?:active|sold_out)$/i } },
            { $sort: { zoneName: 1, _id: 1 } },
            { $project: { zoneName: 1, description: 1, status: 1, main_image: 1, g_images: 1, price: 1,
                isSoldOut: 1, availableSeats: 1, ticketCategories: 1 } },
            { $lookup: { from: Category.collection.name, localField: "ticketCategories.masterCategoryId",
                foreignField: "_id", pipeline: [{ $project: { code: 1 } }], as: "masters" } },
        ]).option({ maxTimeMS: queryTimeout });
        const eventState = bookingState(date(event.booking_start), date(event.booking_end), now);
        const result = [];
        for (const zone of zones) {
            const soldOut = zone.isSoldOut === true || zone.status.toUpperCase() === "SOLD_OUT";
            const zoneStock = quantity(zone.availableSeats);
            const codes = new Map(zone.masters.map(master => [String(master._id), master.code]));
            const options = [];
            for (const item of zone.ticketCategories ?? []) {
                if (!item._id || item.isEnabled !== true || item.isActive !== true) continue;
                const start = date(item.bookingStart);
                const end = date(item.bookingEnd);
                const ownState = bookingState(start, end, now);
                const stock = quantity(item.availableQuantity);
                const season = item.isSeasonPass === true;
                const validFrom = date(item.seasonPass?.validFrom);
                const validUntil = date(item.seasonPass?.validUntil);
                const validPass = !season || (item.seasonPass?.enabled !== false &&
                    validFrom && validUntil && validFrom < validUntil && validUntil >= now && validUntil <= event.end_date);
                const amount = price(item.price);
                const people = quantity(item.personsPerTicket);
                let state = "unavailable";
                if (soldOut || stock === 0 || zoneStock === 0) state = "sold_out";
                else if (amount !== null && people > 0 && stock !== null && validPass) {
                    if (eventState === "closed" || ownState === "closed") state = "closed";
                    else if (eventState === "upcoming" || ownState === "upcoming") state = "upcoming";
                    else if (eventState === "open" && ownState === "open") state = "open";
                }
                options.push({
                    id: String(item._id), name: item.name, description: item.description ?? "", type: item.type ?? null,
                    categoryCode: codes.get(String(item.masterCategoryId)) ?? null,
                    price: amount, personsPerTicket: people || null, availableQuantity: stock, state,
                    bookingStart: start, bookingEnd: end,
                    seasonPass: season ? { validFrom, validUntil } : null,
                });
            }
            const legacy = !(zone.ticketCategories ?? []).length && price(zone.price) !== null;
            if (options.length || legacy) {
                result.push({ id: String(zone._id), name: zone.zoneName, description: zone.description ?? "",
                    mainImage: image(zone.main_image), gallery: (zone.g_images ?? []).map(image).filter(Boolean),
                    availableSeats: zoneStock, tickets: options,
                    legacy: legacy ? { price: price(zone.price), state: soldOut || zoneStock === 0 ? "sold_out" : "unavailable" } : null });
            }
        }
        return { success: true, status: 200, message: "Event tickets fetched.", data: { eventId: id, zones: result } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

