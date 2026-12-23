const { queryTimeout } = require("../utils/management");
const errorMessage = require("../../../common/errorMessage");
const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const workspace = require("../utils/workspace");
const commerce = require("../utils/commerce");
const orderSummary = [
    { $group: { _id: null,
            paid: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
            initialising: { $sum: { $cond: [{ $eq: ["$paymentStatus", "initialisation"] }, 1, 0] } },
            processing: { $sum: { $cond: [{ $eq: ["$paymentStatus", "processing"] }, 1, 0] } },
            expired: { $sum: { $cond: [{ $eq: ["$paymentStatus", "expired"] }, 1, 0] } },
            review: { $sum: { $cond: [{ $eq: ["$paymentStatus", "reconciliation_required"] }, 1, 0] } },
        } },
    { $project: { _id: 0 } },
];

exports.listBookings = async ({ query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Booking.aggregate([
            ...commerce.bookingStages(query, scope.organizationId), ...commerce.snapshotStages,
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: commerce.bookingProjection },
                    ],
                    count: [{ $count: "total" }],
                    summary: orderSummary,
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
                summary: pageResult.summary[0] ?? {},
            },
        };
    } catch {
        console.error("V1 management storage error", "listBookings");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getBooking = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const [record] = await Booking.aggregate([
            ...commerce.bookingStages({}, scope.organizationId, { _id: workspace.objectId(params.id) }), ...commerce.snapshotStages,
            { $project: commerce.bookingProjection },
            { $limit: 1 },
        ]).option({ maxTimeMS: queryTimeout });
        if (!record) {
            return { success: false, status: 404, message: "Record not found." };
        }
        return { success: true, status: 200, message: "Record fetched.", data: commerce.bookingInfo(record, actor) };
    } catch {
        console.error("V1 management storage error", "getBooking");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listBookingTickets = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const bookId = workspace.objectId(params.id);
        const [booking] = await Booking.aggregate([
            ...commerce.bookingStages({}, scope.organizationId, { _id: bookId }),
            { $project: { organizer: 1 } },
            { $limit: 1 },
        ]).option({ maxTimeMS: queryTimeout });
        if (!booking) {
            return { success: false, status: 404, message: "Record not found." };
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Ticket.aggregate([
            ...commerce.ticketStages(query, String(booking.organizer), { bookId }),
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
        console.error("V1 management storage error", "listBookingTickets");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
