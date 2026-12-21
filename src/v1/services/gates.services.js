const Ticket = require("../../../model/ticket.model");
const Assignment = require("../../../model/assignevent.model");
const Auth = require("../../../model/auth.model");
const Event = require("../../../model/event.model");
const Organization = require("../../../model/organizer.model");
const { storageFailure, searchFilter, findOrganizer } = require("../utils/management");
const { isActiveAccount } = require("../constants/organizerStatus");
const w = require("../utils/workspace");
const c = require("../utils/commerce");
const staffRoles = ["staff", "getStaff"];

exports.listCheckIns = async ({ query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        return await w.result(Ticket, [
            ...c.ticketStages(query, scope.organizationId, {}, true), { $match: { scannedAt: { $type: "date" } } },
        ], c.ticketProjection, query, c.ticketInfo);
    } catch {
        return storageFailure("listCheckIns");
    }
};

exports.listAssignments = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        const eventId = params?.id ?? query.eventId;
        if (eventId && !await w.scopedEvent(eventId, scope.organizationId)) return w.notFound();
        const eventProjection = { name: 1, organizer: 1 };
        const eventScope = w.whereOrg(scope.organizationId, "organizer");
        return await w.result(Assignment, [
            { $match: eventId ? { event_id: w.objectId(eventId) } : {} },
            { $lookup: { from: Event.collection.name, localField: "event_id", foreignField: "_id", as: "event",
                pipeline: [{ $match: eventScope }, { $project: eventProjection }] } },
            { $unwind: "$event" },
            ...w.lookup(Organization, "event.organizer", "org", { authId: 1, name: 1 }),
            ...w.lookup(Auth, "user_id", "staff", { name: 1, role: 1, is_status: 1, status: 1, organization_id: 1, org_id: 1 }),
            { $match: { "staff.role": { $in: staffRoles }, "staff.org_id": { $type: "objectId" }, $expr: { $and: [
                { $eq: ["$staff.organization_id", "$org._id"] }, { $eq: ["$staff.org_id", "$org.authId"] },
            ] } } },
            { $match: searchFilter(query.q, ["event.name", "org.name", "staff.name"]) },
            { $sort: { createdAt: -1, _id: -1 } },
            { $group: { _id: { event: "$event_id", staff: "$user_id" }, assignment: { $first: "$$ROOT" } } },
            { $replaceWith: "$assignment" },
        ], { event: 1, org: 1, staff: 1, createdAt: 1 }, query, (row) => ({
            id: String(row._id), eventId: String(row.event._id), event: row.event.name, organizationId: String(row.org._id),
            organization: row.org.name, name: row.staff.name, legacyRole: row.staff.role, active: isActiveAccount(row.staff),
            createdAt: row.createdAt ?? null,
        }));
    } catch {
        return storageFailure("listAssignments");
    }
};

exports.listStaff = async ({ params, query }, actor) => {
    try {
        const scope = w.scope(actor, query.organizationId);
        if (scope.success === false) return scope;
        if (scope.organizationId && scope.organizationId !== params.id) return w.notFound();
        const organization = await findOrganizer(params.id);
        if (!organization) return w.notFound();
        return await w.result(Auth, [
            { $match: { organization_id: organization._id, org_id: organization.owner._id, role: { $in: staffRoles },
                ...searchFilter(query.q, ["name", "role"]) } },
        ], { name: 1, role: 1, is_status: 1, status: 1, createdAt: 1 }, query, (row) => ({
            id: String(row._id), name: row.name, legacyRole: row.role, active: isActiveAccount(row),
            createdAt: row.createdAt ?? null,
        }));
    } catch {
        return storageFailure("listStaff");
    }
};
