const Ticket = require("../../../model/ticket.model");
const Auth = require("../../../model/auth.model");
const Quota = require("../../../model/addticket");
const History = require("../../../model/addtickethistory");
const { storageFailure, searchFilter } = require("../utils/management");
const w = require("../utils/workspace");
const c = require("../utils/commerce");

exports.listTickets = async ({ query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        return await w.result(Ticket, c.ticketStages(query, scope.organizationId), c.ticketProjection, query, c.ticketInfo);
    } catch {
        return storageFailure("listTickets");
    }
};

exports.getTicket = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        return await w.detail(Ticket, c.ticketStages({}, scope.organizationId, { _id: w.objectId(params.id) }), c.ticketProjection, c.ticketInfo);
    } catch {
        return storageFailure("getTicket");
    }
};

exports.listComplimentary = async ({ query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        if (query.dataset === "issued") {
            return await w.result(Ticket, c.ticketStages(query, scope.organizationId, { isFree: true }), c.ticketProjection, query, c.ticketInfo);
        }
        const source = query.dataset === "balance" ? Quota : History;
        return await w.result(source, [
            { $match: {
                ...(query.eventId ? { eventId: w.objectId(query.eventId) } : {}),
                ...(query.zoneId ? { zoneId: w.objectId(query.zoneId) } : {}),
                ...w.interval(query, "createdAt"),
            } },
            ...w.lookup(Auth, "authId", "holder", { name: 1, organization_id: 1, org_id: 1 }),
            { $match: { "holder.organization_id": { $type: "objectId" }, ...w.whereOrg(scope.organizationId, "holder.organization_id") } },
            ...w.requiredRelations("eventId", "zoneId", "holder.organization_id"),
            { $match: { $expr: { $or: [
                { $eq: ["$holder._id", "$orgRow.authId"] }, { $eq: ["$holder.org_id", "$orgRow.authId"] },
            ] } } },
            { $match: searchFilter(query.q, ["eventRow.name", "zoneRow.zoneName", "orgRow.name"]) },
        ], { eventId: 1, zoneId: 1, "eventRow.name": 1, "zoneRow.zoneName": 1, "orgRow.name": 1, "holder.name": 1,
            "holder.organization_id": 1, qty: 1, action: 1, current_qty: 1, new_qty: 1, createdAt: 1 }, query, (row) => ({
            id: String(row._id), eventId: String(row.eventId), zoneId: String(row.zoneId), organizationId: String(row.holder.organization_id),
            event: row.eventRow.name, zone: row.zoneRow.zoneName, organization: row.orgRow.name,
            holder: row.holder.name, action: row.action ?? null, quantity: w.number(row.qty), previous: w.number(row.current_qty),
            next: w.number(row.new_qty), createdAt: row.createdAt ?? null,
        }));
    } catch {
        return storageFailure("listComplimentary");
    }
};
