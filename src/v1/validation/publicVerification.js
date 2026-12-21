const Joi = require("joi");
const { normalizePhone } = require("../utils/websiteIdentity");

const role = Joi.string().valid("user", "organizer").required();
const flow = Joi.string().valid("registration", "recovery").required();
const channel = Joi.string().valid("email");
const email = Joi.string().trim().lowercase().email().max(100);
const phone = Joi.string().trim().max(30).custom((value, helpers) => normalizePhone(value) || helpers.error("any.invalid"))
    .messages({ "any.invalid": "Enter a valid 10-digit mobile number." });
const code = Joi.string().pattern(/^\d{6}$/).required().messages({ "string.pattern.base": "Enter the six-digit verification code." });
const registration = {
    name: Joi.string().trim().min(3).max(50).required(),
    email: email.required(),
    phone: phone.required(),
    channel,
};
const password = Joi.string().min(8).max(72, "utf8").required();

function validate(schema, field = "body") {
    return (req, res, next) => {
        if (field === "body" && !req.is("application/json")) {
            return res.status(400).json({ message: "Send a JSON request body." });
        }
        const { value, error } = schema.validate(req[field], { allowUnknown: false });
        if (error) {
            const { message, path: [input] } = error.details[0];
            return res.status(400).json({ message, ...(field === "body" && typeof input === "string" && { field: input }) });
        }
        req.websiteVerification = value;
        return next();
    };
}

exports.user = validate(Joi.object(registration).required());
exports.organizer = validate(Joi.object({ ...registration, description: Joi.string().trim().min(3).max(1200).required() }).required());
exports.state = validate(Joi.object({ role, flow }).required(), "query");
exports.otp = validate(Joi.object({ role, code }).required());
exports.resend = validate(Joi.object({ role, channel }).required());
exports.recoveryResend = validate(Joi.object({ role }).required());
exports.recovery = validate(Joi.object({ role, email, phone }).xor("email", "phone").required());
exports.password = validate(Joi.object({
    role, password, confirmPassword: Joi.string().valid(Joi.ref("password")).required()
        .messages({ "any.only": "Passwords must match." }),
}).required());
