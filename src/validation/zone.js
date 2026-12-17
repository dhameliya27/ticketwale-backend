const Joi = require("joi");
const mongoose = require("mongoose");

// Custom ObjectId validator
const objectId = (value, helpers) => {
    if (!mongoose.Types.ObjectId.isValid(value)) {
        return helpers.error("any.invalid");
    }
    return value;
};


exports.createZoneSchema = Joi.object({
    eventId: Joi.string()
        .trim()
        .custom(objectId)
        .required()
        .messages({
            "any.required": "eventId is required",
            "string.empty": "eventId cannot be empty",
            "any.invalid": "Invalid eventId",
        }),
    zoneName: Joi.string()
        .trim()
        .min(2)
        .max(100)
        .required()
        .messages({
            "any.required": "zoneName is required",
            "string.empty": "zoneName cannot be empty",
            "string.min": "zoneName must contain at least 2 characters",
            "string.max": "zoneName cannot exceed 100 characters",
        }),
    main_image: Joi.string()
        .trim()
        .uri()
        .allow(null, "")
        .default(null),

    g_images: Joi.array()
        .items(
            Joi.string()
                .trim()
                .uri()
        )
        .default([]),
    description: Joi.string()
        .trim()
        .max(1000)
        .allow(null, "")
        .default(""),
    price: Joi.number()
        .min(0)
        .precision(2)
        .optional()
        .messages({
            "any.required": "price is required",
            "number.base": "price must be a number",
            "number.min": "price cannot be negative",
        }),
    totalCapacity: Joi.number()
        .integer()
        .min(1)
        .optional()
        .messages({
            "any.required": "totalCapacity is required",
            "number.base": "totalCapacity must be a number",
            "number.integer": "totalCapacity must be an integer",
            "number.min": "totalCapacity must be at least 1",
        }),
    ticketCategories: Joi.array()
        .items()
        .optional()
        .messages({
            "any.required": "ticketCategories is required",
            "array.min": "At least one ticket category is required",
        }),
    status: Joi.string()
        .valid(
            "ACTIVE",
            "INACTIVE",
            "SOLD_OUT",
            "DRAFT"
        )
        .default("ACTIVE"),
})


exports.updateZoneSchema = Joi.object({
    zoneName: Joi.string()
        .trim()
        .min(2)
        .max(100)
        .optional()
        .messages({
            "any.required": "zoneName is required",
            "string.empty": "zoneName cannot be empty",
            "string.min": "zoneName must contain at least 2 characters",
            "string.max": "zoneName cannot exceed 100 characters",
        }),
    main_image: Joi.string()
        .trim()
        .uri()
        .allow(null, "")
        .default(null),

    g_images: Joi.array()
        .items(
            Joi.string()
                .trim()
                .uri()
        )
        .default([]),
    description: Joi.string()
        .trim()
        .max(1000)
        .allow(null, "")
        .default(""),
    price: Joi.number()
        .min(0)
        .precision(2)
        .optional()
        .messages({
            "any.required": "price is required",
            "number.base": "price must be a number",
            "number.min": "price cannot be negative",
        }),
    totalCapacity: Joi.number()
        .integer()
        .min(1)
        .optional()
        .messages({
            "any.required": "totalCapacity is required",
            "number.base": "totalCapacity must be a number",
            "number.integer": "totalCapacity must be an integer",
            "number.min": "totalCapacity must be at least 1",
        }),
    ticketCategories: Joi.array()
        .items()
        .optional()
        .messages({
            "any.required": "ticketCategories is required",
            "array.min": "At least one ticket category is required",
        }),
    status: Joi.string()
        .valid(
            "ACTIVE",
            "INACTIVE",
            "SOLD_OUT",
            "DRAFT"
        )
        .default("ACTIVE"),
});

exports.deleteZoneValidationSchema = Joi.object({
    password: Joi.string()
        .required(),
});