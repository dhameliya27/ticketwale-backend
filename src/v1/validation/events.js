const Joi = require("joi");
const { EVENT_STATUS, REFUND_POLICY } = require("../constants/events");

const id = Joi.string().hex().length(24).lowercase();
const status = Joi.string().valid(...Object.values(EVENT_STATUS));
const page = {
    q: Joi.string().trim().allow("").max(100).default(""),
    page: Joi.number().integer().min(1).max(100000).default(1),
    pageSize: Joi.number().integer().min(1).max(50).default(10),
};
const instant = Joi.string().strict().isoDate()
    .pattern(/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/i)
    .custom((value, helpers) => {
        const day = value.slice(0, 10);
        const utcDay = new Date(day + "T00:00:00Z");
        if (!Number.isFinite(utcDay.getTime()) || utcDay.toISOString().slice(0, 10) !== day)
            return helpers.message("Enter a valid calendar date.");
        return value;
    }).required();
const event = Joi.object({
    organizationId: id,
    categoryId: id.required(),
    name: Joi.string().trim().max(160).required(),
    description: Joi.string().trim().max(10000).required(),
    venueName: Joi.string().trim().max(200).required(),
    city: Joi.string().trim().max(100).required(),
    state: Joi.string().trim().max(100).required(),
    locationLink: Joi.string().uri({ scheme: ["https"] }).max(2048).required(),
    address: Joi.string().trim().max(1000).required(),
    startsAt: instant,
    endsAt: instant,
    bookingStartsAt: instant,
    bookingEndsAt: instant,
    status: status.required(),
    refundPolicy: Joi.string().valid(...Object.values(REFUND_POLICY)).required(),
}).custom((value, helpers) => {
    if (+new Date(value.endsAt) <= +new Date(value.startsAt))
        return helpers.message("Event end must be after event start.");
    if (+new Date(value.bookingEndsAt) <= +new Date(value.bookingStartsAt))
        return helpers.message("Booking end must be after booking start.");
    return value;
}).required();

function validate(source, schema) {
    return (req, res, next) => {
        const { value, error } = schema.validate(req[source], { allowUnknown: false });
        if (error) return res.status(400).json({ message: error.details[0].message });
        req.eventInput ??= {};
        req.eventInput[source] = value;
        next();
    };
}

exports.id = validate("params", Joi.object({ id: id.required() }));
exports.eventList = validate("query", Joi.object({ ...page, organizationId: id, categoryId: id, status }));
exports.categoryList = validate("query", Joi.object(page));
exports.category = validate("body", Joi.object({ name: Joi.string().trim().max(100).required() }).required());
exports.event = validate("body", event);
