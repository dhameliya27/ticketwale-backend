const { Types } = require("mongoose");
const Organization = require("../../../model/organizer.model");
// Dedicated operational state. Existing Organizer/Auth documents remain the data source.
exports.operations = () => Organization.db.db.collection("v1_organizer_operations");
exports.writeConcern = { w: "majority", j: true };
exports.busy = () => ({ success: false, status: 409, message: "Another operation is in progress for this organizer." });
exports.withOrganizerWrite = async (id, operation) => {
    const collection = exports.operations();
    const key = new Types.ObjectId(id);
    const operationId = new Types.ObjectId();
    try {
        await collection.insertOne({ _id: key, state: "write", operationId, startedAt: new Date() }, { writeConcern: exports.writeConcern });
    } catch (error) {
        if (error.code === 11000)
            return exports.busy();
        throw error;
    }
    try {
        return await operation({ _id: key, operationId });
    }
    finally {
        await collection.deleteOne({ _id: key, operationId, state: "write" }, { writeConcern: exports.writeConcern });
    }
};
