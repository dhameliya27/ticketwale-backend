const Joi = require("joi");
const errorMessages = require("../../common/errorMessage");

exports.registerSchema = Joi.object({
  name: Joi.string().min(3).max(50).required().messages({
    "string.empty": errorMessages.NAME_ISSUE[1],
    "string.min": errorMessages.NAME_ISSUE[1],
    "string.max": errorMessages.NAME_ISSUE[1],
    "any.required": errorMessages.NAME_ISSUE[1],
  }),
  email: Joi.string().email().required().messages({
    "string.email": errorMessages.EMAIL_ISSUE[1],
    "string.empty": errorMessages.EMAIL_ISSUE[1],
    "any.required": errorMessages.EMAIL_ISSUE[1],
  }),
  password: Joi.string()
    .pattern(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/,
    )
    .required()
    .messages({
      "string.empty": errorMessages.PASSWORD_ISSUE[1],
      "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
      "any.required": errorMessages.PASSWORD_ISSUE[1],
    }),
  phone: Joi.string()
    // .pattern(/^[6-9]\d{9}$/)
    .min(10)
    .max(10)
    .required()
    .messages({
      "string.pattern.base": errorMessages.PHONE_ISSUE[1],
    }),
  fcmToken: Joi.string().optional().messages({
    "string..empty": "FCM token issue",
  }),
});

exports.changePasswordValidationSchema = Joi.object().keys({
  password: Joi.string()
    .pattern(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/,
    )
    .required()
    .messages({
      "string.empty": errorMessages.PASSWORD_ISSUE[1],
      "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
      "any.required": errorMessages.PASSWORD_ISSUE[1],
    }),
});

exports.loginValidationSchema = Joi.object({
  phone: Joi.string().required(),
  otp: Joi.string().required(),
  name: Joi.string().optional(),
  fcmToken: Joi.array().optional().messages({
    "string..empty": "FCM token issue",
  }),
});

exports.sentOtpValidationSchema = Joi.object({
  phone: Joi.string().required(),
});

exports.deleteUserValidationSchema = Joi.object().keys({
  password: Joi.string()
    .pattern(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,20}$/,
    )
    .required()
    .messages({
      "string.empty": errorMessages.PASSWORD_ISSUE[1],
      "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
      "any.required": errorMessages.PASSWORD_ISSUE[1],
    }),
});

exports.updateUserSchema = Joi.object({
  name: Joi.string().min(3).max(50).optional().messages({
    "string.min": errorMessages.NAME_ISSUE[1],
    "string.max": errorMessages.NAME_ISSUE[1],
  }),
});
