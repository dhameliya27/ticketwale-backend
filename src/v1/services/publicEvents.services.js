const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const Category = require("../models/ticketCategory");
const EventCategory = require("../models/eventCategory");
const Organization = require("../../../model/organizer.model");
const { DATABASE } = require("../../../common/errorMessage");
const { EVENT_STATUS } = require("../constants/events");
const { queryTimeout, searchFilter } = require("../utils/management");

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
        locationLink: image(event.location_link),
        organizer: event.org?.name ? { name: event.org.name, logo: image(event.org.logo) } : null,
        terms: event.t_c ?? null, refundPolicy: event.refund_policy ?? null, startingPrice: event.startingPrice ?? null,
    };
}

function bookingState(start, end, now) {
    if (!start || !end || start >= end) return "unavailable";
    if (now < start) return "upcoming";
    if (now > end) return "closed";
    return "open";
}

function catalogue(match) {
    return [
        { $match: match },
        { $lookup: { from: EventCategory.collection.name, localField: "event_category_id", foreignField: "_id",
            pipeline: [{ $project: { name: 1 } }], as: "master" } },
        { $lookup: { from: Organization.collection.name, localField: "organizer", foreignField: "_id",
            pipeline: [{ $project: { name: 1, logo: 1 } }], as: "publicOrganizer" } },
        { $set: { category: { $ifNull: [{ $first: "$master.name" }, "$category"] }, org: { $first: "$publicOrganizer" } } },
        { $project: { name: 1, description: 1, category: 1, venue_name: 1, address: 1, city: 1, state: 1, main_image: 1,
            g_images: 1, start_date: 1, end_date: 1, booking_start: 1, booking_end: 1, location_link: 1, organizer: 1,
            isSport: 1, org: 1, createdAt: 1, t_c: 1, refund_policy: 1 } },
    ];
}

function ticketPrices(now) {
    return [
        { $lookup: { from: Zone.collection.name, localField: "_id", foreignField: "eventId",
            let: { organizer: "$organizer", eventEnd: "$end_date" },
            pipeline: [
                { $match: { status: /^active$/i, isSoldOut: { $ne: true }, availableSeats: { $gt: 0 },
                    $expr: { $eq: ["$orgId", "$$organizer"] } } },
                { $unwind: "$ticketCategories" },
                { $match: { "ticketCategories.isEnabled": true, "ticketCategories.isActive": true,
                    "ticketCategories.availableQuantity": { $gt: 0 }, "ticketCategories.personsPerTicket": { $gt: 0 },
                    "ticketCategories.price": { $gte: 0 }, "ticketCategories.bookingStart": { $type: "date" },
                    "ticketCategories.bookingEnd": { $gte: now } } },
                { $match: { $expr: { $and: [
                    { $lt: ["$ticketCategories.bookingStart", "$ticketCategories.bookingEnd"] },
                    { $or: [{ $ne: ["$ticketCategories.isSeasonPass", true] }, { $and: [
                        { $ne: ["$ticketCategories.seasonPass.enabled", false] },
                        { $eq: [{ $type: "$ticketCategories.seasonPass.validFrom" }, "date"] },
                        { $lt: ["$ticketCategories.seasonPass.validFrom", "$ticketCategories.seasonPass.validUntil"] },
                        { $gte: ["$ticketCategories.seasonPass.validUntil", now] },
                        { $lte: ["$ticketCategories.seasonPass.validUntil", "$$eventEnd"] },
                    ] }] },
                ] } } },
                { $group: { _id: null, price: { $min: "$ticketCategories.price" },
                    bookable: { $max: { $cond: [{ $lte: ["$ticketCategories.bookingStart", now] }, 1, 0] } } } },
            ], as: "stock" } },
        { $set: { startingPrice: { $min: "$stock.price" }, bookable: { $and: [
            { $lte: ["$booking_start", now] }, { $gte: ["$booking_end", now] }, { $gt: [{ $max: "$stock.bookable" }, 0] },
        ] } } },
    ];
}

exports.listPublicEvents = async ({ page, pageSize, section, q, city, category, date: day, minPrice, maxPrice, availability, featured, sort }) => {
    try {
        const now = new Date();
        if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
            return { success: false, status: 400, message: "Maximum price must be at least the minimum price." };
        }
        const match = { status: EVENT_STATUS.PUBLISHED, end_date: { $gte: now },
            ...(featured && { $or: [{ isBanner: true }, { isTrending: true }] }),
            ...(availability === "upcoming" && { start_date: { $gt: now } }) };
        if (day) {
            const start = new Date(day + "T00:00:00+05:30");
            if (!Number.isFinite(+start) || new Date(+start + 19800000).toISOString().slice(0, 10) !== day)
                return { success: false, status: 400, message: "Choose a valid event date." };
            match.start_date = { ...match.start_date, $lt: new Date(+start + 86400000) };
            match.end_date.$gte = new Date(Math.max(+start, +now));
        }
        const facets = [];
        if (section === "sports") facets.push({ $match: { $or: [{ isSport: true }, { category: /^sports?$/i }] } });
        if (section === "movies") facets.push({ $match: { category: /^(?:movies?|cinema|film)$/i } });
        if (section === "experiences") facets.push({ $match: { category: /^(?:experiences?|workshops?|activities|exhibitions?)$/i } });
        const selected = { ...searchFilter(q, ["name", "venue_name", "category", "org.name"]),
            ...(city && { city }), ...(category && { category }) };
        const order = sort === "recent" ? { createdAt: -1 } : { start_date: 1 };
        const priced = minPrice !== undefined || maxPrice !== undefined;
        const base = [...catalogue(match), ...facets];
        const [optionRows, pageRows] = await Promise.all([
            Event.aggregate([...base, { $group: { _id: null, cities: { $addToSet: "$city" }, categories: { $addToSet: "$category" } } }])
                .option({ maxTimeMS: queryTimeout }),
            Event.aggregate([...base, { $match: selected }, ...ticketPrices(now),
                { $match: { ...(availability === "available" && { bookable: true }),
                    ...(priced && { startingPrice: { $type: "number", ...(minPrice !== undefined && { $gte: minPrice }),
                        ...(maxPrice !== undefined && { $lte: maxPrice }) } }) } },
                ...(sort.startsWith("price") ? [{ $set: { unpriced: { $eq: [{ $ifNull: ["$startingPrice", null] }, null] } } }] : []),
                { $facet: { count: [{ $count: "total" }],
                    items: [{ $sort: { ...(sort.startsWith("price") ? { unpriced: 1, startingPrice: sort === "price-asc" ? 1 : -1 } : order), _id: 1 } },
                        { $skip: (page - 1) * pageSize }, { $limit: pageSize }] } },
            ]).option({ maxTimeMS: queryTimeout, allowDiskUse: true }),
        ]);
        const [data] = pageRows;
        const options = optionRows[0] ?? {};
        return { success: true, status: 200, message: "Events fetched.",
            data: { items: data.items.map(eventInfo), page, pageSize, total: data.count[0]?.total ?? 0,
                options: { cities: (options.cities ?? []).filter(Boolean).sort(), categories: (options.categories ?? []).filter(Boolean).sort() } } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.getPublicEvent = async (id) => {
    try {
        const now = new Date();
        const [event] = await Event.aggregate([...catalogue({ _id: new Event.base.Types.ObjectId(id),
            status: EVENT_STATUS.PUBLISHED, end_date: { $gte: now } }), ...ticketPrices(now)]).option({ maxTimeMS: queryTimeout });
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

