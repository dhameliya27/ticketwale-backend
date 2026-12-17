const Joi = require("joi");
const mongoose = require("mongoose");

// Custom ObjectId validator
const objectId = (value, helpers) => {
    if (!mongoose.Types.ObjectId.isValid(value)) {
        return helpers.error("any.invalid");
    }
    return value;
};

exports.splitTicketSchema = Joi.object({
    qty: Joi.number()
        .required()
        .messages({
            "any.invalid": "Invalid Qty number",
        }),
    phone: Joi.string()
        .min(10)
        .required()
        .messages({
            "any.invalid": "Invalid Phone Number",
        }),
    name: Joi.string()
        .messages({
            "any.invalid": "Invalid Name",
        }),
});

exports.revertSplitTicketSchema = Joi.object({
    qty: Joi.number()
        .required()
        .messages({
            "any.invalid": "Invalid Qty number",
        }),
    ticketId: Joi.string()
        .custom(objectId)
        .required()
        .messages({
            "any.invalid": "Invalid Ticket Id",
        }),
});