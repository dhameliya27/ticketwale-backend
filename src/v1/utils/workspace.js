const { Types } = require("mongoose");
const Organization = require("../../../model/organizer.model");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const { WEBSITE_ROLES } = require("../constants/roles");
const { failure, success, queryTimeout } = require("./management");

exports.objectId = (value) => new Types.ObjectId(value);
exports.reference = (value) => value == null ? null : String(value);
exports.number = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
exports.coverage = { policy: "verified links only", completeness: "partial", excludedCount: null };
exports.notFound = () => failure(404, "Record not found.");

exports.scope = (actor, requested) => {
    if (![WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER].includes(actor.role))
        return failure(403, "Access denied.");
    if (actor.role === WEBSITE_ROLES.ORGANIZER && requested && requested !== actor.organization.id)
        return failure(403, "Organization access denied.");
    return { organizationId: actor.role === WEBSITE_ROLES.ORGANIZER ? actor.organization.id : requested };
};

exports.whereOrg = (organizationId, key) => organizationId ? { [key]: exports.objectId(organizationId) } : {};
exports.interval = ({ from, to }, field) => from ? {
    [field]: { $gte: new Date(from + "T00:00:00+05:30"), $lt: new Date(+new Date(to + "T00:00:00+05:30") + 86400000) },
} : {};

exports.lookup = (model, localField, as, projection, optional = false) => [
    { $lookup: { from: model.collection.name, localField, foreignField: "_id", as, pipeline: [{ $project: projection }] } },
    { $unwind: { path: "$" + as, preserveNullAndEmptyArrays: optional } },
];

exports.requiredRelations = (eventField, zoneField, orgField) => [
    ...exports.lookup(Event, eventField, "eventRow", { organizer: 1, name: 1 }),
    ...exports.lookup(Zone, zoneField, "zoneRow", { orgId: 1, eventId: 1, zoneName: 1, "ticketCategories._id": 1, "ticketCategories.name": 1 }),
    { $match: { $expr: { $and: [
        { $eq: ["$eventRow.organizer", "$" + orgField] },
        { $eq: ["$zoneRow.orgId", "$" + orgField] },
        { $eq: ["$zoneRow.eventId", "$" + eventField] },
    ] } } },
    ...exports.lookup(Organization, orgField, "orgRow", { name: 1, authId: 1 }),
];

exports.scopedEvent = async (id, organizationId) => {
    const [event] = await Event.aggregate([
        { $match: { _id: exports.objectId(id), ...exports.whereOrg(organizationId, "organizer") } },
        ...exports.lookup(Organization, "organizer", "orgRow", { name: 1 }),
        { $project: { organizer: 1, name: 1 } },
    ]).option({ maxTimeMS: queryTimeout });
    return event;
};

exports.maskEmail = (value) => {
    if (typeof value !== "string" || !value.includes("@")) return null;
    return value[0] + "•••@•••";
};
exports.maskPhone = (value) => typeof value === "string" && /\d{4}$/.test(value) ? "••••" + value.slice(-4) : null;
exports.maskName = (value) => typeof value === "string" && value.trim() ? value.trim()[0] + "•••" : null;
exports.party = (row) => row ? { id: String(row._id), name: exports.maskName(row.name), email: exports.maskEmail(row.email), phone: exports.maskPhone(row.phone) } : null;

exports.result = async (model, stages, project, query, map, summary) => {
    const direction = query.sort === "oldest" ? 1 : -1;
    const [result] = await model.aggregate([
        ...stages,
        { $facet: {
            items: [{ $sort: { createdAt: direction, _id: direction } }, { $skip: (query.page - 1) * query.pageSize },
                { $limit: query.pageSize }, { $project: project }],
            count: [{ $count: "total" }],
            ...(summary ? { summary } : {}),
        } },
    ]).option({ maxTimeMS: queryTimeout });
    return success(200, "Records fetched.", {
        items: result.items.map(map), page: query.page, pageSize: query.pageSize,
        total: result.count[0]?.total ?? 0, coverage: exports.coverage,
        ...(summary ? { summary: result.summary[0] ?? {} } : {}),
    });
};

exports.detail = async (model, stages, project, map) => {
    const [entry] = await model.aggregate([...stages, { $project: project }, { $limit: 1 }]).option({ maxTimeMS: queryTimeout });
    return entry ? success(200, "Record fetched.", map(entry)) : exports.notFound();
};
