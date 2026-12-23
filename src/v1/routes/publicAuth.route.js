const router = require("express").Router();
const Joi = require("joi");
const auth = require("../controller/publicAuth.controller");
const { throttleLogin } = require("../middleware/adminAuth");
const { validateSession } = require("../validation/auth");
const { normalizePhone } = require("../utils/websiteIdentity");
const credentials = Joi.object({
    context: Joi.string().valid("user", "organizer").required(),
    identifier: Joi.alternatives().try(Joi.string().trim().email().max(100), Joi.string().trim().max(30).custom((value, helpers) => normalizePhone(value) || helpers.error("any.invalid"))).required(),
    password: Joi.string().max(72, "utf8").required(),
}).required();
router.post("/login", (req, res, next) => {
    const { value, error } = credentials.validate(req.body);
    if (!req.is("application/json") || Object.keys(req.query).length || error) {
        return res.status(400).json({ message: "Enter a valid email or mobile number and password." });
    }
    req.body = value;
    return next();
}, throttleLogin, auth.login);
router.get("/currentUser", validateSession, auth.getCurrentUser);
router.delete("/session", validateSession, auth.logout);
router.use("/checkout", require("./websiteCheckout.route"));
router.use("/account", require("./websiteAccount.route"));
router.use(require("./publicVerification.route"));
module.exports = router;
