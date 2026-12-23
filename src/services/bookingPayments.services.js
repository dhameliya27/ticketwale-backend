const { Types } = require("mongoose");
const Booking = require("../../model/booking.model");
const Payment = require("../../model/payment.model");
const Ticket = require("../../model/ticket.model");
const Event = require("../../model/event.model");
const User = require("../../model/user.model");
const Zone = require("../../model/zone.model");
const gateway = require("../../helpers/razorpay");
const commonFunc = require("../../common/commonFunction");
const inventory = require("./bookingInventory.services");
const promo = require("../v1/services/promoRedemptions.services");
const delivery = require("../v1/utils/websiteDelivery");

const { writeConcern } = inventory;
const reservationMs = 20 * 60 * 1000;
const orderUnavailable = {
  success: false,
  status: 503,
  message: "Online payment is temporarily unavailable.",
};
const state = (success, status, message) => ({ success, status, message });
const bookingById = (id) => Booking.findById(id).select("+checkout").lean();
const bookingUpdate = (filter, values) =>
  Booking.updateOne(filter, { $set: values }, { writeConcern });

async function release(booking, paymentStatus) {
  const movement = await inventory.move(booking, "release");
  if (movement === "sold") return;
  if (
    movement === "unavailable" &&
    !(await Zone.exists({ _id: booking.zone, eventId: booking.event }))
  ) {
    throw new Error("Reservation Zone was removed.");
  }
  if (movement === "unavailable")
    throw new Error("Reservation counters need reconciliation.");
  await promo.move(booking, "released");
  await bookingUpdate(
    { _id: booking._id, paymentStatus: "initialisation" },
    {
      paymentStatus,
      "checkout.phase": paymentStatus,
    },
  );
}

exports.startOrder = async (details, options) => {
  if (!gateway.checkoutConfigured()) return orderUnavailable;
  const { amount, channel, attemptId, requestKey, promo: discount } = options;
  if (!Number.isSafeInteger(amount) || amount < 100)
    return state(false, 400, "The payment amount must be at least ₹1.");
  const id = attemptId ?? new Types.ObjectId();
  let booking = attemptId ? await bookingById(id) : null;
  if (!booking) {
    try {
      const [created] = await Booking.create(
        [
          {
            ...details,
            _id: id,
            expiresAt: new Date(Date.now() + reservationMs),
            paymentStatus: "initialisation",
            bookingStatus: "create",
            checkout: {
              version: 1,
              phase: "preparing",
              channel,
              requestKey,
              amount,
              currency: "INR",
              promo: discount,
              ticketIds: details.zoneCategory.map(() => new Types.ObjectId()),
            },
          },
        ],
        { writeConcern },
      );
      booking = created.toObject();
    } catch (error) {
      if (!attemptId || error.code !== 11000) throw error;
      booking = await bookingById(id);
    }
    if (
      booking?.checkout?.requestKey === requestKey &&
      booking?.checkout?.phase === "preparing" &&
      String(booking.buyer) === String(details.buyer)
    ) {
      const claim = await bookingUpdate(
        {
          _id: id,
          "checkout.phase": "preparing",
          "checkout.started": { $exists: false },
        },
        { "checkout.started": new Date() },
      );
      if (claim.modifiedCount) {
        if (!(await promo.move(booking, "reserved"))) {
          await release(booking, "failed");
          return state(false, 409, "This promo code is no longer available.");
        }
        if ((await inventory.move(booking, "hold")) !== "held") {
          await release(booking, "failed");
          return state(
            false,
            409,
            "One or more selected tickets are unavailable.",
          );
        }
        const opening = await bookingUpdate(
          {
            _id: id,
            "checkout.phase": "preparing",
            paymentStatus: "initialisation",
            $expr: { $lt: ["$$NOW", "$expiresAt"] },
          },
          { "checkout.phase": "orderCreating" },
        );
        if (!opening.modifiedCount)
          return state(false, 409, "The inventory reservation expired.");
        // An ambiguous provider error leaves the receipt and hold for reconciliation. Never create a second order for it.
        try {
          const order = await gateway.createBookingOrder({
            amount,
            receipt: booking.booking_code,
            userId: booking.buyer,
          });
          if (
            !order?.id ||
            order.receipt !== booking.booking_code ||
            order.amount !== amount ||
            order.currency !== "INR"
          )
            return orderUnavailable;
          await bookingUpdate(
            {
              _id: id,
              "checkout.phase": "orderCreating",
              paymentStatus: "initialisation",
              expiresAt: { $gt: new Date() },
              orderId: { $exists: false },
            },
            { orderId: order.id, "checkout.phase": "payable" },
          );
        } catch {
          return orderUnavailable;
        }
        booking = await bookingById(id);
      }
    }
  }
  if (
    !booking ||
    !booking.checkout ||
    String(booking.buyer) !== String(details.buyer) ||
    booking.checkout.requestKey !== requestKey ||
    booking.checkout.channel !== channel
  ) {
    return state(
      false,
      409,
      "The payment attempt does not match this checkout.",
    );
  }
  if (booking.paymentStatus === "paid")
    return { ...state(true, 200, "Booking confirmed."), booking };
  if (
    booking.checkout.phase !== "payable" ||
    booking.paymentStatus !== "initialisation" ||
    !booking.orderId ||
    booking.expiresAt <= new Date()
  ) {
    return state(
      false,
      409,
      "This payment attempt is unavailable. Check My Bookings before starting again.",
    );
  }
  return { ...state(true, 201, "Booking created successfully."), booking };
};

async function notifyBuyer(booking) {
  if (booking.checkout.channel !== "website") return;
  const claim = await bookingUpdate(
    {
      _id: booking._id,
      paymentStatus: "paid",
      "checkout.email": { $exists: false },
    },
    { "checkout.email": "sending" },
  );
  if (!claim.modifiedCount) return;
  try {
    const [user, event] = await Promise.all([
      User.findById(booking.buyer).select("email").lean(),
      Event.findById(booking.event).select("name").lean(),
    ]);
    const result = await delivery.sendBookingConfirmation({
      email: user?.email,
      reference: booking.booking_code,
      eventName: event?.name,
    });
    await bookingUpdate(
      { _id: booking._id, "checkout.email": "sending" },
      { "checkout.email": result.status },
    );
  } catch {
    await bookingUpdate(
      { _id: booking._id, "checkout.email": "sending" },
      { "checkout.email": "failed" },
    ).catch(() => {});
  }
}

async function fulfill(booking) {
  const movement = await inventory.move(booking, "sell");
  if (movement !== "sold") {
    if (movement !== "unavailable") await release(booking, "expired");
    await bookingUpdate(
      { _id: booking._id, paymentStatus: "processing" },
      {
        paymentStatus: "reconciliation_required",
        "checkout.phase": "reconciliation",
        "checkout.reconciliation":
          movement === "unavailable"
            ? "inventory_requires_review"
            : "captured_without_active_reservation",
      },
    );
    return state(
      false,
      409,
      "Payment was captured. Ticketwale must reconcile this booking before tickets can be issued.",
    );
  }
  if (!(await promo.move(booking, "completed"))) {
    await bookingUpdate(
      { _id: booking._id, paymentStatus: "processing" },
      {
        paymentStatus: "reconciliation_required",
        "checkout.phase": "reconciliation",
        "checkout.reconciliation": "promo_reservation_missing",
      },
    );
    return state(
      false,
      409,
      "Payment was captured. Ticketwale must reconcile this booking before tickets can be issued.",
    );
  }
  await promo.record(booking, "completed");

  const [event, zone, user] = await Promise.all([
    Event.findById(booking.event).lean(),
    Zone.findById(booking.zone).lean(),
    User.findById(booking.buyer).lean(),
  ]);
  if (!event || !zone || !user) {
    await bookingUpdate(
      { _id: booking._id, paymentStatus: "processing" },
      {
        paymentStatus: "reconciliation_required",
        "checkout.phase": "reconciliation",
        "checkout.reconciliation": "missing_booking_relationship",
      },
    );
    return state(
      false,
      409,
      "Payment was captured. Ticketwale must reconcile this booking before tickets can be issued.",
    );
  }
  for (const [index, line] of booking.zoneCategory.entries()) {
    const _id = booking.checkout.ticketIds[index];
    if (await Ticket.exists({ _id, bookId: booking._id })) continue;
    const person = line.quantity * (line.personsPerTicket ?? 1);
    const ticket = {
      _id,
      bookId: booking._id,
      authId: booking.buyer,
      organizer: booking.organizer,
      eventId: booking.event,
      zoneId: booking.zone,
      zoneCateId: new Types.ObjectId(line.id),
      orderId: booking.orderId,
      paymentId: booking.paymentId,
      status: "create",
      ticket_number: await commonFunc.uniqueNumber("ticket"),
      person,
      avalable_ticket: person,
      isSeason: line.isSeasonPass === true,
      date: booking.eventDate,
      scan_end_date: line.scanEnd ?? event.end_date,
    };
    const qrPayload = await commonFunc.encrypt(
      JSON.stringify({
        ...ticket,
        authName: user.name,
        authPhone: user.phone,
        eventName: event.name,
        zoneName: zone.zoneName,
        zoneCateName:
          line.name ??
          zone.ticketCategories.find(
            (item) => String(item._id) === String(line.id),
          )?.name ??
          "",
      }),
    );
    await Ticket.updateOne(
      { _id, bookId: booking._id },
      { $setOnInsert: { ...ticket, qrPayload } },
      { upsert: true, writeConcern },
    ).catch(async (error) => {
      if (
        error.code !== 11000 ||
        !(await Ticket.exists({ _id, bookId: booking._id }))
      )
        throw error;
    });
  }
  await Payment.updateOne(
    { _id: booking._id, booking: booking._id },
    {
      $setOnInsert: {
        paymentNumber: "RP-" + booking.booking_code,
        buyer: booking.buyer,
        organizer: booking.organizer,
        event: booking.event,
        amount: booking.subtotal,
        convenienceFee: booking.convenienceFee,
        tax: booking.tax,
        discount: booking.discount,
        totalAmount: booking.totalAmount,
        currency: "INR",
        gateway: "razorpay",
        orderId: booking.orderId,
        paymentId: booking.paymentId,
        method: booking.checkout.capture.method,
        paidAt: booking.checkout.capture.verifiedAt,
        status: "paid",
      },
    },
    { upsert: true, writeConcern },
  ).catch(async (error) => {
    if (
      error.code !== 11000 ||
      !(await Payment.exists({ _id: booking._id, booking: booking._id }))
    )
      throw error;
  });
  await bookingUpdate(
    {
      _id: booking._id,
      paymentStatus: "processing",
      paymentId: booking.paymentId,
    },
    {
      paymentStatus: "paid",
      ticketProcessingStatus: "completed",
      "checkout.phase": "confirmed",
    },
  );
  await notifyBuyer(booking);
  return state(true, 200, "Booking confirmed.");
}

exports.processPayment = async (orderId, paymentId, ownedBooking) => {
  const [order, payment] = await Promise.all([
    gateway.fetchBookingOrder(orderId),
    gateway.fetchBookingPayment(paymentId),
  ]);
  if (
    order?.id !== orderId ||
    payment?.id !== paymentId ||
    payment.order_id !== orderId
  ) {
    return state(false, 400, "Payment does not match the order.");
  }
  let booking =
    ownedBooking ??
    (await Booking.findOne({ orderId, booking_code: order.receipt })
      .select("+checkout")
      .lean());
  if (!booking && order.receipt) {
    booking = await Booking.findOne({
      booking_code: order.receipt,
      orderId: { $exists: false },
      "checkout.started": { $exists: true },
      "checkout.phase": { $in: ["orderCreating", "expired"] },
    })
      .select("+checkout")
      .lean();
  }
  if (!booking) return state(false, 503, "Booking not found.");
  if (
    (booking.orderId && booking.orderId !== orderId) ||
    order.receipt !== booking.booking_code
  ) {
    return state(false, 400, "Payment does not match the booking.");
  }
  if (
    payment.status !== "captured" ||
    payment.captured !== true ||
    order.status !== "paid"
  ) {
    return state(
      false,
      202,
      "Payment has not been captured. Check your booking for updates.",
    );
  }
  const expected =
    booking.checkout?.amount ?? Math.round(booking.totalAmount * 100);
  if (
    payment.amount !== expected ||
    order.amount !== expected ||
    order.amount_paid !== expected ||
    payment.currency !== "INR" ||
    order.currency !== "INR" ||
    Number(payment.amount_refunded ?? 0) > 0
  ) {
    await bookingUpdate(
      {
        _id: booking._id,
        paymentStatus: { $ne: "paid" },
        "checkout.paymentReview": { $exists: false },
      },
      {
        "checkout.paymentReview": {
          reason: "captured_amount_currency_or_refund_mismatch",
          orderId,
          paymentId,
          amount: payment.amount,
          currency: payment.currency,
          checkedAt: new Date(),
        },
      },
    );
    return state(
      false,
      409,
      "Captured payment amount or currency could not be verified.",
    );
  }
  if (booking.paymentStatus === "paid")
    return booking.paymentId === paymentId
      ? state(true, 200, "Already processed")
      : state(false, 409, "This booking has a different recorded payment.");
  const capture = {
    amount: payment.amount,
    currency: payment.currency,
    method:
      typeof payment.method === "string"
        ? payment.method.slice(0, 32)
        : undefined,
    verifiedAt: new Date(),
  };
  if (booking.checkout?.version !== 1) {
    await bookingUpdate(
      {
        _id: booking._id,
        paymentStatus: { $ne: "paid" },
        "checkout.reconciliation": { $exists: false },
      },
      {
        "checkout.reconciliation": "historical_hold_unverified",
        "checkout.capture": { ...capture, orderId, paymentId },
      },
    );
    return state(
      false,
      409,
      "Captured payment requires reconciliation for a historical reservation.",
    );
  }
  await bookingUpdate(
    {
      _id: booking._id,
      paymentStatus: { $in: ["initialisation", "expired", "failed"] },
      $and: [
        { $or: [{ paymentId: { $exists: false } }, { paymentId }] },
        { $or: [{ orderId: { $exists: false } }, { orderId }] },
      ],
    },
    {
      orderId,
      paymentId,
      paymentStatus: "processing",
      "checkout.capture": capture,
      "checkout.phase": "captured",
    },
  );
  booking = await bookingById(booking._id);
  if (booking.paymentId !== paymentId)
    return state(false, 409, "This booking has a different recorded payment.");
  if (booking.paymentStatus === "paid")
    return state(true, 200, "Already processed");
  if (booking.paymentStatus !== "processing")
    return state(false, 409, "Payment requires reconciliation.");
  return fulfill(booking);
};

exports.expireBooking = async (id) => {
  const booking = await bookingById(id);
  if (
    booking?.checkout?.version === 1 &&
    booking.paymentStatus === "initialisation" &&
    booking.expiresAt <= new Date()
  ) {
    await release(booking, "expired");
  }
};

exports.recoverBookings = async () => {
  const cutoff = new Date();
  const [expired, captured, undelivered] = await Promise.all([
    Booking.find({
      "checkout.version": 1,
      paymentStatus: "initialisation",
      expiresAt: { $lte: cutoff },
    })
      .sort("expiresAt")
      .limit(100)
      .select("+checkout")
      .lean(),
    Booking.find({
      "checkout.version": 1,
      paymentStatus: "processing",
      "checkout.capture": { $exists: true },
    })
      .sort("updatedAt")
      .limit(100)
      .select("+checkout")
      .lean(),
    Booking.find({
      "checkout.version": 1,
      "checkout.channel": "website",
      paymentStatus: "paid",
      "checkout.email": { $exists: false },
    })
      .limit(100)
      .select("+checkout")
      .lean(),
  ]);
  for (const booking of expired)
    await release(booking, "expired").catch(() => {
      console.error(
        "Could not release booking reservation",
        String(booking._id),
      );
    });
  for (const booking of captured)
    await fulfill(booking).catch(() => {
      console.error("Could not resume captured booking", String(booking._id));
    });
  for (const booking of undelivered)
    await notifyBuyer(booking).catch(() => {
      console.error("Could not claim booking email", String(booking._id));
    });
};
