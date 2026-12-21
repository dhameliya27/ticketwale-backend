const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const { storageFailure } = require("../utils/management");
const w = require("../utils/workspace");
const c = require("../utils/commerce");

const orderSummary = [
    { $group: { _id: null,
        paid: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
        initialising: { $sum: { $cond: [{ $eq: ["$paymentStatus", "initialisation"] }, 1, 0] } },
        processing: { $sum: { $cond: [{ $eq: ["$paymentStatus", "processing"] }, 1, 0] } },
    } },
    { $project: { _id: 0 } },
];

exports.listBookings = async ({ query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        return await w.result(Booking, [
            ...c.bookingStages(query, scope.organizationId), ...c.snapshotStages,
        ], c.bookingProjection, query, c.bookingInfo, orderSummary);
    } catch {
        return storageFailure("listBookings");
    }
};

exports.getBooking = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        return await w.detail(Booking, [
            ...c.bookingStages({}, scope.organizationId, { _id: w.objectId(params.id) }), ...c.snapshotStages,
        ], c.bookingProjection, c.bookingInfo);
    } catch {
        return storageFailure("getBooking");
    }
};

exports.listBookingTickets = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        const bookId = w.objectId(params.id);
        const booking = await w.detail(Booking, c.bookingStages({}, scope.organizationId, { _id: bookId }),
            { organizer: 1 }, (row) => row);
        if (!booking.success) return booking;
        return await w.result(Ticket, c.ticketStages(query, String(booking.data.organizer), { bookId }),
            c.ticketProjection, query, c.ticketInfo);
    } catch {
        return storageFailure("listBookingTickets");
    }
};
