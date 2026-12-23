const Support = require("../models/supportCase");
const Auth = require("../../../model/auth.model");
const Booking = require("../../../model/booking.model");
const Organization = require("../../../model/organizer.model");
const { scope, scopedEvent } = require("../utils/workspace");
const { searchFilter, queryTimeout } = require("../utils/management");
const { DATABASE } = require("../../../common/errorMessage");
const unavailable = { success: false, status: DATABASE[0], message: DATABASE[1] };
const missing = { success: false, status: 404, message: "Support case not found." };
const fields = "subject organizationId eventId buyerId assigneeId priority status notes resolution updatedAt createdAt";
const info = row => ({ ...row, id: String(row._id), _id: undefined, __v: undefined });
function filter(query, actor) {
    const access = scope(actor, query.organizationId);
    if (access.success === false) return null;
    return { ...(access.organizationId && { organizationId: access.organizationId }),
        ...(query.eventId && { eventId: query.eventId }) };
}

exports.listCases = async ({ query }, actor) => {
    try {
        const base = filter(query, actor);
        if (!base) return missing;
        const search = { ...base, ...(query.status && { status: query.status }), ...searchFilter(query.q, ["subject"]) };
        const direction = query.sort === "oldest" ? 1 : -1;
        const [rows, total] = await Promise.all([
            Support.find(search).select("subject organizationId eventId assigneeId priority status updatedAt createdAt")
                .sort({ updatedAt: direction, _id: direction }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).maxTimeMS(queryTimeout).lean(),
            Support.countDocuments(search).maxTimeMS(queryTimeout),
        ]);
        return { success: true, status: 200, data: { items: rows.map(info), total, page: query.page, pageSize: query.pageSize } };
    } catch { return unavailable; }
};

exports.getCase = async ({ params, query }, actor) => {
    try {
        const base = filter(query, actor);
        if (!base) return missing;
        const row = await Support.findOne({ ...base, _id: params.id }).select(fields).maxTimeMS(queryTimeout).lean();
        return row ? { success: true, status: 200, data: info(row) } : missing;
    } catch { return unavailable; }
};

exports.createCase = async ({ body }, actor, principal) => {
    try {
        const access = scope(actor, body.organizationId);
        if (access.success === false) return access;
        if (!await Organization.exists({ _id: body.organizationId })) return missing;
        if (body.eventId && !await scopedEvent(body.eventId, body.organizationId)) return missing;
        if (body.buyerId && !await Booking.exists({ organizer: body.organizationId, buyer: body.buyerId,
            ...(body.eventId && { event: body.eventId }) })) return { success: false, status: 400, message: "Customer is outside the support scope." };
        const { note, ...data } = body;
        const row = await Support.create({ ...data, notes: [{ text: note, author: principal, createdAt: new Date() }] });
        return { success: true, status: 201, data: info(row.toObject()) };
    } catch { return unavailable; }
};

exports.updateCase = async ({ params, query, body }, actor, principal) => {
    try {
        const base = filter(query, actor);
        if (!base) return missing;
        const selector = { ...base, _id: params.id };
        const current = await Support.findOne(selector).select("organizationId status").maxTimeMS(queryTimeout).lean();
        if (!current) return missing;
        if (body.assigneeId && !await Auth.exists({ _id: body.assigneeId, organization_id: current.organizationId,
            role: { $in: ["organizer", "website_staff", "staff", "getStaff"] }, is_status: true })) {
            return { success: false, status: 400, message: "Choose an active staff member from the organization." };
        }
        const { note, ...changes } = body;
        const row = await Support.findOneAndUpdate(selector, { $set: changes,
            ...(note && { $push: { notes: { $each: [{ text: note, author: principal, createdAt: new Date() }], $slice: -100 } } }),
        }, { new: true }).select(fields).maxTimeMS(queryTimeout).lean();
        return row ? { success: true, status: 200, data: info(row) } : missing;
    } catch { return unavailable; }
};
