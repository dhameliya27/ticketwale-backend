const Draft = require("../models/notificationDraft");
const Booking = require("../../../model/booking.model");
const User = require("../../../model/user.model");
const { readIdentity, matchVerifiedIdentifier, normalizeEmail } = require("../utils/websiteIdentity");
const { scope, scopedEvent, maskEmail, maskName } = require("../utils/workspace");
const { queryTimeout, searchFilter } = require("../utils/management");
const { DATABASE } = require("../../../common/errorMessage");
const delivery = require("../utils/websiteDelivery");
const unavailable = { success: false, status: DATABASE[0], message: DATABASE[1] };
const missing = { success: false, status: 404, message: "Notification not found." };
const invalid = { success: false, status: 400, message: "Select an email-verified buyer with a paid booking in this event." };
const fields = "subject message buyerId organizationId eventId status acceptedAt createdAt";
const info = row => ({ ...row, id: String(row._id), _id: undefined, __v: undefined });
function filter(query, actor) {
    const access = scope(actor, query.organizationId);
    if (access.success === false) return null;
    return { ...(access.organizationId && { organizationId: access.organizationId }),
        ...(query.eventId && { eventId: query.eventId }) };
}
async function recipient(input) {
    if (!await scopedEvent(String(input.eventId), String(input.organizationId))) return null;
    if (!await Booking.exists({ buyer: input.buyerId, organizer: input.organizationId, event: input.eventId, paymentStatus: "paid" })) return null;
    const user = await User.findOne({ _id: input.buyerId, role: "user", websiteOrganizationId: null }).select("name email").maxTimeMS(queryTimeout).lean();
    if (!user) return null;
    const identity = await readIdentity(String(user._id), "user");
    const email = normalizeEmail(user.email);
    return matchVerifiedIdentifier(identity, user, "email", email) ? { name: user.name, email } : null;
}

exports.listNotifications = async ({ query }, actor) => {
    try {
        const base = filter(query, actor);
        if (!base) return missing;
        const search = { ...base, ...searchFilter(query.q, ["subject"]), ...(query.status && { status: query.status }) };
        const direction = query.sort === "oldest" ? 1 : -1;
        const [rows, total] = await Promise.all([
            Draft.find(search).select("subject organizationId eventId status acceptedAt createdAt").sort({ createdAt: direction, _id: direction })
                .skip((query.page - 1) * query.pageSize).limit(query.pageSize).maxTimeMS(queryTimeout).lean(),
            Draft.countDocuments(search).maxTimeMS(queryTimeout),
        ]);
        return { success: true, status: 200, data: { items: rows.map(info), total, page: query.page, pageSize: query.pageSize } };
    } catch { return unavailable; }
};

exports.getNotification = async ({ params, query }, actor) => {
    try {
        const base = filter(query, actor);
        if (!base) return missing;
        const row = await Draft.findOne({ ...base, _id: params.id }).select(fields).maxTimeMS(queryTimeout).lean();
        if (!row) return missing;
        const target = await recipient(row);
        return { success: true, status: 200, data: { ...info(row),
            recipient: target ? { name: maskName(target.name), email: maskEmail(target.email) } : null } };
    } catch { return unavailable; }
};

exports.createNotification = async ({ body }, actor) => {
    try {
        if (scope(actor, body.organizationId).success === false) return missing;
        const target = await recipient(body);
        if (!target) return invalid;
        const row = await Draft.create(body);
        return { success: true, status: 201, data: { ...info(row.toObject()), recipient: { name: maskName(target.name), email: maskEmail(target.email) } } };
    } catch { return unavailable; }
};

exports.sendNotification = async ({ params, query }, actor, injectedDelivery = delivery) => {
    try {
        const base = filter(query, actor);
        if (!base) return missing;
        const row = await Draft.findOne({ ...base, _id: params.id }).maxTimeMS(queryTimeout).lean();
        if (!row) return missing;
        const target = await recipient(row);
        if (!target) return invalid;
        if (!injectedDelivery.availableChannels().includes("email")) {
            return { success: false, status: 503, message: "SMTP is not configured." };
        }
        const claim = await Draft.updateOne({ ...base, _id: row._id, status: "draft" }, { $set: { status: "sending" } });
        if (!claim.modifiedCount) return { success: false, status: 409, message: "This notification has already been submitted." };
        let accepted = false;
        try {
            await injectedDelivery.sendWorkspaceNotification({ email: target.email, subject: row.subject, text: row.message });
            accepted = true;
        } catch { /* An uncertain attempt is preserved for review. */ }
        await Draft.updateOne({ _id: row._id, status: "sending" }, { $set: accepted
            ? { status: "accepted", acceptedAt: new Date() } : { status: "failed" } });
        return accepted ? { success: true, status: 200, data: { id: params.id, status: "accepted" } } :
            { success: false, status: 502, message: "SMTP acceptance could not be confirmed." };
    } catch { return unavailable; }
};
