const Joi = require("joi");
const { ORGANIZER_STATUS } = require("../constants/organizerStatus");

const id = Joi.string().hex().length(24).lowercase();
const status = Joi.string()
  .valid(...Object.values(ORGANIZER_STATUS))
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

function validate(schemas) {
  return (req, res, next) => {
    if (schemas.body && !req.is("application/json")) {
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
    next();
  };
}

exports.createOrganizer = validate({
  query: empty,
  body: Joi.object({
    ...accountFields,
    eventName: Joi.string().trim().max(150).required(),
    status,
  }).required(),
});
exports.listOrganizers = validate({
  query: Joi.object({
    ...listFields,
    organizationId: id,
    status: status.optional(),
  }),
});
exports.getOrganizer = validate({ params: idParams, query: empty });
exports.updateOrganizer = validate({
  params: idParams,
  query: empty,
  body: Joi.object({
    name: accountFields.name.optional(),
    email: accountFields.email.optional(),
    phone: accountFields.phone.optional(),
    password: accountFields.password.optional(),
    eventName: Joi.string().trim().allow("").max(150),
    status: status.optional(),
  })
    .min(1)
    .required(),
});
exports.setOrganizerStatus = validate({
  params: idParams,
  query: empty,
  body: Joi.object({ status }).required(),
});
exports.createUser = validate({
  query: empty,
  body: Joi.object({ ...accountFields, organizationId: id }).required(),
});
exports.listUsers = validate({
  query: Joi.object({ ...listFields, organizationId: id }),
});
