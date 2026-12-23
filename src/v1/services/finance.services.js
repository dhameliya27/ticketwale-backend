const Booking = require("../../../model/booking.model");
const Payment = require("../../../model/payment.model");
const { DATABASE } = require("../../../common/errorMessage");
const { queryTimeout, searchFilter } = require("../utils/management");
const w = require("../utils/workspace");
const commerce = require("../utils/commerce");
const unavailable = { success: false, status: DATABASE[0], message: DATABASE[1] };

function transactions(query, organizationId, pinned = {}) {
    return [
        { $match: { ...w.whereOrg(organizationId, "organizer"), ...w.interval(query, "createdAt"),
            ...(query.eventId && { event: w.objectId(query.eventId) }),
            ...(query.bookingId && { booking: w.objectId(query.bookingId) }),
            ...(query.paymentStatus && { status: query.paymentStatus }), ...pinned } },
        ...w.lookup(Booking, "booking", "bookingRow", { organizer: 1, event: 1, zone: 1, buyer: 1, booking_code: 1, orderId: 1, paymentId: 1 }),
        { $match: { $expr: { $and: [
            { $eq: ["$organizer", "$bookingRow.organizer"] }, { $eq: ["$event", "$bookingRow.event"] },
            { $eq: ["$buyer", "$bookingRow.buyer"] },
        ] } } }, { $set: { zone: "$bookingRow.zone" } },
        ...(query.zoneId ? [{ $match: { zone: w.objectId(query.zoneId) } }] : []),
        ...w.requiredRelations("event", "zone", "organizer"),
        { $match: searchFilter(query.q, ["paymentNumber", "paymentId", "bookingRow.booking_code", "eventRow.name", "orgRow.name"]) },
        { $set: { verifiedCapture: { $and: [
            { $in: ["$status", ["paid", "refunded"]] }, { $eq: [{ $type: "$paidAt" }, "date"] },
            { $eq: ["$gateway", "razorpay"] }, { $eq: [{ $type: "$paymentId" }, "string"] },
            { $ne: ["$paymentId", ""] }, { $eq: ["$paymentId", "$bookingRow.paymentId"] },
            { $eq: [{ $type: "$orderId" }, "string"] }, { $ne: ["$orderId", ""] },
            { $eq: ["$orderId", "$bookingRow.orderId"] }, { $eq: ["$currency", "INR"] },
            { $isNumber: "$totalAmount" }, { $gte: ["$totalAmount", 0] },
        ] } } },
    ];
}
const fields = { paymentNumber: 1, paymentId: 1, orderId: 1, booking: 1, "bookingRow.booking_code": 1,
    "eventRow.name": 1, "orgRow.name": 1, "zoneRow.zoneName": 1, event: 1, organizer: 1, createdAt: 1,
    paidAt: 1, amount: 1, totalAmount: 1, currency: 1, status: 1, method: 1, verifiedCapture: 1,
    tax: 1, convenienceFee: 1, discount: 1, refundAmount: 1, refundedAt: 1 };
const detail = row => ({ id: String(row._id), reference: row.paymentNumber, bookingId: String(row.booking),
    bookingReference: row.bookingRow.booking_code, event: row.eventRow.name, organization: row.orgRow.name, zone: row.zoneRow.zoneName,
    eventId: String(row.event), organizationId: String(row.organizer), paymentId: row.paymentId, orderId: row.orderId,
    amount: w.number(row.totalAmount), verifiedAmount: row.verifiedCapture ? w.number(row.totalAmount) : null,
    currency: row.currency ?? null, paymentStatus: row.status, method: row.method ?? null, createdAt: row.createdAt, paidAt: row.paidAt,
    refundAmount: row.refundedAt ? w.number(row.refundAmount) : null, refundedAt: row.refundedAt,
    tax: w.number(row.tax), fees: w.number(row.convenienceFee), discount: w.number(row.discount),
});
const run = (model, pipeline) => model.aggregate(pipeline).option({ maxTimeMS: queryTimeout });

exports.listPayments = async ({ query }, actor) => {
    try {
        const access = w.scope(actor, query.organizationId);
        if (access.success === false) return access;
        const direction = query.sort === "oldest" ? 1 : -1;
        const predicate = query.refunds ? { refundedAt: { $type: "date", ...w.interval(query, "refundedAt").refundedAt },
            refundAmount: { $gt: 0 }, currency: "INR" } : {};
        const [result] = await run(Payment, [...transactions(query.refunds ? { ...query, from: undefined, to: undefined } : query,
            access.organizationId, predicate), {
            $facet: { rows: [{ $sort: { createdAt: direction, _id: direction } },
                { $skip: (query.page - 1) * query.pageSize }, { $limit: query.pageSize }, { $project: fields }],
            total: [{ $count: "count" }] },
        }]);
        return { success: true, status: 200, data: { items: result.rows.map(detail), total: result.total[0]?.count ?? 0,
            page: query.page, pageSize: query.pageSize } };
    } catch { return unavailable; }
};

exports.listRefunds = async (input, actor) => {
    try {
        return await exports.listPayments({ ...input, query: { ...input.query, refunds: true } }, actor);
    } catch { return unavailable; }
};

async function financialGroups({ query }, actor, dimension, name) {
    const access = w.scope(actor, query.organizationId);
    if (access.success === false) return access;
    const direction = query.sort === "oldest" ? 1 : -1;
    const [result] = await run(Payment, [
        ...transactions(query, access.organizationId),
        { $group: { _id: "$" + dimension, name: { $first: "$" + name },
            latest: { $max: "$createdAt" }, payments: { $sum: 1 },
            verifiedPayments: { $sum: { $cond: ["$verifiedCapture", 1, 0] } },
            verifiedAmount: { $sum: { $cond: ["$verifiedCapture", "$totalAmount", 0] } },
            refundAmount: { $sum: { $cond: [{ $and: [
                { $eq: ["$currency", "INR"] }, { $eq: [{ $type: "$refundedAt" }, "date"] },
            ] }, "$refundAmount", 0] } },
        } },
        { $facet: { total: [{ $count: "count" }],
            items: [{ $sort: { latest: direction, _id: 1 } }, { $skip: (query.page - 1) * query.pageSize }, { $limit: query.pageSize }] } },
    ]);
    return { success: true, status: 200, data: { items: result.items.map(({ _id, ...row }) => ({ id: String(_id), ...row })),
        total: result.total[0]?.count ?? 0, page: query.page, pageSize: query.pageSize } };
}

exports.listEventFinances = async (input, actor) => {
    try { return await financialGroups(input, actor, "event", "eventRow.name"); }
    catch { return unavailable; }
};

exports.listOrganizationFinances = async (input, actor) => {
    try { return await financialGroups(input, actor, "organizer", "orgRow.name"); }
    catch { return unavailable; }
};

exports.getPayment = async ({ query, params }, actor) => {
    try {
        const access = w.scope(actor, query.organizationId);
        if (access.success === false) return access;
        const [row] = await run(Payment, [...transactions(query, access.organizationId, { _id: w.objectId(params.id) }),
            { $project: fields }, { $limit: 1 }]);
        return row ? { success: true, status: 200, data: detail(row) } : { success: false, status: 404, message: "Payment not found." };
    } catch { return unavailable; }
};

exports.getOverview = async ({ query }, actor) => {
    try {
        const access = w.scope(actor, query.organizationId);
        if (access.success === false) return access;
        const captured = { $sum: { $cond: ["$verifiedCapture", "$totalAmount", 0] } };
        const count = { $sum: { $cond: ["$verifiedCapture", 1, 0] } };
        const [bookings, [payment]] = await Promise.all([
            run(Booking, [...commerce.bookingStages(query, access.organizationId),
                { $group: { _id: null, bookings: { $sum: 1 }, grossBookingValue: { $sum: "$totalAmount" },
                    priced: { $sum: { $cond: [{ $isNumber: "$totalAmount" }, 1, 0] } } } }]),
            run(Payment, [...transactions(query, access.organizationId), { $facet: {
                summary: [{ $group: { _id: null, payments: { $sum: 1 }, verifiedRevenue: captured, verifiedPayments: count,
                    recordedRefunds: { $sum: { $cond: [{ $and: [{ $eq: ["$currency", "INR"] }, { $eq: [{ $type: "$refundedAt" }, "date"] }] }, "$refundAmount", 0] } } } }],
                statuses: [{ $group: { _id: "$status", records: { $sum: 1 } } }, { $sort: { _id: 1 } }],
                methods: [{ $group: { _id: "$method", records: { $sum: 1 }, verifiedRevenue: captured } }, { $sort: { records: -1, _id: 1 } }],
                events: [{ $group: { _id: "$event", label: { $first: "$eventRow.name" }, verifiedRevenue: captured } },
                    { $sort: { verifiedRevenue: -1, _id: 1 } }, { $limit: 20 }],
                organizations: [{ $group: { _id: "$organizer", label: { $first: "$orgRow.name" }, verifiedRevenue: captured } },
                    { $sort: { verifiedRevenue: -1, _id: 1 } }, { $limit: 20 }],
                trend: query.from ? [{ $match: { verifiedCapture: true, ...w.interval(query, "paidAt") } },
                    { $group: { _id: { $dateTrunc: { date: "$paidAt", unit: query.granularity ?? "day", timezone: "Asia/Kolkata",
                        ...((query.granularity ?? "day") === "week" && { startOfWeek: "monday" }) } }, verifiedRevenue: captured, verifiedPayments: count } },
                    { $sort: { _id: 1 } }] : [{ $limit: 1 }, { $match: { _id: { $exists: false } } }],
            } }]),
        ]);
        const submitted = bookings[0];
        const sums = payment.summary[0];
        return { success: true, status: 200, data: {
            coverage: w.coverage, bookings: submitted?.bookings ?? 0,
            grossBookingValue: submitted && submitted.priced !== submitted.bookings ? null : submitted?.grossBookingValue ?? 0,
            payments: sums?.payments ?? 0, verifiedRevenue: sums?.verifiedRevenue ?? 0,
            verifiedPayments: sums?.verifiedPayments ?? 0, recordedRefunds: sums?.recordedRefunds ?? 0,
            statuses: payment.statuses, methods: payment.methods, financialEvents: payment.events, financialOrganizations: payment.organizations,
            trend: payment.trend.map(({ _id, ...row }) => ({ date: _id, ...row })),
        } };
    } catch { return unavailable; }
};
