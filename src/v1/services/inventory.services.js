const errorMessage = require("../../../common/errorMessage");
const Ticket = require("../../../model/ticket.model");
const Auth = require("../../../model/auth.model");
const Quota = require("../../../model/addticket");
const History = require("../../../model/addtickethistory");
const { queryTimeout, searchFilter } = require("../utils/management");
const workspace = require("../utils/workspace");
const commerce = require("../utils/commerce");

exports.listTickets = async ({ query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Ticket.aggregate([
            ...commerce.ticketStages(query, scope.organizationId),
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
        console.error("V1 management storage error", "listTickets");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getTicket = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const [record] = await Ticket.aggregate([
            ...commerce.ticketStages({}, scope.organizationId, { _id: workspace.objectId(params.id) }),
            { $project: commerce.ticketProjection },
            { $limit: 1 },
        ]).option({ maxTimeMS: queryTimeout });
        if (!record) {
            return { success: false, status: 404, message: "Record not found." };
        }
        return { success: true, status: 200, message: "Record fetched.", data: commerce.ticketInfo(record) };
    } catch {
        console.error("V1 management storage error", "getTicket");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listComplimentary = async ({ query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        if (query.dataset === "issued") {
            const direction = query.sort === "oldest" ? 1 : -1;
            const [pageResult] = await Ticket.aggregate([
                ...commerce.ticketStages(query, scope.organizationId, { isFree: true }),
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
        }
        const source = query.dataset === "balance" ? Quota : History;
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await source.aggregate([
            { $match: {
                    ...(query.eventId ? { eventId: workspace.objectId(query.eventId) } : {}),
                    ...(query.zoneId ? { zoneId: workspace.objectId(query.zoneId) } : {}),
                    ...workspace.interval(query, "createdAt"),
                } },
            ...workspace.lookup(Auth, "authId", "holder", { name: 1, organization_id: 1, org_id: 1 }),
            { $match: { "holder.organization_id": { $type: "objectId" }, ...workspace.whereOrg(scope.organizationId, "holder.organization_id") } },
            ...workspace.requiredRelations("eventId", "zoneId", "holder.organization_id"),
            { $match: { $expr: { $or: [
                            { $eq: ["$holder._id", "$orgRow.authId"] }, { $eq: ["$holder.org_id", "$orgRow.authId"] },
                        ] } } },
            { $match: searchFilter(query.q, ["eventRow.name", "zoneRow.zoneName", "orgRow.name"]) },
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: { eventId: 1, zoneId: 1, "eventRow.name": 1, "zoneRow.zoneName": 1, "orgRow.name": 1, "holder.name": 1,
                                "holder.organization_id": 1, qty: 1, action: 1, current_qty: 1, new_qty: 1, createdAt: 1 } },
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
                items: pageResult.items.map((row) => ({
                    id: String(row._id), eventId: String(row.eventId), zoneId: String(row.zoneId), organizationId: String(row.holder.organization_id),
                    event: row.eventRow.name, zone: row.zoneRow.zoneName, organization: row.orgRow.name,
                    holder: row.holder.name, action: row.action ?? null, quantity: workspace.number(row.qty), previous: workspace.number(row.current_qty),
                    next: workspace.number(row.new_qty), createdAt: row.createdAt ?? null,
                })),
                page: query.page,
                pageSize: query.pageSize,
                total: pageResult.count[0]?.total ?? 0,
                coverage: workspace.coverage,
            },
        };
    } catch {
        console.error("V1 management storage error", "listComplimentary");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
