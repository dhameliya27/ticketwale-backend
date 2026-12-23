const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const Payment = require("../../../model/payment.model");
const { Types } = require("mongoose");
const { lookup } = require("../utils/workspace");
const { queryTimeout } = require("../utils/management");
const { DATABASE } = require("../../../common/errorMessage");

const unavailable = { success: false, status: DATABASE[0], message: DATABASE[1] };
const missing = { success: false, status: 404, message: "Record not found." };
const eventLookup = lookup(Event, "event", "eventInfo", { name: 1, start_date: 1, end_date: 1, main_image: 1, venue_name: 1 }, true);
const zoneLookup = lookup(Zone, "zone", "zoneInfo", { zoneName: 1, "ticketCategories._id": 1, "ticketCategories.name": 1 }, true);
const eventView = (row) => row ? { id: String(row._id), name: row.name, date: row.start_date, endsAt: row.end_date,
    image: row.main_image, venue: row.venue_name } : null;
const zoneCategory = (zone, id) => zone?.ticketCategories?.find(item => String(item._id) === String(id))?.name ?? null;
const bookingDto = row => ({
    id: String(row._id), reference: row.booking_code ?? null, event: eventView(row.eventInfo), createdAt: row.createdAt,
    eventDate: row.eventDate ?? row.eventInfo?.start_date, zone: row.zoneInfo?.zoneName ?? null,
    subtotal: row.subtotal, discount: row.discount, amount: row.totalAmount,
    bookingStatus: row.bookingStatus, paymentStatus: row.paymentStatus, expiresAt: row.expiresAt,
    lines: (row.zoneCategory ?? []).map(item => ({ name: zoneCategory(row.zoneInfo, item.id),
        quantity: item.quantity, price: item.price, season: item.isSeasonPass === true })),
});
const ticketsJoin = [
    { $set: { event: "$eventId", zone: "$zoneId" } },
    ...eventLookup, ...zoneLookup,
];
const ticketDto = row => ({
    id: String(row._id), reference: row.ticket_number, event: eventView(row.eventInfo), zone: row.zoneInfo?.zoneName,
    category: zoneCategory(row.zoneInfo, row.zoneCateId), remainingPersons: row.person, season: row.isSeason === true,
    scanStatus: row.scanStatus, validUntil: row.scan_end_date,
});
const pageStages = ({ page, pageSize }) => [{ $sort: { createdAt: -1, _id: -1 } },
    { $skip: (page - 1) * pageSize }, { $limit: pageSize }];

exports.listMyBookings = async (query, account) => {
    try {
        const filter = { buyer: new Types.ObjectId(account.id) };
        if (query.status === "pending") filter.paymentStatus = { $in: ["initialisation", "processing", "pending", "created"] };
        if (query.status === "failed") filter.paymentStatus = { $in: ["failed", "cancelled", "expired", "refunded"] };
        const now = new Date();
        const stages = [{ $match: filter }, ...eventLookup, ...zoneLookup];
        if (query.status === "upcoming") stages.push({ $match: { "eventInfo.end_date": { $gte: now } } });
        if (query.status === "past") stages.push({ $match: { "eventInfo.end_date": { $lt: now } } });
        const [result] = await Booking.aggregate([...stages, {
            $facet: { items: pageStages(query), total: [{ $count: "count" }] },
        }]).option({ maxTimeMS: queryTimeout });
        return { success: true, status: 200, data: { items: result.items.map(bookingDto), total: result.total[0]?.count ?? 0,
            page: query.page, pageSize: query.pageSize } };
    } catch {
        return unavailable;
    }
};

exports.getMyBooking = async (id, account) => {
    try {
        const buyer = new Types.ObjectId(account.id);
        const [row] = await Booking.aggregate([{ $match: { _id: new Types.ObjectId(id), buyer } },
            ...eventLookup, ...zoneLookup]).option({ maxTimeMS: queryTimeout });
        if (!row) return missing;
        const [tickets, payment] = await Promise.all([
            Ticket.find({ bookId: row._id, authId: buyer }).select("ticket_number scanStatus").limit(100).maxTimeMS(queryTimeout).lean(),
            Payment.findOne({ booking: row._id, buyer, status: "paid", paymentId: { $type: "string" } })
                .select("paymentId totalAmount paidAt").maxTimeMS(queryTimeout).lean(),
        ]);
        return { success: true, status: 200, data: { ...bookingDto(row),
            verifiedPayment: payment ? { reference: payment.paymentId, amount: payment.totalAmount, date: payment.paidAt } : null,
            tickets: tickets.map(ticket => ({ id: String(ticket._id), reference: ticket.ticket_number, scanStatus: ticket.scanStatus })),
        } };
    } catch {
        return unavailable;
    }
};

exports.listMyTickets = async (query, account) => {
    try {
        const filter = { authId: new Types.ObjectId(account.id) };
        if (query.status === "used") filter.scanStatus = "SCANNED";
        const stages = [{ $match: filter }, ...ticketsJoin];
        const now = new Date();
        if (query.status === "upcoming") stages.push({ $match: { "eventInfo.end_date": { $gte: now }, scanStatus: { $ne: "CANCELLED" } } });
        if (query.status === "past") stages.push({ $match: { "eventInfo.end_date": { $lt: now } } });
        const [result] = await Ticket.aggregate([...stages, { $facet: { items: pageStages(query), total: [{ $count: "count" }] } }])
            .option({ maxTimeMS: queryTimeout });
        return { success: true, status: 200, data: { items: result.items.map(ticketDto), total: result.total[0]?.count ?? 0,
            page: query.page, pageSize: query.pageSize } };
    } catch {
        return unavailable;
    }
};

exports.getMyTicket = async (id, account) => {
    try {
        const [row] = await Ticket.aggregate([{ $match: { _id: new Types.ObjectId(id), authId: new Types.ObjectId(account.id) } },
            ...ticketsJoin]).option({ maxTimeMS: queryTimeout });
        if (!row) return missing;
        const booking = row.bookId ? await Booking.findOne({ _id: row.bookId, buyer: account.id }).select("_id").maxTimeMS(queryTimeout).lean() : null;
        return { success: true, status: 200, data: { ...ticketDto(row), bookingId: booking ? String(booking._id) : null,
            qrAvailable: typeof row.qrPayload === "string" && !!row.qrPayload && row.scanStatus !== "CANCELLED" } };
    } catch {
        return unavailable;
    }
};

exports.getMyTicketPayload = async (id, account) => {
    try {
        const ticket = await Ticket.findOne({ _id: id, authId: account.id, scanStatus: { $ne: "CANCELLED" } })
            .select("qrPayload").maxTimeMS(queryTimeout).lean();
        if (typeof ticket?.qrPayload !== "string" || !ticket.qrPayload) return missing;
        return { success: true, status: 200, data: { payload: ticket.qrPayload } };
    } catch {
        return unavailable;
    }
};
