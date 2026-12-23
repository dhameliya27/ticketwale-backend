const { queryTimeout, searchFilter } = require("../utils/management");
const errorMessage = require("../../../common/errorMessage");
const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const workspace = require("../utils/workspace");
const commerce = require("../utils/commerce");
const projection = { customer: 1, bookings: 1, tickets: 1, lastBookingAt: 1 };
const customerInfo = (row) => ({ ...workspace.party(row.customer), bookings: row.bookings, tickets: row.tickets, lastBookingAt: row.lastBookingAt ?? null });

function customerStages(query, organizationId, id) {
    const bookingMatch = id ? { buyer: workspace.objectId(id) } : {};
    const ticketMatch = id ? { authId: workspace.objectId(id) } : {};
    const unsearched = { ...query, q: undefined };
    // Search linked names and parent references within the authorized relationships. Contact values stay masked.
    const matched = { $match: searchFilter(query.q, ["customer.name", "booking_code", "ticket_number", "bookingRow.booking_code", "eventRow.name"]) };
    return [
        ...commerce.bookingStages(unsearched, organizationId, bookingMatch), matched,
        { $project: { customer: 1, bookings: { $literal: 1 }, tickets: { $literal: 0 }, lastBookingAt: "$createdAt" } },
        { $unionWith: { coll: Ticket.collection.name, pipeline: [
                    ...commerce.ticketStages(unsearched, organizationId, ticketMatch), matched,
                    { $project: { customer: 1, bookings: { $literal: 0 }, tickets: { $literal: 1 } } },
                ] } },
        { $group: { _id: "$customer._id", customer: { $first: "$customer" }, bookings: { $sum: "$bookings" },
                tickets: { $sum: "$tickets" }, lastBookingAt: { $max: "$lastBookingAt" } } },
        { $set: { createdAt: "$lastBookingAt" } },
    ];
}

exports.listCustomers = async ({ query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Booking.aggregate([
            ...customerStages(query, scope.organizationId),
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: projection },
                    ],
                    count: [{ $count: "total" }],
                },
            },
        ]).option({ maxTimeMS: queryTimeout });
        return {
            success: true,
            status: 200,
            message: "Records fetched.",
            data: {
                items: pageResult.items.map(customerInfo),
                page: query.page,
                pageSize: query.pageSize,
                total: pageResult.count[0]?.total ?? 0,
                coverage: workspace.coverage,
            },
        };
    } catch {
        console.error("V1 management storage error", "listCustomers");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getCustomer = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const [record] = await Booking.aggregate([
            ...customerStages({}, scope.organizationId, params.id),
            { $project: projection },
            { $limit: 1 },
        ]).option({ maxTimeMS: queryTimeout });
        if (!record) {
            return { success: false, status: 404, message: "Record not found." };
        }
        return { success: true, status: 200, message: "Record fetched.", data: customerInfo(record) };
    } catch {
        console.error("V1 management storage error", "getCustomer");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listCustomerBookings = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const [customer] = await Booking.aggregate([
            ...customerStages({}, scope.organizationId, params.id),
            { $project: projection },
            { $limit: 1 },
        ]).option({ maxTimeMS: queryTimeout });
        if (!customer) {
            return { success: false, status: 404, message: "Record not found." };
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Booking.aggregate([
            ...commerce.bookingStages(query, scope.organizationId, { buyer: workspace.objectId(params.id) }), ...commerce.snapshotStages,
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: commerce.bookingProjection },
                    ],
                    count: [{ $count: "total" }],
                },
            },
        ]).option({ maxTimeMS: queryTimeout });
        return {
            success: true,
            status: 200,
            message: "Records fetched.",
            data: {
                items: pageResult.items.map(row => commerce.bookingInfo(row, actor)),
                page: query.page,
                pageSize: query.pageSize,
                total: pageResult.count[0]?.total ?? 0,
                coverage: workspace.coverage,
            },
        };
    } catch {
        console.error("V1 management storage error", "listCustomerBookings");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listCustomerTickets = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const [customer] = await Booking.aggregate([
            ...customerStages({}, scope.organizationId, params.id),
            { $project: projection },
            { $limit: 1 },
        ]).option({ maxTimeMS: queryTimeout });
        if (!customer) {
            return { success: false, status: 404, message: "Record not found." };
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Ticket.aggregate([
            ...commerce.ticketStages(query, scope.organizationId, { authId: workspace.objectId(params.id) }),
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: commerce.ticketProjection },
                    ],
                    count: [{ $count: "total" }],
                },
            },
        ]).option({ maxTimeMS: queryTimeout });
        return {
            success: true,
            status: 200,
            message: "Records fetched.",
            data: {
                items: pageResult.items.map(commerce.ticketInfo),
                page: query.page,
                pageSize: query.pageSize,
                total: pageResult.count[0]?.total ?? 0,
                coverage: workspace.coverage,
            },
        };
    } catch {
        console.error("V1 management storage error", "listCustomerTickets");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
