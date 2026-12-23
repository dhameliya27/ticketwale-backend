const errorMessage = require("../../../common/errorMessage");
const Ticket = require("../../../model/ticket.model");
const Assignment = require("../../../model/assignevent.model");
const Auth = require("../../../model/auth.model");
const Event = require("../../../model/event.model");
const Organization = require("../../../model/organizer.model");
const { Types } = require("mongoose");
const { createHash } = require("node:crypto");
const { queryTimeout, searchFilter, findOrganizer } = require("../utils/management");
const { isActiveAccount } = require("../constants/organizerStatus");
const workspace = require("../utils/workspace");
const commerce = require("../utils/commerce");
const staffRoles = ["staff", "getStaff"];
const missingAssignment = { success: false, status: 404, message: "Event or gate staff member not found." };

exports.createAssignment = async ({ params, query, body }, actor, principal) => {
    try {
        const access = workspace.scope(actor, query.organizationId);
        if (access.success === false) return access;
        const event = await workspace.scopedEvent(params.id, access.organizationId);
        if (!event) return missingAssignment;
        const organization = await Organization.findById(event.organizer).select("authId").maxTimeMS(queryTimeout).lean();
        if (!organization?.authId) return missingAssignment;
        const staff = await Auth.findOne({ _id: body.staffId, organization_id: event.organizer, org_id: organization.authId,
            role: { $in: staffRoles } }).select("is_status status").maxTimeMS(queryTimeout).lean();
        if (!staff || !isActiveAccount(staff)) return missingAssignment;
        const existing = await Assignment.findOne({ event_id: event._id, user_id: staff._id }).select("_id").maxTimeMS(queryTimeout).lean();
        if (existing) return { success: true, status: 200, data: { id: String(existing._id) } };
        const _id = new Types.ObjectId(createHash("sha256").update("gate:" + event._id + ":" + staff._id).digest("hex").slice(0, 24));
        await Assignment.updateOne({ _id, event_id: event._id, user_id: staff._id }, {
            $setOnInsert: { event_id: event._id, user_id: staff._id, assign_by: principal },
        }, { upsert: true });
        return { success: true, status: 201, data: { id: String(_id) } };
    } catch { return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] }; }
};

exports.removeAssignment = async ({ params, query }, actor) => {
    try {
        const access = workspace.scope(actor, query.organizationId);
        if (access.success === false) return access;
        const event = await workspace.scopedEvent(params.id, access.organizationId);
        if (!event) return missingAssignment;
        const row = await Assignment.findOne({ _id: params.assignmentId, event_id: event._id }).maxTimeMS(queryTimeout).lean();
        if (!row) return missingAssignment;
        const organization = await Organization.findById(event.organizer).select("authId").maxTimeMS(queryTimeout).lean();
        if (!organization?.authId || !await Auth.exists({ _id: row.user_id, role: { $in: staffRoles },
            organization_id: event.organizer, org_id: organization.authId })) return missingAssignment;
        await Assignment.deleteMany({ event_id: event._id, user_id: row.user_id });
        return { success: true, status: 200, data: { id: params.assignmentId } };
    } catch { return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] }; }
};

exports.listCheckIns = async ({ query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Ticket.aggregate([
            ...commerce.ticketStages(query, scope.organizationId, {}, true), { $match: { scannedAt: { $type: "date" } } },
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
        console.error("V1 management storage error", "listCheckIns");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listAssignments = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        const eventId = params?.id ?? query.eventId;
        if (eventId && !await workspace.scopedEvent(eventId, scope.organizationId)) {
            return { success: false, status: 404, message: "Record not found." };
        }
        const eventProjection = { name: 1, organizer: 1 };
        const eventScope = workspace.whereOrg(scope.organizationId, "organizer");
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Assignment.aggregate([
            { $match: eventId ? { event_id: workspace.objectId(eventId) } : {} },
            { $lookup: { from: Event.collection.name, localField: "event_id", foreignField: "_id", as: "event",
                    pipeline: [{ $match: eventScope }, { $project: eventProjection }] } },
            { $unwind: "$event" },
            ...workspace.lookup(Organization, "event.organizer", "org", { authId: 1, name: 1 }),
            ...workspace.lookup(Auth, "user_id", "staff", { name: 1, role: 1, is_status: 1, status: 1, organization_id: 1, org_id: 1 }),
            { $match: { "staff.role": { $in: staffRoles }, "staff.org_id": { $type: "objectId" }, $expr: { $and: [
                            { $eq: ["$staff.organization_id", "$org._id"] }, { $eq: ["$staff.org_id", "$org.authId"] },
                        ] } } },
            { $match: searchFilter(query.q, ["event.name", "org.name", "staff.name"]) },
            { $sort: { createdAt: -1, _id: -1 } },
            { $group: { _id: { event: "$event_id", staff: "$user_id" }, assignment: { $first: "$$ROOT" } } },
            { $replaceWith: "$assignment" },
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: { event: 1, org: 1, staff: 1, createdAt: 1 } },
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
                    id: String(row._id), eventId: String(row.event._id), event: row.event.name, organizationId: String(row.org._id),
                    organization: row.org.name, name: row.staff.name, legacyRole: row.staff.role, active: isActiveAccount(row.staff),
                    createdAt: row.createdAt ?? null,
                })),
                page: query.page,
                pageSize: query.pageSize,
                total: pageResult.count[0]?.total ?? 0,
                coverage: workspace.coverage,
            },
        };
    } catch {
        console.error("V1 management storage error", "listAssignments");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listStaff = async ({ params, query }, actor) => {
    try {
        const scope = workspace.scope(actor, query.organizationId);
        if (scope.success === false) {
            return scope;
        }
        if (scope.organizationId && scope.organizationId !== params.id) {
            return { success: false, status: 404, message: "Record not found." };
        }
        const organization = await findOrganizer(params.id);
        if (!organization) {
            return { success: false, status: 404, message: "Record not found." };
        }
        const direction = query.sort === "oldest" ? 1 : -1;
        const [pageResult] = await Auth.aggregate([
            { $match: { organization_id: organization._id, org_id: organization.owner._id, role: { $in: staffRoles },
                    ...searchFilter(query.q, ["name", "role"]) } },
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: direction, _id: direction } },
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: { name: 1, role: 1, is_status: 1, status: 1, createdAt: 1 } },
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
                    id: String(row._id), name: row.name, legacyRole: row.role, active: isActiveAccount(row),
                    createdAt: row.createdAt ?? null,
                })),
                page: query.page,
                pageSize: query.pageSize,
                total: pageResult.count[0]?.total ?? 0,
                coverage: workspace.coverage,
            },
        };
    } catch {
        console.error("V1 management storage error", "listStaff");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listEventStaff = async ({ params, query }, actor) => {
    try {
        const access = workspace.scope(actor, query.organizationId);
        if (access.success === false) return access;
        const event = await workspace.scopedEvent(params.id, access.organizationId);
        if (!event) return missingAssignment;
        return await exports.listStaff({ params: { id: String(event.organizer) }, query }, actor);
    } catch { return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] }; }
};
