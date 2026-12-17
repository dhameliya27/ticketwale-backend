const Joi = require("joi");
const mongoose = require("mongoose");
const errorMessages = require("../../common/errorMessage");

// Custom ObjectId validator
const objectId = (value, helpers) => {
    if (!mongoose.Types.ObjectId.isValid(value)) {
        return helpers.error("any.invalid");
    }
    return value;
};


exports.createPaymentSchema = Joi.object({
    eventId: Joi.string()
        .custom(objectId)
        .required()
        .messages({
            "any.invalid": "Invalid Event Id",
        }),
    zoneId: Joi.string()
        .custom(objectId)
        .required()
        .messages({
            "any.invalid": "Invalid Zone Id",
        }),
    bookingSource: Joi.string()
        .required()
        .messages({
            "any.invalid": "Invalid Booking Source",
        }),
    date: Joi.date()
        .required()
        .messages({
            "any.invalid": "Invalid Booking Source",
        }),
    category: Joi.array()
        .items(
            Joi.object({
                id: Joi.string()
                    .custom(objectId)
                    .required()
                    .messages({
                        "any.invalid": "Invalid Category Id",
                        "any.required": "Category Id is required",
                        "string.empty": "Category Id is required",
                    }),

                quantity: Joi.number()
                    .integer()
                    .min(1)
                    .required()
                    .messages({
                        "number.base": "Category quantity must be a number",
                        "number.integer": "Category quantity must be an integer",
                        "number.min": "Category quantity must be at least 1",
                        "any.required": "Category quantity is required",
                    }),
            })
        )
        .min(1)
        .required()
        .messages({
            "array.base": "Category must be an array",
            "array.min": "At least one category is required",
            "any.required": "Category is required",
        }),
});