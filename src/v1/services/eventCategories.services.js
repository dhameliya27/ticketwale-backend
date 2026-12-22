const errorMessage = require("../../../common/errorMessage");
const Category = require("../models/eventCategory");
const Event = require("../../../model/event.model");
const { categoryCollation, ensureCategoryIndex } = require("../utils/eventCategories");
const { queryTimeout, searchFilter } = require("../utils/management");
const info = (row) => ({ id: String(row._id), name: row.name });
const notFound = () => ({ success: false, status: 404, message: "Event category not found." });
const duplicate = () => ({ success: false, status: 409, message: "An event category already uses that name." });

exports.createEventCategory = async ({ name }) => {
    try {
        await ensureCategoryIndex();
        const category = await Category.create({ name, names: [name] });
        return { success: true, status: 201, message: "Event category created.", data: info(category) };
    } catch (error) {
        if (error.code === 11000) {
            return duplicate();
        }
        console.error("V1 management storage error", "createEventCategory");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getEventCategories = async (query) => {
    try {
        const [pageResult] = await Category.aggregate([
            { $match: searchFilter(query.q, ["name"]) },
            { $sort: { _id: -1 } },
            {
                $facet: {
                    rows: [
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: { name: 1 } },
                    ],
                    count: [{ $count: "total" }],
                },
            },
        ]).option({ maxTimeMS: queryTimeout });
        const data = {
            items: pageResult.rows.map(info),
            page: query.page,
            pageSize: query.pageSize,
            total: pageResult.count[0]?.total ?? 0,
        };
        return { success: true, status: 200, message: "Event categories fetched.", data: data };
    } catch {
        console.error("V1 management storage error", "getEventCategories");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.getEventCategoryById = async (id) => {
    try {
        const category = await Category.findById(id).select("name").maxTimeMS(queryTimeout).lean();
        return category ? { success: true, status: 200, message: "Event category fetched.", data: info(category) } : notFound();
    } catch {
        console.error("V1 management storage error", "getEventCategoryById");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.updateEventCategory = async (id, { name }) => {
    try {
        await ensureCategoryIndex();
        const category = await Category.findByIdAndUpdate(id, {
            $set: { name }, $addToSet: { names: name }, $inc: { __v: 1 },
        }, { new: true, collation: categoryCollation }).maxTimeMS(queryTimeout).lean();
        return category ? { success: true, status: 200, message: "Event category updated.", data: info(category) } : notFound();
    } catch (error) {
        if (error.code === 11000) {
            return duplicate();
        }
        console.error("V1 management storage error", "updateEventCategory");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.deleteEventCategory = async (id) => {
    try {
        const category = await Category.findById(id).maxTimeMS(queryTimeout).lean();
        if (!category) {
            return notFound();
        }
        if (category.pendingWrites.length) {
            return { success: false, status: 409, message: "An event write is using this category." };
        }
        const referenced = await Event.exists({ $or: [
                { event_category_id: category._id },
                { category: { $in: category.names } },
            ] }).collation(categoryCollation).maxTimeMS(queryTimeout);
        if (referenced) {
            return { success: false, status: 409, message: "This category is used by an event." };
        }
        const deleted = await Category.deleteOne({
            _id: category._id, __v: category.__v, pendingWrites: { $size: 0 },
        }).maxTimeMS(queryTimeout);
        return deleted.deletedCount === 1
            ? { success: true, status: 200, message: "Event category deleted.", data: { id } }
            : { success: false, status: 409, message: "The category changed while it was being deleted. Try again." };
    } catch {
        console.error("V1 management storage error", "deleteEventCategory");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
