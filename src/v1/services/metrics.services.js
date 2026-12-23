const errorMessage = require("../../../common/errorMessage");
const Event = require("../../../model/event.model");
const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const Organization = require("../../../model/organizer.model");
const { ownerStages, queryTimeout } = require("../utils/management");
const workspace = require("../utils/workspace");
const commerce = require("../utils/commerce");
const dateKey = (field, unit) => ({
    $dateTrunc: {
        date: "$" + field,
        unit,
        timezone: "Asia/Kolkata",
        ...(unit === "week" ? { startOfWeek: "monday" } : {}),
    },
});
const count = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });
const run = (model, stages) => model.aggregate(stages).option({ maxTimeMS: queryTimeout });
const projected = (group) => [{ $group: { _id: null, ...group } }];
const zero = (row, key) => row?.[key] ?? 0;
const paid = { $eq: ["$paymentStatus", "paid"] };
const totals = {
    bookings: { $sum: 1 },
    paid: count(paid),
    units: { $sum: { $cond: [paid, "$orderQuantity", 0] } },
    missingQuantity: count({ $and: [paid, { $eq: ["$orderQuantity", null] }] }),
};
const bookingGroup = (id) => ({ $group: { _id: id, ...totals } });
const bookingSummary = (row) => ({
    bookings: zero(row, "bookings"),
    paid: zero(row, "paid"),
    purchasedUnits: zero(row, "missingQuantity") ? null : zero(row, "units"),
});
const scanTotals = {
    observed: { $sum: 1 },
    terminal: count({ $eq: ["$scanStatus", "SCANNED"] }),
};

async function summary({ query }, actor, section) {
    const scope = workspace.scope(actor, query.organizationId);
    if (scope.success === false) {
        return scope;
    }
    const organizationId = scope.organizationId;
    if (query.eventId && !(await workspace.scopedEvent(query.eventId, organizationId))) {
        return { success: false, status: 404, message: "Record not found." };
    }
    const now = new Date();
    const granularity = query.granularity;
    if (section === "gates") {
        const [scans] = await run(Ticket, [
            ...commerce.ticketStages(query, organizationId, {}, true),
            { $match: { scannedAt: { $type: "date" } } },
            {
                $facet: {
                    totals: projected(scanTotals),
                    trend: query.from
                        ? [
                            {
                                $group: {
                                    _id: dateKey("scannedAt", granularity),
                                    ...scanTotals,
                                },
                            },
                            { $sort: { _id: 1 } },
                        ]
                        : [{ $match: { _id: { $exists: false } } }],
                },
            },
        ]);
        return {
            success: true,
            status: 200,
            message: "Gate metrics fetched.",
            data: {
                observedScans: zero(scans.totals[0], "observed"),
                terminalScans: zero(scans.totals[0], "terminal"),
                trend: scans.trend.map((row) => ({
                    date: row._id,
                    observedScans: row.observed,
                    terminalScans: row.terminal,
                })),
                coverage: workspace.coverage,
            }
        };
    }
    const eventMatch = {
        ...workspace.whereOrg(organizationId, "organizer"),
        ...(query.eventId ? { _id: workspace.objectId(query.eventId) } : {}),
        ...workspace.interval(query, "start_date"),
    };
    const needed = {
        organizers: ["business", "organizations"].includes(section),
        events: ["business", "events"].includes(section),
        bookings: ["business", "bookings", "customers", "events"].includes(section),
    };
    const [orgRows, eventRows, bookingRows] = await Promise.all([
        needed.organizers
            ? run(Organization, [
                { $match: workspace.whereOrg(organizationId, "_id") },
                ...ownerStages(),
                ...projected({
                    organizations: { $sum: 1 },
                    activeOrganizations: count({
                        $and: [
                            { $eq: ["$owner.is_status", true] },
                            {
                                $or: [
                                    { $eq: [{ $ifNull: ["$owner.status", null] }, null] },
                                    {
                                        $eq: [
                                            {
                                                $toLower: {
                                                    $trim: {
                                                        input: {
                                                            $convert: {
                                                                input: "$owner.status",
                                                                to: "string",
                                                                onNull: "",
                                                                onError: "",
                                                            },
                                                        },
                                                    },
                                                },
                                            },
                                            "active",
                                        ],
                                    },
                                ],
                            },
                        ],
                    }),
                }),
            ])
            : [],
        needed.events
            ? run(Event, [
                { $match: eventMatch },
                ...workspace.lookup(Organization, "organizer", "orgRow", { _id: 1 }),
                {
                    $facet: {
                        totals: projected({
                            events: { $sum: 1 },
                            published: count({ $eq: ["$status", "published"] }),
                            draft: count({ $eq: ["$status", "draft"] }),
                            upcoming: count({
                                $and: [
                                    { $eq: ["$status", "published"] },
                                    { $gte: ["$start_date", now] },
                                ],
                            }),
                            completed: count({ $and: [{ $eq: ["$status", "published"] }, { $eq: [{ $type: "$end_date" }, "date"] }, { $lt: ["$end_date", now] }] }),
                            ongoing: count({
                                $and: [
                                    { $eq: ["$status", "published"] },
                                    { $lte: ["$start_date", now] },
                                    { $gt: ["$end_date", now] },
                                ],
                            }),
                        }),
                        trend: query.from && section === "events"
                            ? [
                                {
                                    $group: {
                                        _id: dateKey("start_date", granularity),
                                        events: { $sum: 1 },
                                    },
                                },
                                { $sort: { _id: 1 } },
                            ]
                            : [{ $match: { _id: { $exists: false } } }],
                    },
                },
            ])
            : [],
        needed.bookings
            ? run(Booking, [
                ...commerce.bookingStages(query, organizationId),
                ...commerce.snapshotStages,
                {
                    $facet: {
                        totals: [bookingGroup(null)],
                        customers: [
                            { $match: { paymentStatus: "paid" } },
                            { $group: { _id: "$buyer", orders: { $sum: 1 } } },
                            { $group: { _id: null, count: { $sum: 1 }, repeat: { $sum: { $cond: [{ $gt: ["$orders", 1] }, 1, 0] } } } },
                        ],
                        zoneSales: section === "bookings" || section === "events" ? [
                            { $match: { paymentStatus: "paid", orderQuantity: { $type: "number" } } },
                            { $group: { _id: "$zone", name: { $first: "$zoneRow.zoneName" }, units: { $sum: "$orderQuantity" } } },
                            { $sort: { units: -1, _id: 1 } }, { $limit: 20 },
                        ] : [{ $match: { _id: { $exists: false } } }],
                        categorySales: section === "bookings" || section === "events" ? [
                            { $match: { paymentStatus: "paid", orderQuantity: { $type: "number" } } },
                            { $unwind: "$orderLines" },
                            { $set: { category: { $first: { $filter: { input: "$zoneRow.ticketCategories",
                                as: "category", cond: { $eq: ["$$category._id", "$orderLines.categoryId"] } } } } } },
                            { $group: { _id: "$orderLines.categoryId", name: { $first: "$category.name" },
                                zone: { $first: "$zoneRow.zoneName" }, units: { $sum: "$orderLines.quantity" } } },
                            { $sort: { units: -1, _id: 1 } }, { $limit: 20 },
                        ] : [{ $match: { _id: { $exists: false } } }],
                        trend: query.from && section === "customers"
                            ? [
                                { $match: { paymentStatus: "paid" } },
                                {
                                    $group: {
                                        _id: {
                                            date: dateKey("createdAt", granularity),
                                            buyer: "$buyer",
                                        },
                                    },
                                },
                                {
                                    $group: {
                                        _id: "$_id.date",
                                        uniqueCustomers: { $sum: 1 },
                                    },
                                },
                                { $sort: { _id: 1 } },
                            ]
                            : query.from && section !== "events"
                                ? [
                                    bookingGroup(dateKey("createdAt", granularity)),
                                    { $sort: { _id: 1 } },
                                ]
                                : [{ $match: { _id: { $exists: false } } }],
                        topEvents: section === "business"
                            ? [
                                { $match: { paymentStatus: "paid" } },
                                {
                                    $group: {
                                        _id: "$event",
                                        name: { $first: "$eventRow.name" },
                                        organization: { $first: "$orgRow.name" },
                                        ...totals,
                                    },
                                },
                                { $match: { missingQuantity: 0 } },
                                { $sort: { units: -1, _id: 1 } },
                                { $limit: 5 },
                            ]
                            : [{ $match: { _id: { $exists: false } } }],
                    },
                },
            ])
            : [],
    ]);
    const org = orgRows[0];
    const events = eventRows[0];
    const bookings = bookingRows[0];
    return {
        success: true,
        status: 200,
        message: "Metrics fetched.",
        data: {
            ...(needed.organizers
                ? {
                    organizations: zero(org, "organizations"),
                    activeOrganizations: zero(org, "activeOrganizations"),
                }
                : {}),
            ...(needed.events
                ? Object.fromEntries(["events", "published", "draft", "upcoming", "ongoing", "completed"].map((key) => [
                    key,
                    zero(events?.totals[0], key),
                ]))
                : {}),
            ...(needed.bookings
                ? {
                    ...bookingSummary(bookings?.totals[0]),
                    uniqueCustomers: zero(bookings?.customers[0], "count"),
                    returningCustomers: zero(bookings?.customers[0], "repeat"),
                    ...(section === "bookings" || section === "events" ? {
                        zoneSales: bookings?.zoneSales ?? [], categorySales: bookings?.categorySales ?? [],
                    } : {}),
                }
                : {}),
            ...(section === "business"
                ? {
                    topEvents: (bookings?.topEvents ?? []).map((row) => ({
                        id: String(row._id),
                        name: row.name,
                        organization: row.organization,
                        purchasedUnits: row.units,
                    })),
                }
                : {}),
            trend: section === "events"
                ? (events?.trend ?? []).map((row) => ({
                    date: row._id,
                    events: row.events,
                }))
                : (bookings?.trend ?? []).map((row) => ({
                    date: row._id,
                    ...(section === "customers"
                        ? { uniqueCustomers: row.uniqueCustomers }
                        : bookingSummary(row)),
                })),
            coverage: workspace.coverage,
            asOf: now,
        }
    };
}

exports.getDashboard = async (input, actor) => {
    try {
        return await summary(input, actor, "business");
    } catch {
        console.error("V1 management storage error", "getDashboard");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getEventMetrics = async (input, actor) => {
    try {
        return await summary({ ...input, query: { ...input.query, eventId: input.params.id } }, actor, "bookings");
    } catch {
        console.error("V1 management storage error", "getEventMetrics");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getGateSummary = async (input, actor) => {
    try {
        return await summary(input, actor, "gates");
    } catch {
        console.error("V1 management storage error", "getGateSummary");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getAnalytics = async (input, actor) => {
    try {
        return await summary(input, actor, input.params.section);
    } catch {
        console.error("V1 management storage error", "getAnalytics");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
