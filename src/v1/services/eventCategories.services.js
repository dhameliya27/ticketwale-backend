const Category = require("../models/eventCategory");
const Event = require("../../../model/event.model");
const { categoryCollation, ensureCategoryIndex } = require("../utils/eventCategories");
const { failure, success, storageFailure, queryTimeout, searchFilter, listPage } = require("../utils/management");

const info = (row) => ({ id: String(row._id), name: row.name });
const notFound = () => failure(404, "Event category not found.");
const duplicate = () => failure(409, "An event category already uses that name.");

exports.createEventCategory = async ({ name }) => {
    try {
        await ensureCategoryIndex();
        const category = await Category.create({ name, names: [name] });
        return success(201, "Event category created.", info(category));
    } catch (error) {
        if (error.code === 11000) return duplicate();
        return storageFailure("createEventCategory");
    }
};

exports.getEventCategories = async (query) => {
    try {
        const data = await listPage(Category, [{ $match: searchFilter(query.q, ["name"]) }], { name: 1 }, query, info);
        return success(200, "Event categories fetched.", data);
    } catch {
        return storageFailure("getEventCategories");
    }
};

exports.getEventCategoryById = async (id) => {
    try {
        const category = await Category.findById(id).select("name").maxTimeMS(queryTimeout).lean();
        return category ? success(200, "Event category fetched.", info(category)) : notFound();
    } catch {
        return storageFailure("getEventCategoryById");
    }
};

exports.updateEventCategory = async (id, { name }) => {
    try {
        await ensureCategoryIndex();
        const category = await Category.findByIdAndUpdate(id, {
            $set: { name }, $addToSet: { names: name }, $inc: { __v: 1 },
        }, { new: true, collation: categoryCollation }).maxTimeMS(queryTimeout).lean();
        return category ? success(200, "Event category updated.", info(category)) : notFound();
    } catch (error) {
        if (error.code === 11000) return duplicate();
        return storageFailure("updateEventCategory");
    }
};

exports.deleteEventCategory = async (id) => {
    try {
        const category = await Category.findById(id).maxTimeMS(queryTimeout).lean();
        if (!category) return notFound();
        if (category.pendingWrites.length) return failure(409, "An event write is using this category.");
        const referenced = await Event.exists({ $or: [
            { event_category_id: category._id },
            { category: { $in: category.names } },
        ] }).collation(categoryCollation).maxTimeMS(queryTimeout);
        if (referenced) return failure(409, "This category is used by an event.");

        const deleted = await Category.deleteOne({
            _id: category._id, __v: category.__v, pendingWrites: { $size: 0 },
        }).maxTimeMS(queryTimeout);
        return deleted.deletedCount === 1
            ? success(200, "Event category deleted.", { id })
            : failure(409, "The category changed while it was being deleted. Try again.");
    } catch {
        return storageFailure("deleteEventCategory");
    }
};
