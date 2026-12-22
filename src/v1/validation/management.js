const Joi = require("joi");
const { ORGANIZER_STATUS } = require("../constants/organizerStatus");
const id = Joi.string().hex().length(24).lowercase();
const status = Joi.string()
    .valid(ORGANIZER_STATUS.ACTIVE, ORGANIZER_STATUS.DISABLED)
    .required();
const accountFields = {
    name: Joi.string().trim().min(3).max(50).required(),
    phone: Joi.string()
        .trim()
        .pattern(/^\d{10}$/)
        .required()
        .messages({
        "string.pattern.base": "Mobile number must contain exactly 10 digits.",
    }),
    email: Joi.string().trim().lowercase().email().max(100).required(),
    password: Joi.string().min(8).max(72, "utf8").required(),
};
const listFields = {
    q: Joi.string().trim().allow("").max(100).default(""),
    page: Joi.number().integer().min(1).max(100000).default(1),
    pageSize: Joi.number().integer().min(1).max(50).default(10),
};
const idParams = Joi.object({ id: id.required() });
const empty = Joi.object({});
const profileFields = {
    logo: Joi.alternatives().try(Joi.string().uri({ scheme: ["http", "https"] }).max(2048), Joi.string().max(512).pattern(/^\/?(?:api\/)?uploads\/(?:[\w-]+\/)*[\w.-]+$/)
        .invalid("uploads/.", "uploads/..")).allow("", null),
    t_c: Joi.string().trim().allow("").max(4000),
    notes: Joi.string().trim().allow("").max(4000),
};
const organizerContacts = {
    contact_person: Joi.string().trim().min(3).max(100).label("Contact Person"),
    contact_email: accountFields.email.optional().label("Contact Email"),
    contact_phone: accountFields.phone.optional().label("Contact Phone").messages({
        "string.pattern.base": "Contact phone must contain exactly 10 digits.",
    }),
};
function validate(schemas) {
    return (req, res, next) => {
        if (schemas.body && !req.is("application/json") && !req.organizerMultipart) {
            return res.status(400).json({ message: "Send a JSON request body." });
        }
        req.management = {};
        for (const [source, schema] of Object.entries(schemas)) {
            const { value, error } = schema.validate(req[source], {
                allowUnknown: false,
            });
            if (error) {
                return res.status(400).json({ message: error.details[0].message });
            }
            req.management[source] = value;
        }
        if (req.file && Object.hasOwn(req.management.body, "logo"))
            return res.status(400).json({ message: "Provide a logo file or a logo reference, not both." });
        if (req.method === "PATCH" && req.management.body && !req.file && !Object.keys(req.management.body).length)
            return res.status(400).json({ message: "Change at least one field." });
        next();
    };
}
exports.createOrganizer = validate({
    query: empty,
    body: Joi.object({
        contact_person: organizerContacts.contact_person.required(),
        contact_email: organizerContacts.contact_email.required(),
        contact_phone: organizerContacts.contact_phone.required(),
        password: accountFields.password,
        ...profileFields,
        eventName: Joi.string().trim().max(150).required(),
        status,
    }).required(),
});
exports.listOrganizers = validate({
    query: Joi.object({
        ...listFields,
        organizationId: id,
        status: Joi.string().valid(...Object.values(ORGANIZER_STATUS)),
    }),
});
exports.getOrganizer = validate({ params: idParams, query: empty });
exports.updateOrganizer = validate({
    params: idParams,
    query: empty,
    body: Joi.object({
        ...organizerContacts,
        password: accountFields.password.optional(),
        eventName: Joi.string().trim().allow("").max(150),
        status: status.optional(),
        ...profileFields,
    })
        .required(),
});
exports.setOrganizerStatus = validate({
    params: idParams,
    query: empty,
    body: Joi.object({ status }).required(),
});
exports.deleteOrganizerPreview = validate({ params: idParams, query: empty });
exports.deleteOrganizer = validate({
    params: idParams,
    query: empty,
    body: Joi.object({
        confirmation: Joi.string().max(512).required(),
        previewRef: Joi.string().hex().length(64).lowercase().required(),
    }).required(),
});
exports.createUser = validate({
    query: empty,
    body: Joi.object({ ...accountFields, organizationId: id }).required(),
});
exports.listUsers = validate({
    query: Joi.object({ ...listFields, organizationId: id }),
});
