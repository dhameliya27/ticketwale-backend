const Joi = require("joi");
const errorMessages = require("../../common/errorMessage");

const mongoose = require("mongoose");

// Custom ObjectId validator
const objectId = (value, helpers) => {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    return helpers.error("any.invalid");
  }
  return value;
};

exports.createOraganizerSchema = Joi.object({
  name: Joi.string().min(3).required().messages({
    "string.empty": errorMessages.NAME_ISSUE[1],
    "string.min": errorMessages.NAME_ISSUE[1],
    "string.max": errorMessages.NAME_ISSUE[1],
    "any.required": errorMessages.NAME_ISSUE[1],
  }),
  logo: Joi.string().optional().messages({
    "string.empty": errorMessages.IMAGE_ISSUE[1],
    "any.required": errorMessages.IMAGE_ISSUE[1],
  }),
  t_c: Joi.string().trim().optional(),
  notes: Joi.string().trim().optional(),
  contact_person: Joi.string().trim().optional().messages({
    "string.empty": errorMessages.PASSWORD_ISSUE[1],
    "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
    "any.required": errorMessages.PASSWORD_ISSUE[1],
  }),
  contact_phone: Joi.string().min(10).required().messages({
    "string.pattern.base": errorMessages.PHONE_ISSUE[1],
  }),
});

exports.updateOraganizerSchema = Joi.object({
  name: Joi.string().min(3).required().messages({
    "string.empty": errorMessages.NAME_ISSUE[1],
    "string.min": errorMessages.NAME_ISSUE[1],
    "string.max": errorMessages.NAME_ISSUE[1],
    "any.required": errorMessages.NAME_ISSUE[1],
  }),
  logo: Joi.string().optional().messages({
    "string.empty": errorMessages.IMAGE_ISSUE[1],
    "any.required": errorMessages.IMAGE_ISSUE[1],
  }),
  t_c: Joi.string().trim().optional(),
  notes: Joi.string().trim().optional(),
  contact_person: Joi.string().trim().optional().messages({
    "string.empty": errorMessages.PASSWORD_ISSUE[1],
    "string.pattern.base": errorMessages.PASSWORD_ISSUE[1],
    "any.required": errorMessages.PASSWORD_ISSUE[1],
  }),
  contact_phone: Joi.string().min(10).required().messages({
    "string.pattern.base": errorMessages.PHONE_ISSUE[1],
  }),
});

exports.freeTicketSchema = Joi.object({
  authId: Joi.string().trim().custom(objectId).required().messages({
    "any.required": "Org Id is required",
    "string.empty": "Org Id cannot be empty",
    "any.invalid": "Invalid Org Id",
  }),
  eventId: Joi.string().trim().custom(objectId).required().messages({
    "any.required": "eventId is required",
    "string.empty": "eventId cannot be empty",
    "any.invalid": "Invalid eventId",
  }),
  zoneId: Joi.string().trim().custom(objectId).required().messages({
    "any.required": "Zone Id is required",
    "string.empty": "Zone Id cannot be empty",
    "any.invalid": "Invalid Zone Id",
  }),
  person: Joi.number().required().messages({
    "number.empty": "person cannot be empty",
    "any.invalid": "Invalid person value",
  }),
  event_date: Joi.date().required(),
});

exports.transferAdminSchema = Joi.object({
  authId: Joi.string().trim().custom(objectId).required().messages({
    "any.required": "Auth is required",
    "string.empty": "Auth cannot be empty",
    "any.invalid": "Invalid eventId",
  }),
  eventId: Joi.string().trim().custom(objectId).required().messages({
    "any.required": "eventId is required",
    "string.empty": "eventId cannot be empty",
    "any.invalid": "Invalid eventId",
  }),
  zoneId: Joi.string().trim().custom(objectId).required().messages({
    "any.required": "Zone Id is required",
    "string.empty": "Zone Id cannot be empty",
    "any.invalid": "Invalid Zone Id",
  }),
  qty: Joi.number().required().messages({
    "any.required": "Qty is required",
    "number.empty": "Qty cannot be empty",
    "any.invalid": "Invalid Qty",
  })
});
