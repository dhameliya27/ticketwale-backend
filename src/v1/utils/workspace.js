const { Types } = require("mongoose");
const Organization = require("../../../model/organizer.model");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const { WEBSITE_ROLES } = require("../constants/roles");
const { queryTimeout } = require("./management");
exports.objectId = (value) => new Types.ObjectId(value);
exports.reference = (value) => value == null ? null : String(value);
exports.number = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
exports.coverage = { policy: "verified links only", completeness: "partial", excludedCount: null };
exports.scope = (actor, requested) => {
    if (![WEBSITE_ROLES.SUPER_ADMIN, WEBSITE_ROLES.ORGANIZER].includes(actor.role))
        return { success: false, status: 403, message: "Access denied." };
    if (actor.role === WEBSITE_ROLES.ORGANIZER && !actor.organization)
        return { success: false, status: 403, message: "Organization access denied." };
    if (actor.role === WEBSITE_ROLES.ORGANIZER && actor.organization && requested && requested !== actor.organization.id)
        return { success: false, status: 403, message: "Organization access denied." };
    return { organizationId: actor.role === WEBSITE_ROLES.ORGANIZER && actor.organization ? actor.organization.id : requested };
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
    if (typeof value !== "string" || !value.includes("@"))
        return null;
    return value[0] + "•••@•••";
};
exports.maskPhone = (value) => typeof value === "string" && /\d{4}$/.test(value) ? "••••" + value.slice(-4) : null;
exports.maskName = (value) => typeof value === "string" && value.trim() ? value.trim()[0] + "•••" : null;
exports.party = (row) => row ? { id: String(row._id), name: exports.maskName(row.name), email: exports.maskEmail(row.email), phone: exports.maskPhone(row.phone) } : null;
