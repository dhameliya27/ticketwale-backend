const paymentService = require("../services/payment");
const errorMessage = require("../../common/errorMessage");

exports.createPayment = async (req, res) => {
  try {

    const response = await paymentService.createPayment(req.body, req.user);
    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getPayment = async (req, res) => {
  try {
    const response = await paymentService.getPayment(req.params, req.user);

    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getAllPayment = async (req, res) => {
  try {
    const response = await paymentService.getAllPayment(req.query, req.user);

    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.refundPayment = async (req, res) => {
  try {
    const response = await paymentService.refundPayment(req.query, req.user);

    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};