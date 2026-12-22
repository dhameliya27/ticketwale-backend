const Joi = require("joi");
const { normalizePhone } = require("../utils/websiteIdentity");
const loginSchema = Joi.object({
    email: Joi.string().trim().email().max(100),
    phone: Joi.string().trim().max(30).custom((value, helpers) => normalizePhone(value) || helpers.error("any.invalid")),
    password: Joi.string().max(72, "utf8").required(),
    rememberMe: Joi.boolean().strict().default(false),
}).xor("email", "phone").required();
const id = Joi.string().hex().length(24).lowercase();
const optionsSchema = Joi.object({
    cursor: id,
    organizationId: id,
}).oxor("cursor", "organizationId");
exports.validateLogin = (req, res, next) => {
    if (!req.is("application/json") || Object.keys(req.query).length) {
        return res
            .status(400)
            .json({ message: "A JSON email and password are required." });
    }
    const { error, value } = loginSchema.validate(req.body, {
        allowUnknown: false,
    });
    if (error) {
        return res
            .status(400)
            .json({ message: "Enter a valid email address and password." });
    }
    req.body = value;
    next();
};
exports.validateOrganizations = (req, res, next) => {
    const { error, value } = optionsSchema.validate(req.query, {
        allowUnknown: false,
    });
    if (error) {
        return res.status(400).json({ message: "Invalid organization filter." });
    }
    req.organizationQuery = value;
    next();
};
exports.validateSession = (req, res, next) => {
    if (Object.keys(req.query).length ||
        (req.method === "DELETE" &&
            (Number(req.get("Content-Length")) > 0 || req.get("Transfer-Encoding")))) {
        return res
            .status(400)
            .json({ message: "Session requests do not accept parameters." });
    }
    next();
};
