const Category = require("../models/eventCategory");
const { queryTimeout } = require("./management");

const categoryCollation = { locale: "en", strength: 2 };
let index;

exports.categoryCollation = categoryCollation;
exports.ensureCategoryIndex = () => {
    index ??= Category.collection.createIndex({ names: 1 }, {
        name: "v1_unique_category_names", unique: true, collation: categoryCollation,
    }).catch((error) => {
        index = undefined;
        throw error;
    });
    return index;
};

exports.reserveCategory = (id, operationId) => Category.findOneAndUpdate(
    { _id: id },
    { $addToSet: { pendingWrites: operationId }, $inc: { __v: 1 } },
    { new: true },
).maxTimeMS(queryTimeout).lean();

exports.releaseCategory = (id, operationId) => Category.updateOne(
    { _id: id },
    { $pull: { pendingWrites: operationId } },
).maxTimeMS(queryTimeout);
