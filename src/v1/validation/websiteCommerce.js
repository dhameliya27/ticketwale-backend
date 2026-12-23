const Joi = require("joi");

const id = Joi.string().hex().length(24).lowercase();
const code = Joi.string().trim().uppercase().pattern(/^[A-Z0-9][A-Z0-9_-]{0,31}$/);
const page = {
    page: Joi.number().integer().min(1).max(100000).default(1),
    pageSize: Joi.number().integer().min(1).max(50).default(10),
};
const paise = Joi.number().integer().min(0).max(10000000000);
const limit = Joi.number().integer().min(1).max(1000000).allow(null);
const instant = Joi.string().isoDate().strict().pattern(/(?:Z|[+-]\d{2}:\d{2})$/i);
const promo = {
    description: Joi.string().trim().max(1000).allow("").default(""),
    discountType: Joi.string().valid("PERCENTAGE", "FIXED_AMOUNT").required(),
    discountValue: paise.when("discountType", { is: "PERCENTAGE", then: paise.min(1).max(10000) }).required(),
    maxDiscount: paise.min(1).allow(null),
    minSubtotal: paise.allow(null),
    validFrom: instant.required(),
    validUntil: instant.required(),
    eventId: id.allow(null),
    zoneId: id.allow(null),
    categoryId: id.allow(null),
    maxUses: limit,
    maxUsesPerUser: limit,
    isActive: Joi.boolean().default(true),
};
function validate(source, schema) {
    return (req, res, next) => {
        const { value, error } = schema.validate(req[source], { allowUnknown: false });
        if (error) return res.status(400).json({ message: error.details[0].message });
        req.commerceInput ??= {};
        req.commerceInput[source] = value;
        return next();
    };
}
function promoDates(value, helpers) {
    if (+new Date(value.validFrom) >= +new Date(value.validUntil)) {
        return helpers.message("Promo validity must end after it starts.");
    }
    return value;
}
exports.id = validate("params", Joi.object({ id: id.required() }));
exports.promoList = validate("query", Joi.object({ ...page, q: Joi.string().trim().max(100).allow(""),
    organizationId: id, status: Joi.string().valid("active", "inactive"),
    discountType: Joi.string().valid("PERCENTAGE", "FIXED_AMOUNT") }));
exports.createPromo = validate("body", Joi.object({ ...promo, code: code.required(), organizationId: id.allow(null) }).custom(promoDates).required());
exports.updatePromo = validate("body", Joi.object(promo).custom(promoDates).required());
const quote = Joi.object({
    eventId: id.required(), zoneId: id.required(),
    items: Joi.array().items(Joi.object({ categoryId: id.required(), quantity: Joi.number().integer().min(1).max(29).required() }))
        .unique("categoryId").min(1).max(29).required(),
    promoCode: code,
}).required();
exports.quote = validate("body", quote);
exports.order = validate("body", quote.keys({
    attempt: Joi.string().guid({ version: "uuidv4" }).required(),
    expectedAmount: paise.min(100).required(),
}));
const providerId = prefix => Joi.string().pattern(new RegExp("^" + prefix + "_[A-Za-z0-9]{1,50}$")).required();
exports.verifyPayment = validate("body", Joi.object({
    bookingId: id.required(), orderId: providerId("order"), paymentId: providerId("pay"),
    signature: Joi.string().hex().length(64).required(),
}).required());
exports.history = validate("query", Joi.object({ ...page, status: Joi.string().valid("upcoming", "past", "pending", "failed", "used") }));
