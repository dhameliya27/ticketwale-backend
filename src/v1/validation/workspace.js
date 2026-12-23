const Joi = require("joi");
const id = Joi.string().hex().length(24).lowercase();
const day = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).custom((value, helpers) => {
    const date = new Date(value + "T00:00:00Z");
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value)
        return helpers.message("Enter a valid calendar date.");
    return value;
});
const status = Joi.string().trim().max(32).pattern(/^[\w -]+$/);
const paging = {
    page: Joi.number().integer().min(1).max(100000).default(1),
    pageSize: Joi.number().integer().min(1).max(50).default(10),
    q: Joi.string().trim().allow("").max(80).default(""),
    sort: Joi.string().valid("newest", "oldest").default("newest"),
};
function dateRange(schema) {
    return schema.custom((value, helpers) => {
        if (Boolean(value.from) !== Boolean(value.to))
            return helpers.message("Provide both date bounds.");
        if (!value.from)
            return value;
        const days = (Date.parse(value.to) - Date.parse(value.from)) / 86400000;
        if (days < 0 || days > 365)
            return helpers.message("Date range must be ordered and at most 366 days.");
        return value;
    });
}
function validate(source, schema) {
    return (req, res, next) => {
        const { value, error } = schema.validate(req[source]);
        if (error)
            return res.status(400).json({ message: error.details[0].message });
        req.workspaceInput ??= {};
        req.workspaceInput[source] = value;
        return next();
    };
}
const scope = { organizationId: id };
const relations = { ...scope, eventId: id, zoneId: id };
const dates = { from: day, to: day };
const bookingFilters = { ...dates, bookingStatus: status, paymentStatus: status };
exports.report = validate("query", dateRange(Joi.object({ ...paging, ...relations, ...dates, status })));
exports.reportParams = validate("params", Joi.object({ report: Joi.string().pattern(/^[a-z]+$/).max(40).required() }));
exports.search = validate("query", Joi.object({ ...scope, q: Joi.string().trim().min(2).max(80).required() }));
exports.activity = validate("query", dateRange(Joi.object({ ...paging, ...scope, eventId: id, ...dates,
    kind: Joi.string().trim().max(80),
})));
exports.alertReference = validate("params", Joi.object({ reference: Joi.string().pattern(/^(?:inventory|payment|approval):[a-f0-9]{24}$/).required() }));
exports.financialMetrics = validate("query", dateRange(Joi.object({ ...relations, ...dates,
    granularity: Joi.string().valid("day", "week", "month").default("day"),
})));
exports.id = validate("params", Joi.object({ id: id.required() }));
exports.zoneId = validate("params", Joi.object({ id: id.required(), zoneId: id.required() }));
exports.assignmentId = validate("params", Joi.object({ id: id.required(), assignmentId: id.required() }));
exports.section = validate("params", Joi.object({
    section: Joi.string().valid("business", "bookings", "events", "organizations", "customers", "gates").required(),
}));
exports.scope = validate("query", Joi.object(scope));
exports.zones = validate("query", Joi.object({ ...paging, ...relations }));
exports.staff = validate("query", Joi.object({ ...paging, ...scope }));
exports.assignments = validate("query", Joi.object({ ...paging, ...scope, eventId: id }));
exports.bookings = validate("query", dateRange(Joi.object({ ...paging, ...relations, ...bookingFilters })));
exports.payments = validate("query", dateRange(Joi.object({ ...paging, ...relations, ...bookingFilters, bookingId: id })));
exports.customers = validate("query", dateRange(Joi.object({ ...paging, ...relations, ...dates })));
exports.tickets = validate("query", dateRange(Joi.object({ ...paging, ...relations, ...dates, scanStatus: Joi.string().valid("SCANNED", "NOT_SCANNED", "CANCELLED") })));
exports.complimentary = validate("query", dateRange(Joi.object({ ...paging, ...relations, ...dates, dataset: Joi.string().valid("issued", "balance", "history").default("issued") })));
exports.metrics = validate("query", dateRange(Joi.object({
    ...scope, eventId: id, ...dates, granularity: Joi.string().valid("day", "week", "month").default("day"),
})));
