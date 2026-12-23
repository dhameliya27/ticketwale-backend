const Joi = require("joi");
const id = Joi.string().hex().length(24).lowercase();
const queryFields = {
    organizationId: id, eventId: id, q: Joi.string().trim().max(80).allow(""),
    page: Joi.number().integer().min(1).max(10000).default(1), pageSize: Joi.number().integer().min(1).max(50).default(10),
};
const scope = { organizationId: id.required(), eventId: id, buyerId: id };
function validate(source, schema) {
    return (req, res, next) => {
        const { value, error } = schema.validate(req[source], { allowUnknown: false });
        if (error) return res.status(400).json({ message: error.details[0].message });
        req.operationInput ??= {};
        req.operationInput[source] = value;
        next();
    };
}
exports.id = validate("params", Joi.object({ id: id.required() }));
exports.supportList = validate("query", Joi.object({ ...queryFields, status: Joi.string().valid("open", "pending", "resolved") }));
exports.notificationsList = validate("query", Joi.object({ ...queryFields, status: Joi.string().valid("draft", "sending", "accepted", "failed") }));
exports.supportScope = validate("query", Joi.object({ organizationId: id, eventId: id }));
exports.createCase = validate("body", Joi.object({ ...scope,
    subject: Joi.string().trim().min(3).max(160).required(), priority: Joi.string().valid("low", "normal", "high").default("normal"),
    note: Joi.string().trim().min(1).max(1000).required(),
}).required());
exports.updateCase = validate("body", Joi.object({
    status: Joi.string().valid("open", "pending", "resolved"),
    priority: Joi.string().valid("low", "normal", "high"),
    note: Joi.string().trim().min(1).max(1000),
    resolution: Joi.string().trim().min(1).max(750).when("status", { is: "resolved", then: Joi.required() }),
    assigneeId: id.allow(null),
}).min(1).required());
exports.createNotification = validate("body", Joi.object({ ...scope, eventId: id.required(), buyerId: id.required(),
    subject: Joi.string().trim().min(3).max(120).pattern(/^[^\r\n]+$/).required(),
    message: Joi.string().trim().min(1).max(1000).required(),
}).required());
exports.assignment = validate("body", Joi.object({ staffId: id.required() }).required());
