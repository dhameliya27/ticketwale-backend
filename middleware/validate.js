const validate = (schema) => {
  return (req, res, next) => {
    const { error } = schema.validate(req.body, {
      abortEarly: false,
      allowUnknown: false,
      // stripUnknown: true,
    });

    if (error) {
      return res.status(400).json({
        status: 400,
        message: error?.details[0]?.message,
        // message: "Validation failed",
        // errors: error.details.map((err) => ({
        //   field: err.path.join("."),
        //   message: err.message,
        // })),
      });
    }

    next();
  };
};

module.exports = validate;