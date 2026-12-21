const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const { storageFailure } = require("../utils/management");
const w = require("../utils/workspace");
const c = require("../utils/commerce");

const projection = { customer: 1, bookings: 1, tickets: 1, lastBookingAt: 1 };
const customerInfo = (row) => ({ ...w.party(row.customer), bookings: row.bookings, tickets: row.tickets, lastBookingAt: row.lastBookingAt ?? null });

function customerStages(query, organizationId, id) {
    const bookingMatch = id ? { buyer: w.objectId(id) } : {};
    const ticketMatch = id ? { authId: w.objectId(id) } : {};
    // Search by an authorized parent display reference, never by hidden contact fields.
    return [
        ...c.bookingStages(query, organizationId, bookingMatch),
        { $project: { customer: 1, bookings: { $literal: 1 }, tickets: { $literal: 0 }, lastBookingAt: "$createdAt" } },
        { $unionWith: { coll: Ticket.collection.name, pipeline: [
            ...c.ticketStages(query, organizationId, ticketMatch),
            { $project: { customer: 1, bookings: { $literal: 0 }, tickets: { $literal: 1 } } },
        ] } },
        { $group: { _id: "$customer._id", customer: { $first: "$customer" }, bookings: { $sum: "$bookings" },
            tickets: { $sum: "$tickets" }, lastBookingAt: { $max: "$lastBookingAt" } } },
        { $set: { createdAt: "$lastBookingAt" } },
    ];
}

exports.listCustomers = async ({ query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        return await w.result(Booking, customerStages(query, scope.organizationId), projection, query, customerInfo);
    } catch {
        return storageFailure("listCustomers");
    }
};

exports.getCustomer = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        return await w.detail(Booking, customerStages({}, scope.organizationId, params.id), projection, customerInfo);
    } catch {
        return storageFailure("getCustomer");
    }
};

exports.listCustomerBookings = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        const customer = await w.detail(Booking, customerStages({}, scope.organizationId, params.id), projection, customerInfo);
        if (!customer.success) return customer;
        return await w.result(Booking, [
            ...c.bookingStages(query, scope.organizationId, { buyer: w.objectId(params.id) }), ...c.snapshotStages,
        ], c.bookingProjection, query, c.bookingInfo);
    } catch {
        return storageFailure("listCustomerBookings");
    }
};

exports.listCustomerTickets = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        const customer = await w.detail(Booking, customerStages({}, scope.organizationId, params.id), projection, customerInfo);
        if (!customer.success) return customer;
        return await w.result(Ticket, c.ticketStages(query, scope.organizationId, { authId: w.objectId(params.id) }),
            c.ticketProjection, query, c.ticketInfo);
    } catch {
        return storageFailure("listCustomerTickets");
    }
};
