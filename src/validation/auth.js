const Joi = require("joi");
const errorMessages = require("../../common/errorMessage");

exports.registerSchema = Joi.object({
    name: Joi.string()
        .min(3)
        .max(50)
        .required()
        .messages({
            "string.empty": errorMessages.NAME_ISSUE[1],
            "string.min": errorMessages.NAME_ISSUE[1],
            "string.max": errorMessages.NAME_ISSUE[1],
            "any.required": errorMessages.NAME_ISSUE[1],
        }),
    role: Joi.string()
        .required()
        .messages({
            "string.empty": errorMessages.ROLE_ISSUE[1],
            "any.required": errorMessages.ROLE_ISSUE[1],
        }),
    email: Joi.string()
        .email()
        .required()
        .messages({
            "string.email": errorMessages.EMAIL_ISSUE[1],
            "string.empty": errorMessages.EMAIL_ISSUE[1],
            "any.required": errorMessages.EMAIL_ISSUE[1],
        }),
    password: Joi.string()
        .pattern(
            /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/
        )
        .required()
        .messages({
            "string.empty": errorMessages.PASSWORD_ISSUE[1],
            "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
            "any.required": errorMessages.PASSWORD_ISSUE[1],
        }),
    phone: Joi.string()
        .min(10)
        .required()
        .messages({
            'string.pattern.base': errorMessages.PHONE_ISSUE[1]
        })
});

exports.changePasswordValidationSchema = Joi.object({
    old_password: Joi.string()
        .required()
        .messages({
            "string.empty": errorMessages.PASSWORD_ISSUE[1],
            "any.required": errorMessages.PASSWORD_ISSUE[1],
        }),
    new_password: Joi.string()
        .pattern(
            /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/
        )
        .required()
        .messages({
            "string.empty": errorMessages.PASSWORD_ISSUE[1],
            "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
            "any.required": errorMessages.PASSWORD_ISSUE[1],
        }),
});

exports.changeUserPasswordValidationSchema = Joi.object({
    new_password: Joi.string()
        .pattern(
            /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/
        )
        .required()
        .messages({
            "string.empty": errorMessages.PASSWORD_ISSUE[1],
            "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
            "any.required": errorMessages.PASSWORD_ISSUE[1],
        }),
});

exports.loginValidationSchema = Joi.object({
    email: Joi.string()
        .email()
        .min(3)
        .max(100)
        .required(),
    password: Joi.string()
        .required(),
    fcmToken: Joi.array()
        .optional(),
});

exports.deleteAuthValidationSchema = Joi.object().keys({
    password: Joi.string()
        .required()
        .messages({
            "string.empty": errorMessages.PASSWORD_ISSUE[1],
            "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
            "any.required": errorMessages.PASSWORD_ISSUE[1],
        }),
});

exports.updateAuthSchema = Joi.object({
    name: Joi.string()
        .min(3)
        .max(255)
        .optional()
        .messages({
            "string.min": errorMessages.NAME_ISSUE[1],
            "string.max": errorMessages.NAME_ISSUE[1],
        }),
    phone: Joi.string()
        .min(10)
        .optional()
        .messages({
            'string.pattern.base': errorMessages.PHONE_ISSUE[1]
        }),
    email: Joi.string()
        .email()
        .optional()
        .messages({
            "string.email": errorMessages.EMAIL_ISSUE[1],
            "string.empty": errorMessages.EMAIL_ISSUE[1],
            "any.required": errorMessages.EMAIL_ISSUE[1],
        }),
}); 

exports.registerUserSchema = Joi.object({
    name: Joi.string()
        .min(3)
        .max(50)
        .required()
        .messages({
            "string.empty": errorMessages.NAME_ISSUE[1],
            "string.min": errorMessages.NAME_ISSUE[1],
            "string.max": errorMessages.NAME_ISSUE[1],
            "any.required": errorMessages.NAME_ISSUE[1],
        }),
    role: Joi.string()
        .invalid("website_staff")
        .required()
        .messages({
            "string.empty": errorMessages.ROLE_ISSUE[1],
            "any.required": errorMessages.ROLE_ISSUE[1],
        }),
    email: Joi.string()
        .email()
        .required()
        .messages({
            "string.email": errorMessages.EMAIL_ISSUE[1],
            "string.empty": errorMessages.EMAIL_ISSUE[1],
            "any.required": errorMessages.EMAIL_ISSUE[1],
        }),
    password: Joi.string()
        .pattern(
            /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/
        )
        .required()
        .messages({
            "string.empty": errorMessages.PASSWORD_ISSUE[1],
            "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
            "any.required": errorMessages.PASSWORD_ISSUE[1],
        }),
    phone: Joi.string()
        .min(10)
        .required()
        .messages({
            'string.pattern.base': errorMessages.PHONE_ISSUE[1]
        })
});

exports.deleteSubUserValidationSchema = Joi.object({
    password: Joi.string()
        .required(),
});