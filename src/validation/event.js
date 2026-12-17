const Joi = require("joi");

exports.createEventSchema = Joi.object({
  organizer: Joi.string()
    .required()
    .messages({
      "string.base": "Organizer must be a string.",
      "string.hex": "Organizer ID must be a valid MongoDB ObjectId.",
      "string.length": "Organizer ID must be 24 characters long.",
      "any.required": "Organizer is required.",
    }),

  name: Joi.string().trim().required().messages({
    "string.empty": "Event name is required.",
    "any.required": "Event name is required.",
  }),

  description: Joi.string().required().messages({
    "string.empty": "Description is required.",
    "any.required": "Description is required.",
  }),

  category: Joi.string().optional(),

  main_image: Joi.string().uri().optional().messages({
    "string.uri": "Main image must be a valid URL.",
  }),

  g_images: Joi.array().items(Joi.string().uri()).optional().messages({
    "string.uri": "Each gallery image must be a valid URL.",
  }),

  venue_name: Joi.string().required().messages({
    "string.empty": "Venue name is required.",
    "any.required": "Venue name is required.",
  }),

  address: Joi.string().required().messages({
    "string.empty": "Address is required.",
    "any.required": "Address is required.",
  }),

  city: Joi.string().optional(),

  state: Joi.string().optional(),

  location_link: Joi.string().uri().optional().messages({
    "string.uri": "Location link must be a valid URL.",
  }),

  start_date: Joi.date().required().messages({
    "date.base": "Start date must be a valid date.",
    "any.required": "Start date is required.",
  }),

  end_date: Joi.date().greater(Joi.ref("start_date")).required().messages({
    "date.base": "End date must be a valid date.",
    "date.greater": "End date must be after start date.",
    "any.required": "End date is required.",
  }),

  booking_start: Joi.date().required().messages({
    "date.base": "Booking start date must be a valid date.",
    "any.required": "Booking start date is required.",
  }),

  booking_end: Joi.date()
    .greater(Joi.ref("booking_start"))
    .required()
    .messages({
      "date.base": "Booking end date must be a valid date.",
      "date.greater": "Booking end date must be after booking start date.",
      "any.required": "Booking end date is required.",
    }),

  status: Joi.string()
    .valid("draft", "published", "cancelled", "completed")
    .optional()
    .messages({
      "any.only":
        "Status must be one of draft, published, cancelled, or completed.",
    }),

  t_c: Joi.string().optional(),
  pincode: Joi.string().required(),
  lat: Joi.string().optional(),
  long: Joi.string().optional(),
});

exports.updateEventSchema = Joi.object({
  organizer: Joi.string()
    .optional()
    .messages({
      "string.base": "Organizer must be a string.",
      "string.hex": "Organizer ID must be a valid MongoDB ObjectId.",
      "string.length": "Organizer ID must be 24 characters long.",
      "any.required": "Organizer is required.",
    }),

  name: Joi.string().trim().optional().messages({
    "string.empty": "Event name is required.",
    "any.required": "Event name is required.",
  }),

  description: Joi.string().optional().messages({
    "string.empty": "Description is required.",
    "any.required": "Description is required.",
  }),

  category: Joi.string().optional(),

  main_image: Joi.string().uri().optional().messages({
    "string.uri": "Main image must be a valid URL.",
  }),

  g_images: Joi.array().items(Joi.string().uri()).optional().messages({
    "string.uri": "Each gallery image must be a valid URL.",
  }),

  venue_name: Joi.string().optional().messages({
    "string.empty": "Venue name is required.",
    "any.required": "Venue name is required.",
  }),

  address: Joi.string().optional().messages({
    "string.empty": "Address is required.",
    "any.required": "Address is required.",
  }),

  city: Joi.string().optional(),

  state: Joi.string().optional(),

  location_link: Joi.string().uri().optional().messages({
    "string.uri": "Location link must be a valid URL.",
  }),

  start_date: Joi.date().optional().messages({
    "date.base": "Start date must be a valid date.",
    "any.required": "Start date is required.",
  }),

  end_date: Joi.date().greater(Joi.ref("start_date")).optional().messages({
    "date.base": "End date must be a valid date.",
    "date.greater": "End date must be after start date.",
    "any.required": "End date is required.",
  }),

  booking_start: Joi.date().optional().messages({
    "date.base": "Booking start date must be a valid date.",
    "any.required": "Booking start date is required.",
  }),

  booking_end: Joi.date()
    .greater(Joi.ref("booking_start"))
    .optional()
    .messages({
      "date.base": "Booking end date must be a valid date.",
      "date.greater": "Booking end date must be after booking start date.",
      "any.required": "Booking end date is required.",
    }),

  status: Joi.string()
    .valid("draft", "published", "cancelled", "completed")
    .optional()
    .messages({
      "any.only":
        "Status must be one of draft, published, cancelled, or completed.",
    }),

  pincode: Joi.string().optional(),
  t_c: Joi.string().optional(),
  lat: Joi.string().optional(),
  long: Joi.string().optional(),
});

exports.deleteEventValidationSchema = Joi.object({
  password: Joi.string()
    .required(),
});

exports.assignEventValidationSchema = Joi.object({
  eventId: Joi.string(),
});