const Category = require("../models/ticketCategory");
const Zone = require("../../../model/zone.model");
const { DATABASE } = require("../../../common/errorMessage");
const { queryTimeout, searchFilter } = require("../utils/management");
const { WEBSITE_ROLES } = require("../constants/roles");
const { LEGACY_TICKET_TYPES, legacyTicketType } = require("../constants/events");

const fields = "name code description personsPerTicket isSeasonPass isActive";
function categoryInfo(row) {
    return { id: String(row._id), name: row.name, code: row.code, description: row.description,
        legacyType: legacyTicketType(row.code),
        personsPerTicket: row.personsPerTicket, isSeasonPass: row.isSeasonPass, isActive: row.isActive };
}

async function categoryInUse(category) {
    return Boolean(category.pendingWrites?.length || await Zone.exists({
        $or: [{ "ticketCategories.masterCategoryId": category._id }, { "ticketCategories.type": category.code }],
    }).maxTimeMS(queryTimeout));
}

exports.listTicketCategories = async ({ q, page, pageSize, status }, actor) => {
    try {
        const filter = searchFilter(q, ["name", "code"]);
        if (actor.role === WEBSITE_ROLES.ORGANIZER) filter.isActive = true;
        else if (status) filter.isActive = status === "active";
        const [rows, total] = await Promise.all([
            Category.find(filter).select(fields).sort({ name: 1, _id: 1 })
                .skip((page - 1) * pageSize).limit(pageSize).maxTimeMS(queryTimeout).lean(),
            Category.countDocuments(filter).maxTimeMS(queryTimeout),
        ]);
        return { success: true, status: 200, message: "Ticket categories fetched.",
            data: { items: rows.map(categoryInfo), page, pageSize, total } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.getTicketCategory = async (id, actor) => {
    try {
        const filter = { _id: id };
        if (actor.role === WEBSITE_ROLES.ORGANIZER) filter.isActive = true;
        const category = await Category.findOne(filter).select(fields + " pendingWrites").maxTimeMS(queryTimeout).lean();
        if (!category) return { success: false, status: 404, message: "Ticket category not found." };
        const canEditCode = actor.role === WEBSITE_ROLES.SUPER_ADMIN && !LEGACY_TICKET_TYPES.includes(category.code) &&
            !await categoryInUse(category);
        return { success: true, status: 200, message: "Ticket category fetched.", data: { ...categoryInfo(category), canEditCode } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.createTicketCategory = async (input) => {
    try {
        if (input.isSeasonPass !== (legacyTicketType(input.code) === "SEASON_PASS")) {
            return { success: false, status: 400, message: "Season Pass must match the category code." };
        }
        await Category.collection.createIndex({ code: 1 }, { unique: true, name: "code_1" });
        const category = await Category.create(input);
        return { success: true, status: 201, message: "Ticket category created.", data: categoryInfo(category) };
    } catch (error) {
        if (error.code === 11000) return { success: false, status: 409, message: "That ticket category code already exists." };
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.updateTicketCategory = async (id, input) => {
    try {
        const current = await Category.findById(id).select("code pendingWrites __v").maxTimeMS(queryTimeout).lean();
        if (!current) return { success: false, status: 404, message: "Ticket category not found." };
        const { code, ...changes } = input;
        const filter = { _id: id, code: current.code };
        if (code !== undefined && code !== current.code) {
            if (LEGACY_TICKET_TYPES.includes(current.code) || LEGACY_TICKET_TYPES.includes(code)) {
                return { success: false, status: 409, message: "Legacy ticket codes are reserved and cannot be renamed or reused." };
            }
            if (await categoryInUse(current)) {
                return { success: false, status: 409, message: "This category code cannot change while it is in use." };
            }
            // Zone writes increment the master version when reserving a new reference.
            filter.__v = current.__v;
            filter.pendingWrites = { $size: 0 };
            changes.code = code;
            await Category.collection.createIndex({ code: 1 }, { unique: true, name: "code_1" });
        }
        if (changes.isSeasonPass !== (legacyTicketType(current.code) === "SEASON_PASS")) {
            return { success: false, status: 400, message: "Season Pass must match the category's ticket behavior." };
        }
        const category = await Category.findOneAndUpdate(filter,
            { $set: changes, $inc: { __v: 1 } }, { new: true, runValidators: true }).select(fields).maxTimeMS(queryTimeout).lean();
        if (!category) return { success: false, status: 409, message: "The category changed. Refresh and try again." };
        return { success: true, status: 200, message: "Ticket category updated.", data: categoryInfo(category) };
    } catch (error) {
        if (error.code === 11000) return { success: false, status: 409, message: "That ticket category code already exists." };
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

exports.deleteTicketCategory = async (id) => {
    try {
        const category = await Category.findById(id).maxTimeMS(queryTimeout).lean();
        if (!category) return { success: false, status: 404, message: "Ticket category not found." };
        if (await categoryInUse(category)) {
            return { success: false, status: 409, message: "This category is in use. Deactivate it instead." };
        }
        const deleted = await Category.deleteOne({ _id: id, __v: category.__v, pendingWrites: { $size: 0 } })
            .maxTimeMS(queryTimeout);
        if (!deleted.deletedCount) return { success: false, status: 409, message: "The category changed. Try again." };
        return { success: true, status: 200, message: "Ticket category deleted.", data: { id } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
};

