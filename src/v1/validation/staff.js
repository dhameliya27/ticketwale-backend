const Joi = require("joi");
const { permissionKeys } = require("../constants/permissions");
const id = Joi.string().hex().length(24).lowercase();
const password = Joi.string().min(12).max(72, "utf8");
const member = {
    name: Joi.string().trim().min(2).max(120).required(),
    email: Joi.string().trim().lowercase().email().max(100).required(),
    phone: Joi.string().trim().pattern(/^\+?\d{7,15}$/).required(),
    roleId: id.required(),
    eventIds: Joi.array().items(id).unique().max(50).allow(null).required(),
    active: Joi.boolean().strict().required(),
};
function validate(source, schema) {
    return (req, res, next) => {
        const { error, value } = schema.validate(req[source], { allowUnknown: false });
        if (error) return res.status(400).json({ message: error.details[0].message });
        req.staffInput ??= {};
        req.staffInput[source] = value;
        next();
    };
}
exports.id = validate("params", Joi.object({ id: id.required() }));
exports.organization = validate("query", Joi.object({ organizationId: id }));
const list = {
    organizationId: id, q: Joi.string().trim().max(80).allow(""),
    active: Joi.boolean(), page: Joi.number().integer().min(1).max(10000).default(1),
    pageSize: Joi.number().integer().min(1).max(50).default(20),
};
exports.query = validate("query", Joi.object(list));
exports.memberQuery = validate("query", Joi.object({ ...list, roleId: id }));
exports.role = validate("body", Joi.object({
    name: Joi.string().trim().min(2).max(80).required(), description: Joi.string().trim().allow("").max(500).default(""),
    permissions: Joi.array().items(Joi.string().valid(...permissionKeys)).unique().max(permissionKeys.length).required(),
    organizationId: id.allow(null), active: Joi.boolean().strict().required(),
}).required());
exports.createMember = validate("body", Joi.object({ ...member, password: password.required() }).required());
exports.updateMember = validate("body", Joi.object({ ...member, password }).required());
