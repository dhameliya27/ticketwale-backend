const Razorpay = require("razorpay");
const { createHmac, timingSafeEqual } = require("node:crypto");
const { validatePaymentVerification } = require("razorpay/dist/utils/razorpay-utils");
const mongoose = require("mongoose");
const commonFunc = require("../common/commonFunction");
const Booking = require("../model/booking.model");

const client = () =>
  new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });

const razorpayHelper = {
  checkoutConfigured: () =>
    Boolean(
      process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_WEBHOOK_SECRET &&
      process.env.SECRET_KEY,
    ),
  createBookingOrder: ({ amount, receipt, userId }) =>
    client().orders.create({
      amount,
      currency: "INR",
      receipt,
      notes: { userId: String(userId) },
    }),
  fetchBookingOrder: (orderId) => client().orders.fetch(orderId),
  fetchBookingPayment: (paymentId) => client().payments.fetch(paymentId),
  verifyBookingPayment: (order_id, payment_id, signature) =>
    validatePaymentVerification(
      { order_id, payment_id },
      signature,
      process.env.RAZORPAY_KEY_SECRET,
    ),
  verifyBookingWebhook: (body, signature) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret || !Buffer.isBuffer(body) || !/^[a-f0-9]{64}$/i.test(signature ?? "")) return false;
    const expected = createHmac("sha256", secret).update(body).digest();
    return timingSafeEqual(expected, Buffer.from(signature, "hex"));
  },
  createOrder: async (data) => {
    try {
      const createPayment = await client().orders.create({
        amount: data?.amount * 100,
        currency: "INR",
        receipt: data?.bookId,
        notes: {
          userId: data?.userId,
        },
      });

      return createPayment;
    } catch (error) {
      console.log(error.response?.data || "Something went wrong");
      return error.response?.data || "Something went wrong";
    }
  },
  refundPayment: async (paymentId) => {
    try {
      const razorpayApi = client();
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

      console.log(
        ":::TEST>>>>>>",
        await razorpayApi.payments.refund(payment.id, {
          amount: payment.amount,
          speed: "optimum",
        }),
      );

      const refund = await razorpayApi.payments.refund(payment.id, {
        amount: payment.amount,
      });

      await razorpayApi.payments.refund(payment.id);

      console.log("::refund::", refund);

      return refund;
    } catch (error) {
      console.log("::error-->>>", error);
      console.log(
        error?.error?.description ||
          error?.response?.data?.error?.description ||
          error?.message ||
          "Refund failed",
      );
      return error.response?.data || "Something went wrong";
    }
  },
};

module.exports = razorpayHelper;
