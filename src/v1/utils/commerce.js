const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const User = require("../../../model/user.model");
const Auth = require("../../../model/auth.model");
const { searchFilter } = require("./management");
const w = require("./workspace");
const contact = { name: 1, email: 1, phone: 1 };
exports.bookingStages = (query, organizationId, pinned = {}) => [
    { $match: {
            ...w.whereOrg(organizationId, "organizer"),
            ...(query.eventId ? { event: w.objectId(query.eventId) } : {}),
            ...(query.zoneId ? { zone: w.objectId(query.zoneId) } : {}),
            ...w.interval(query, "createdAt"),
            ...(query.bookingStatus ? { bookingStatus: query.bookingStatus } : {}),
            ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
            ...pinned,
        } },
    ...w.requiredRelations("event", "zone", "organizer"),
    ...w.lookup(User, "buyer", "customer", contact),
    { $match: searchFilter(query.q, ["booking_code", "eventRow.name", "orgRow.name", "zoneRow.zoneName"]) },
];
exports.ticketStages = (query, organizationId, pinned = {}, scan = false) => [
    { $match: {
            ...w.whereOrg(organizationId, "organizer"),
            ...(query.eventId ? { eventId: w.objectId(query.eventId) } : {}),
            ...(query.zoneId ? { zoneId: w.objectId(query.zoneId) } : {}),
            ...(query.scanStatus ? { scanStatus: query.scanStatus } : {}),
            ...w.interval(query, scan ? "scannedAt" : "createdAt"),
            ...pinned,
        } },
    ...w.requiredRelations("eventId", "zoneId", "organizer"),
    ...w.lookup(User, "authId", "customer", contact),
    ...w.lookup(Booking, "bookId", "bookingRow", { booking_code: 1, organizer: 1, event: 1, zone: 1 }, true),
    ...w.lookup(Ticket, "pareteTicketId", "parentRow", { organizer: 1, eventId: 1, zoneId: 1, bookId: 1 }, true),
    { $match: { $expr: { $and: [
                    { $or: [
                            { $and: [{ $eq: [{ $ifNull: ["$bookId", null] }, null] }, { $eq: ["$isFree", true] }] },
                            { $and: [
                                    { $eq: ["$bookingRow.organizer", "$organizer"] },
                                    { $eq: ["$bookingRow.event", "$eventId"] },
                                    { $eq: ["$bookingRow.zone", "$zoneId"] },
                                ] },
                        ] },
                    { $or: [
                            { $eq: [{ $ifNull: ["$pareteTicketId", null] }, null] },
                            { $and: [
                                    { $ne: ["$pareteTicketId", "$_id"] },
                                    { $eq: ["$parentRow.organizer", "$organizer"] },
                                    { $eq: ["$parentRow.eventId", "$eventId"] },
                                    { $eq: ["$parentRow.zoneId", "$zoneId"] },
                                    { $eq: [{ $ifNull: ["$parentRow.bookId", null] }, { $ifNull: ["$bookId", null] }] },
                                ] },
                        ] },
                ] } } },
    { $match: searchFilter(query.q, ["ticket_number", "bookingRow.booking_code", "eventRow.name", "orgRow.name", "zoneRow.zoneName"]) },
    ...(scan ? w.lookup(Auth, "scanned_by", "operator", { name: 1, org_id: 1, organization_id: 1 }, true) : []),
];
exports.snapshotStages = [
    { $set: { orderLines: { $map: {
                    input: { $cond: [{ $isArray: "$zoneCategory" }, "$zoneCategory", []] },
                    as: "item",
                    in: { categoryId: { $convert: { input: "$$item.id", to: "objectId", onError: null, onNull: null } },
                        personsPerTicket: "$$item.personsPerTicket", price: "$$item.price",
                        quantity: { $cond: [
                                { $and: [{ $isNumber: "$$item.quantity" }, { $gt: ["$$item.quantity", 0] }, { $lte: ["$$item.quantity", Number.MAX_SAFE_INTEGER] }] },
                                "$$item.quantity", null,
                            ] } },
                } } } },
    { $set: { orderQuantity: { $cond: [
                    { $and: [
                            { $gt: [{ $size: "$orderLines" }, 0] },
                            { $eq: [{ $size: "$orderLines" }, { $size: { $setUnion: ["$orderLines.categoryId", []] } }] },
                            { $setIsSubset: ["$orderLines.categoryId", { $ifNull: ["$zoneRow.ticketCategories._id", []] }] },
                            { $not: [{ $in: [null, "$orderLines.quantity"] }] },
                        ] },
                    { $sum: "$orderLines.quantity" }, null,
                ] } } },
];
const common = { createdAt: 1, customer: 1, "orgRow.name": 1, "eventRow.name": 1, "zoneRow.zoneName": 1 };
exports.bookingProjection = { ...common, booking_code: 1, buyer: 1, event: 1, zone: 1, organizer: 1, bookingStatus: 1,
    paymentStatus: 1, eventDate: 1, orderLines: 1, orderQuantity: 1, "zoneRow.ticketCategories": 1,
    totalAmount: 1, subtotal: 1, tax: 1, convenienceFee: 1, discount: 1, paymentMethod: 1, "checkout.currency": 1 };
exports.ticketProjection = { ...common, ticket_number: 1, eventId: 1, zoneId: 1, zoneCateId: 1, organizer: 1, bookId: 1,
    "bookingRow.booking_code": 1, "zoneRow.ticketCategories": 1, "orgRow.authId": 1,
    status: 1, isFree: 1, scanStatus: 1, scannedAt: 1, pareteTicketId: 1, operator: 1 };
function category(row, categoryId) {
    if (!categoryId)
        return null;
    return row.zoneRow.ticketCategories?.find((item) => String(item._id) === String(categoryId))?.name ?? null;
}
exports.bookingInfo = (row, actor) => {
    const finance = !actor?.delegated || actor.delegated.permissions.includes("finance.view");
    return ({
    id: String(row._id), reference: row.booking_code ?? null, customer: w.party(row.customer),
    eventId: String(row.event), zoneId: String(row.zone), organizationId: String(row.organizer),
    event: row.eventRow.name, zone: row.zoneRow.zoneName, organization: row.orgRow.name,
    createdAt: row.createdAt ?? null, eventDate: row.eventDate ?? null, quantity: w.number(row.orderQuantity),
    bookingStatus: row.bookingStatus ?? null, paymentStatus: row.paymentStatus ?? null,
    amount: finance ? w.number(row.totalAmount) : null,
    currency: finance ? row.checkout?.currency ?? (row.paymentMethod === "razorpay" ? "INR" : null) : null,
    ...(finance && { subtotal: w.number(row.subtotal), tax: w.number(row.tax), fees: w.number(row.convenienceFee), discount: w.number(row.discount) }),
    lines: row.orderLines.map((line) => ({
        categoryId: w.reference(line.categoryId), category: category(row, line.categoryId), quantity: w.number(line.quantity),
        personsPerTicket: w.number(line.personsPerTicket), price: finance ? w.number(line.price) : null,
    })),
    });
};
exports.ticketInfo = (row) => {
    const relatedOperator = row.operator && String(row.operator.organization_id) === String(row.organizer) &&
        (String(row.operator._id) === String(row.orgRow.authId) || String(row.operator.org_id) === String(row.orgRow.authId));
    return {
        id: String(row._id), reference: row.ticket_number ?? null, customer: w.party(row.customer),
        eventId: String(row.eventId), organizationId: String(row.organizer), zoneId: String(row.zoneId),
        event: row.eventRow.name, organization: row.orgRow.name, zone: row.zoneRow.zoneName, category: category(row, row.zoneCateId),
        bookingId: w.reference(row.bookId), bookingReference: row.bookingRow?.booking_code ?? null,
        parentTicketId: w.reference(row.pareteTicketId), free: row.isFree === true, status: row.status ?? null,
        scanStatus: row.scanStatus ?? null, scannedAt: row.scannedAt ?? null, createdAt: row.createdAt ?? null,
        operator: relatedOperator ? row.operator.name : null,
    };
};
