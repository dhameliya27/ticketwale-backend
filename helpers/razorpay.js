const Razorpay = require("razorpay");
const mongoose = require("mongoose");
const commonFunc = require("../common/commonFunction");
const Booking = require("../model/booking.model");

const razorpayApi = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const razorpayHelper = {
  createOrder: async (data) => {
    try {
      const createPayment = await razorpayApi.orders.create({
        amount: data?.amount * 100,
        currency: "INR",
        receipt: data?.bookId,
        notes: {
          userId: data?.userId
        }
      });

      return createPayment;
    } catch (error) {
      console.log(
        error.response?.data || "Something went wrong"
      );
      return error.response?.data || "Something went wrong"
    }
  },
  refundPayment: async (paymentId) => {
    try {
      const payment = await razorpayApi.payments.fetch(paymentId);

      console.log("::payment::", {
        id: payment.id,
        amount: payment.amount,
        status: payment.status,
        amount_refunded: payment.amount_refunded,
      });

      if (payment.status !== "captured") {
        throw new Error(`Payment is not captured. Status: ${payment.status}`);
      }

      console.log(":::TEST>>>>>>", await razorpayApi.payments.refund(payment.id, {
        amount: payment.amount,
        speed: "optimum",
      }))

      const refund = await razorpayApi.payments.refund(payment.id, {
        amount: payment.amount,
      });

      await razorpayApi.payments.refund(payment.id)

      console.log("::refund::", refund);

      return refund;
    } catch (error) {
      console.log("::error-->>>", error)
      console.log(
        error?.error?.description ||
        error?.response?.data?.error?.description ||
        error?.message ||
        "Refund failed",
      );
      return error.response?.data || "Something went wrong"
    }
  }
}

module.exports = razorpayHelper