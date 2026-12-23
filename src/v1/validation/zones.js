const Joi = require("joi");

const { LEGACY_TICKET_TYPES } = require("../constants/events");

const id = Joi.string().hex().length(24).lowercase();
const masterCode = Joi.string().trim().uppercase().replace(/\s+/g, "_").max(64).pattern(/^[A-Z0-9][A-Z0-9_]*$/)
    .messages({ "string.pattern.base": "Category code must start with a letter or number and use only letters, numbers, spaces, or underscores." });
const instant = Joi.string().strict().isoDate()
    .pattern(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/)
    .custom((value, helpers) => {
        const calendar = value.slice(0, 10);
        const day = new Date(calendar + "T00:00:00Z");
        if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== calendar) {
            return helpers.message("Enter a valid calendar date.");
        }
        return new Date(value);
    });
const quantity = Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER);
const seasonPass = Joi.object({
    enabled: Joi.boolean().required(),
    validFrom: instant.allow(null),
    validUntil: instant.allow(null),
});
const category = Joi.object({
    id,
    masterCategoryId: id,
    name: Joi.string().trim().min(2).max(100).required(),
    description: Joi.string().trim().max(1000).allow("").default(""),
    type: Joi.string().valid(...LEGACY_TICKET_TYPES),
    price: Joi.number().min(0).max(Number.MAX_SAFE_INTEGER / 100).precision(2).required(),
    personsPerTicket: quantity.min(1).required(),
    totalQuantity: quantity.required(),
    bookingStart: instant.allow(null),
    bookingEnd: instant.allow(null),
    isEnabled: Joi.boolean().required(),
    isActive: Joi.boolean().required(),
    isSeasonPass: Joi.boolean(),
    seasonPass: seasonPass.allow(null),
});
const zone = {
    zoneName: Joi.string().trim().min(2).max(100),
    description: Joi.string().trim().max(1000).allow(""),
    totalCapacity: quantity.min(1),
    status: Joi.string().uppercase().valid("ACTIVE", "INACTIVE", "SOLD_OUT", "DRAFT"),
    ticketCategories: Joi.array().items(category).max(30),
    removeMain: Joi.boolean(),
    keepGallery: Joi.array().items(Joi.string().max(2048)).max(12).unique(),
};
const master = {
    name: Joi.string().trim().min(2).max(100).required(),
    description: Joi.string().trim().max(1000).allow("").default(""),
    personsPerTicket: quantity.min(1).required(),
    isSeasonPass: Joi.boolean().required(),
    isActive: Joi.boolean().required(),
};

function validate(source, schema) {
    return (req, res, next) => {
        const { value, error } = schema.validate(req[source], { allowUnknown: false });
        if (error) {
            return res.status(400).json({ message: error.details[0].message });
        }
        req.zoneInput ??= {};
        req.zoneInput[source] = value;
        next();
    };
}

exports.masterId = validate("params", Joi.object({ id: id.required() }));
exports.eventId = validate("params", Joi.object({ id: id.required() }));
exports.zoneId = validate("params", Joi.object({ id: id.required(), zoneId: id.required() }));
exports.scope = validate("query", Joi.object({ organizationId: id }));
exports.masterList = validate("query", Joi.object({
    q: Joi.string().trim().max(100).allow(""),
    page: quantity.min(1).max(100000).default(1),
    pageSize: quantity.min(1).max(50).default(10),
    status: Joi.string().valid("active", "inactive"),
}));
exports.createMaster = validate("body", Joi.object({ ...master, code: masterCode.required() }).required());
exports.updateMaster = validate("body", Joi.object({ ...master, code: masterCode }).required());
exports.createZone = validate("body", Joi.object({
    ...zone, zoneName: zone.zoneName.required(), ticketCategories: zone.ticketCategories.min(1).required(),
}).required());
exports.updateZone = validate("body", Joi.object({ ...zone, revision: instant.allow(null) }).min(1).required());
exports.confirmZoneDelete = validate("body", Joi.object({ password: Joi.string().max(72, "utf8").required() }).required());
exports.publicPage = validate("query", Joi.object({
    page: quantity.min(1).max(100000).default(1), pageSize: quantity.min(1).max(50).default(20),
    section: Joi.string().valid("events", "movies", "sports", "experiences").default("events"),
    q: Joi.string().trim().max(100).allow(""),
    city: Joi.string().trim().max(100).allow(""),
    category: Joi.string().trim().max(100).allow(""),
    date: Joi.string().strict().isoDate().pattern(/^\d{4}-\d{2}-\d{2}$/),
    minPrice: Joi.number().min(0).max(100000000).precision(2),
    maxPrice: Joi.number().min(0).max(100000000).precision(2),
    availability: Joi.string().valid("available", "upcoming"),
    featured: Joi.boolean(),
    sort: Joi.string().valid("date", "price-asc", "price-desc", "recent").default("date"),
}));

