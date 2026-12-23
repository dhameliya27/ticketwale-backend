const errorMessage = require("../../../common/errorMessage");
const Zone = require("../../../model/zone.model");
const Organization = require("../../../model/organizer.model");
const Event = require("../../../model/event.model");
const { queryTimeout, searchFilter } = require("../utils/management");
const workspace = require("../utils/workspace");
const { configurationInfo } = require("./zoneManagement.services");
const projection = {
    zoneId: 1,
    zoneName: 1,
    status: 1,
    totalCapacity: 1,
    availableSeats: 1,
    soldSeats: 1,
    holdQuantity: 1,
    "ticketCategories._id": 1,
    "ticketCategories.name": 1,
    "ticketCategories.type": 1,
    "ticketCategories.totalQuantity": 1,
    "ticketCategories.soldQuantity": 1,
    "ticketCategories.availableQuantity": 1,
    "ticketCategories.holdQuantity": 1,
    "ticketCategories.bookingStart": 1,
    "ticketCategories.bookingEnd": 1,
    "ticketCategories.price": 1,
    "ticketCategories.personsPerTicket": 1,
    "ticketCategories.isActive": 1,
    "ticketCategories.isEnabled": 1,
    "ticketCategories.isSeasonPass": 1,
    "ticketCategories.seasonPass": 1,
    eventId: 1,
    orgId: 1,
    "eventRow.name": 1,
    "orgRow.name": 1,
};
const stockFields = {
    capacity: "totalCapacity",
    sold: "soldSeats",
    available: "availableSeats",
    held: "holdQuantity",
};
const stockSummary = [
    {
        $group: {
            _id: null,
            ...Object.fromEntries(Object.entries(stockFields).flatMap(([label, field]) => [
                [label, { $sum: "$" + field }],
                [
                    label + "Missing",
                    { $sum: { $cond: [{ $isNumber: "$" + field }, 0, 1] } },
                ],
            ])),
        },
    },
    {
        $project: {
            _id: 0,
            ...Object.fromEntries(Object.keys(stockFields).map((label) => [
                label,
                { $cond: [{ $eq: ["$" + label + "Missing", 0] }, "$" + label, null] },
            ])),
        },
    },
];

function zoneInfo(row) {
    return {
        id: String(row._id),
        reference: row.zoneId ?? null,
        name: row.zoneName,
        status: row.status ?? null,
        eventId: String(row.eventId),
        event: row.eventRow.name,
        organizationId: String(row.orgId),
        organization: row.orgRow.name,
        capacity: workspace.number(row.totalCapacity),
        sold: workspace.number(row.soldSeats),
        available: workspace.number(row.availableSeats),
        held: workspace.number(row.holdQuantity),
        types: (row.ticketCategories ?? []).map((item) => ({
            id: String(item._id),
            name: item.name,
            type: item.type ?? null,
            price: workspace.number(item.price),
            capacity: workspace.number(item.totalQuantity),
            sold: workspace.number(item.soldQuantity),
            available: workspace.number(item.availableQuantity),
            held: workspace.number(item.holdQuantity),
            bookingStart: item.bookingStart ?? null,
            bookingEnd: item.bookingEnd ?? null,
            personsPerTicket: workspace.number(item.personsPerTicket),
            active: item.isActive ?? null,
            enabled: item.isEnabled ?? null,
            season: item.isSeasonPass ?? null,
            seasonWindow: item.isSeasonPass
                ? {
                    validFrom: item.seasonPass?.validFrom ?? null,
                    validUntil: item.seasonPass?.validUntil ?? null,
                    maxEntries: workspace.number(item.seasonPass?.maxEntries),
                }
                : null,
        })),
    };
}

async function stages(query, actor, eventId, zoneId) {
    const scoped = workspace.scope(actor, query.organizationId);
    if (scoped.success === false) {
        return scoped;
    }
    const id = eventId ?? query.eventId;
    const event = id && (await workspace.scopedEvent(id, scoped.organizationId));
    if (id && !event) {
        return { success: false, status: 404, message: "Record not found." };
    }
    return [
        {
            $match: {
                ...workspace.whereOrg(scoped.organizationId, "orgId"),
                ...(id ? { eventId: workspace.objectId(id) } : {}),
                ...(zoneId || query.zoneId
                    ? { _id: workspace.objectId(zoneId ?? query.zoneId) }
                    : {}),
            },
        },
        ...workspace.lookup(Event, "eventId", "eventRow", { organizer: 1, name: 1 }),
        { $match: { $expr: { $eq: ["$eventRow.organizer", "$orgId"] } } },
        ...workspace.lookup(Organization, "orgId", "orgRow", { name: 1 }),
        {
            $match: searchFilter(query.q, [
                "zoneName",
                "zoneId",
                "eventRow.name",
                "ticketCategories.name",
            ]),
        },
    ];
}

exports.listZones = async ({ params, query }, actor) => {
    try {
        const pipeline = await stages(query, actor, params?.id);
        if (!Array.isArray(pipeline)) {
            return pipeline;
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Zone.aggregate([
            ...pipeline,
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: projection },
                    ],
                    count: [{ $count: "total" }],
                    summary: stockSummary,
                },
            },
        ]).option({ maxTimeMS: queryTimeout });
        return {
            success: true,
            status: 200,
            message: "Records fetched.",
            data: {
                items: pageResult.items.map(zoneInfo),
                page: query.page,
                pageSize: query.pageSize,
                total: pageResult.count[0]?.total ?? 0,
                coverage: workspace.coverage,
                summary: pageResult.summary[0] ?? {},
            },
        };
    } catch {
        console.error("V1 management storage error", "listZones");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listCategoryInventory = async ({ query }, actor) => {
    try {
        const pipeline = await stages({ ...query, q: undefined }, actor, query.eventId, query.zoneId);
        if (!Array.isArray(pipeline)) return pipeline;
        const direction = query.sort === "oldest" ? 1 : -1;
        const [result] = await Zone.aggregate([
            ...pipeline, { $unwind: "$ticketCategories" },
            { $match: searchFilter(query.q, ["ticketCategories.name", "ticketCategories.type", "zoneName", "eventRow.name"]) },
            { $facet: {
                total: [{ $count: "count" }],
                items: [{ $sort: { createdAt: direction, _id: direction, "ticketCategories._id": 1 } },
                    { $skip: (query.page - 1) * query.pageSize }, { $limit: query.pageSize },
                    { $project: { zoneName: 1, "eventRow.name": 1, ticketCategories: 1 } }],
            } },
        ]).option({ maxTimeMS: queryTimeout });
        return { success: true, status: 200, data: {
            total: result.total[0]?.count ?? 0, page: query.page, pageSize: query.pageSize,
            items: result.items.map(row => ({
                id: String(row.ticketCategories._id), name: row.ticketCategories.name, type: row.ticketCategories.type,
                event: row.eventRow.name, zone: row.zoneName, price: workspace.number(row.ticketCategories.price),
                personsPerTicket: workspace.number(row.ticketCategories.personsPerTicket),
                capacity: workspace.number(row.ticketCategories.totalQuantity), sold: workspace.number(row.ticketCategories.soldQuantity),
                held: workspace.number(row.ticketCategories.holdQuantity), available: workspace.number(row.ticketCategories.availableQuantity),
                active: row.ticketCategories.isActive ?? null,
            })),
        } };
    } catch { return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] }; }
};

exports.getZone = async ({ params, query }, actor) => {
    try {
        const pipeline = await stages(query, actor, params.id, params.zoneId);
        if (!Array.isArray(pipeline)) {
            return pipeline;
        }
        const [zone] = await Zone.aggregate([
            ...pipeline,
            { $project: { ...projection, description: 1, price: 1, main_image: 1, g_images: 1, updatedAt: 1,
                "v1Inventory.managed": 1, "v1Inventory.neverOpened": 1, "v1Inventory.pending": 1,
                "ticketCategories.description": 1,
                "ticketCategories.masterCategoryId": 1, "ticketCategories.v1DraftOnly": 1 } },
            { $limit: 1 },
        ]).option({ maxTimeMS: queryTimeout });
        if (!zone) {
            return { success: false, status: 404, message: "Record not found." };
        }
        return { success: true, status: 200, message: "Record fetched.",
            data: { ...zoneInfo(zone), configuration: configurationInfo(zone) } };
    } catch {
        console.error("V1 management storage error", "getZone");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
