const { PromoCode, PromoRedemption } = require("../models/promoCode");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const Organization = require("../../../model/organizer.model");
const Category = require("../models/ticketCategory");
const { scope } = require("../utils/workspace");
const { queryTimeout, searchFilter } = require("../utils/management");
const { DATABASE } = require("../../../common/errorMessage");

const fields = "code description discountType discountValue maxDiscount minSubtotal validFrom validUntil organizationId eventId zoneId categoryId maxUses maxUsesPerUser isActive";
async function referencesExist(input, organizationId) {
    if (organizationId && !await Organization.exists({ _id: organizationId }).maxTimeMS(queryTimeout)) return false;
    if (input.eventId && !await Event.exists({ _id: input.eventId, ...(organizationId && { organizer: organizationId }) }).maxTimeMS(queryTimeout)) return false;
    if (input.zoneId && !await Zone.exists({ _id: input.zoneId, eventId: input.eventId,
        ...(organizationId && { orgId: organizationId }),
        ...(input.categoryId && { "ticketCategories.masterCategoryId": input.categoryId }),
    }).maxTimeMS(queryTimeout)) return false;
    return !input.categoryId || Boolean(await Category.exists({ _id: input.categoryId }).maxTimeMS(queryTimeout));
}
const scopeError = { success: false, status: 400, message: "Select a valid organization, event, zone and ticket category in the same scope." };
const missing = { success: false, status: 404, message: "Promo code not found." };

exports.listPromoCodes = async (query, actor) => {
    try {
        const access = scope(actor, query.organizationId);
        if (access.success === false) return access;
        const filter = { deletedAt: null, ...searchFilter(query.q, ["code", "description"]),
            ...(access.organizationId && { organizationId: access.organizationId }),
            ...(query.status && { isActive: query.status === "active" }),
            ...(query.discountType && { discountType: query.discountType }) };
        const [items, total] = await Promise.all([
            PromoCode.find(filter).select(fields).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * query.pageSize)
                .limit(query.pageSize).maxTimeMS(queryTimeout).lean(),
            PromoCode.countDocuments(filter).maxTimeMS(queryTimeout)
        ]);
        const usage = await PromoRedemption.aggregate([
            { $match: { promoId: { $in: items.map(row => row._id) }, state: "completed" } },
            { $group: { _id: "$promoId", used: { $sum: 1 } } },
        ]).option({ maxTimeMS: queryTimeout });
        const counts = new Map(usage.map(row => [String(row._id), row.used]));
        return { success: true, status: 200, data: { page: query.page, pageSize: query.pageSize, total,
            items: items.map(({ _id, ...item }) => ({ ...item, id: String(_id), used: counts.get(String(_id)) ?? 0 })) } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.getPromoCode = async (id, actor) => {
    try {
        const access = scope(actor);
        if (access.success === false) return access;
        const row = await PromoCode.findOne({ _id: id, deletedAt: null,
            ...(access.organizationId && { organizationId: access.organizationId }) }).select(fields).maxTimeMS(queryTimeout).lean();
        if (!row) return missing;
        const { _id, ...item } = row;
        const used = await PromoRedemption.countDocuments({ promoId: _id, state: "completed" }).maxTimeMS(queryTimeout);
        return { success: true, status: 200, data: { ...item, id: String(_id), used } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.createPromoCode = async (input, actor) => {
    try {
        const access = scope(actor, input.organizationId);
        if (access.success === false) return access;
        const organizationId = access.organizationId ?? null;
        if ((input.zoneId && !input.eventId) || !await referencesExist(input, organizationId)) return scopeError;
        await PromoCode.collection.createIndex({ organizationId: 1, code: 1 }, { unique: true, name: "promo_scope_code" });
        const item = await PromoCode.create({ ...input, organizationId });
        return { success: true, status: 201, data: { id: String(item._id) }, message: "Promo code created." };
    } catch (error) {
        if (error.code === 11000) return { success: false, status: 409, message: "That promo code already exists in this scope." };
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.updatePromoCode = async (id, input, actor) => {
    try {
        const access = scope(actor);
        if (access.success === false) return access;
        const filter = { _id: id, deletedAt: null, ...(access.organizationId && { organizationId: access.organizationId }) };
        const original = await PromoCode.findOne(filter).select("organizationId updatedAt").maxTimeMS(queryTimeout).lean();
        if (!original) return missing;
        if ((input.zoneId && !input.eventId) || !await referencesExist(input, original.organizationId)) return scopeError;
        const fields = { eventId: null, zoneId: null, categoryId: null, maxDiscount: null, minSubtotal: null,
            maxUses: null, maxUsesPerUser: null, ...input };
        const result = await PromoCode.updateOne({ ...filter, updatedAt: original.updatedAt }, { $set: fields }, { runValidators: true }).maxTimeMS(queryTimeout);
        if (!result.matchedCount) return { success: false, status: 409, message: "The promo code changed. Refresh and try again." };
        return { success: true, status: 200, data: { id }, message: "Promo code updated." };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.deletePromoCode = async (id, actor) => {
    try {
        const access = scope(actor);
        if (access.success === false) return access;
        const result = await PromoCode.updateOne({ _id: id, deletedAt: null,
            ...(access.organizationId && { organizationId: access.organizationId }) },
        { $set: { deletedAt: new Date(), isActive: false } }).maxTimeMS(queryTimeout);
        return result.matchedCount ? { success: true, status: 200, data: { id }, message: "Promo code archived." } : missing;
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};
