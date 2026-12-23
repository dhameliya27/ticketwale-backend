const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const Setting = require("../../../model/setting");
const Booking = require("../../../model/booking.model");
const gateway = require("../../../helpers/razorpay");
const commonFunc = require("../../../common/commonFunction");
const { createHash } = require("node:crypto");
const { PromoCode } = require("../models/promoCode");
const redemption = require("./promoRedemptions.services");
const bookingPayments = require("../../services/bookingPayments.services");
const { EVENT_STATUS } = require("../constants/events");
const { queryTimeout } = require("../utils/management");
const { DATABASE } = require("../../../common/errorMessage");
const { Types } = require("mongoose");

const unavailable = { success: false, status: 409, message: "One or more selected tickets are unavailable. Refresh your selection." };
const checkoutUnavailable = "Online payment is unavailable. Your selection has not been reserved.";
const toPaise = value => typeof value === "number" && value >= 0 && Number.isSafeInteger(Math.round(value * 100))
    ? Math.round(value * 100) : null;
const roundPercent = (amount, points) => Number((BigInt(amount) * BigInt(points) + 5000n) / 10000n);

async function calculateDiscount(code, buyer, event, zone, lines, subtotal, now) {
    const codes = await PromoCode.find({ code, deletedAt: null, organizationId: { $in: [event.organizer, null] } })
        .select("+checkoutUses").maxTimeMS(queryTimeout).lean();
    const promo = codes.find(row => String(row.organizationId) === String(event.organizer)) ?? codes.find(row => !row.organizationId);
    if (!promo) return { success: false, status: 400, message: "Promo code not found." };
    if (!promo.isActive) return { success: false, status: 400, message: "This promo code is inactive." };
    if (now < promo.validFrom || now > promo.validUntil) return { success: false, status: 400, message: "This promo code is outside its validity period." };
    if (subtotal < (promo.minSubtotal ?? 0)) return { success: false, status: 400, message: "Minimum ticket subtotal not met." };
    const eligible = lines.filter(line => (!promo.eventId || String(promo.eventId) === String(event._id)) &&
        (!promo.zoneId || String(promo.zoneId) === String(zone._id)) &&
        (!promo.categoryId || String(promo.categoryId) === line.masterCategoryId));
    if (!eligible.length) return { success: false, status: 400, message: "This promo code does not apply to the selected tickets." };
    const { total, personal } = await redemption.usage(promo, buyer);
    if ((promo.maxUses && total >= promo.maxUses) || (promo.maxUsesPerUser && personal >= promo.maxUsesPerUser)) {
        return { success: false, status: 409, message: "This promo code has reached its usage limit." };
    }
    const eligibleSubtotal = eligible.reduce((sum, line) => sum + line.subtotal, 0);
    const value = promo.discountType === "PERCENTAGE" ? roundPercent(eligibleSubtotal, promo.discountValue) : promo.discountValue;
    return { success: true, code: promo.code, discount: Math.min(eligibleSubtotal, value, promo.maxDiscount ?? value),
        reference: { id: promo._id, updatedAt: promo.updatedAt } };
}

async function buildQuote(input, account) {
    try {
        const now = new Date();
        const quantity = input.items.reduce((sum, item) => sum + item.quantity, 0);
        if (quantity >= 30) return { success: false, status: 400, message: "Select at most 29 tickets per booking." };
        const event = await Event.findOne({ _id: input.eventId, status: EVENT_STATUS.PUBLISHED,
            end_date: { $gte: now }, booking_start: { $lte: now }, booking_end: { $gte: now },
        }).select("organizer start_date end_date").maxTimeMS(queryTimeout).lean();
        if (!event) return unavailable;
        const zone = await Zone.collection.findOne({ _id: new Types.ObjectId(input.zoneId), eventId: event._id,
            orgId: event.organizer, status: /^active$/i, isSoldOut: { $ne: true } },
        { projection: { zoneName: 1, availableSeats: 1, ticketCategories: 1 }, maxTimeMS: queryTimeout });
        if (!zone || !Number.isSafeInteger(zone.availableSeats) || zone.availableSeats < quantity) return unavailable;
        const lines = [];
        for (const requested of input.items) {
            const option = zone.ticketCategories?.find(row => String(row._id) === requested.categoryId);
            if (!option?.isActive || !option.isEnabled || !option.bookingStart || !option.bookingEnd ||
                option.bookingStart >= option.bookingEnd || option.bookingStart > now || option.bookingEnd < now ||
                !Number.isSafeInteger(option.availableQuantity) || option.availableQuantity < requested.quantity ||
                !Number.isSafeInteger(option.personsPerTicket) || option.personsPerTicket < 1) return unavailable;
            if (option.isSeasonPass && (!option.seasonPass?.validFrom || !option.seasonPass?.validUntil ||
                option.seasonPass.enabled === false || option.seasonPass.validFrom >= option.seasonPass.validUntil ||
                option.seasonPass.validUntil < now || option.seasonPass.validUntil > event.end_date)) return unavailable;
            const unitPrice = toPaise(option.price);
            if (unitPrice === null || !Number.isSafeInteger(unitPrice * requested.quantity)) return unavailable;
            lines.push({ categoryId: requested.categoryId, masterCategoryId: String(option.masterCategoryId ?? ""),
                name: option.name, quantity: requested.quantity, personsPerTicket: option.personsPerTicket,
                isSeasonPass: option.isSeasonPass === true, scanEnd: option.isSeasonPass ? option.seasonPass.validUntil : event.end_date,
                unitPrice, subtotal: unitPrice * requested.quantity });
        }
        const subtotal = lines.reduce((sum, line) => sum + line.subtotal, 0);
        const persons = lines.reduce((sum, line) => sum + line.quantity * line.personsPerTicket, 0);
        if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(persons)) return unavailable;
        const settings = await Setting.find().select("convenience_fee gst").limit(2).maxTimeMS(queryTimeout).lean();
        const fee = toPaise(settings[0]?.convenience_fee ?? 0);
        const gst = settings[0]?.gst ?? 0;
        if (settings.length > 1 || fee === null || !Number.isFinite(gst) || gst < 0 || gst > 100 ||
            !Number.isSafeInteger(fee * quantity) || !Number.isSafeInteger(subtotal + fee * quantity)) {
            return { success: false, status: 503, message: "Checkout fees could not be verified." };
        }
        const fees = fee * quantity;
        const tax = roundPercent(fees, Math.round(gst * 100));
        const promo = input.promoCode ? await calculateDiscount(input.promoCode, account.id, event, zone, lines, subtotal, now) :
            { success: true, code: null, discount: 0 };
        if (!promo.success) return promo;
        const payable = subtotal + fees + tax - promo.discount;
        if (!Number.isSafeInteger(payable)) return unavailable;
        const canPay = gateway.checkoutConfigured() && payable >= 100;
        return { success: true, status: 200, event, promo: promo.reference, lines, fee, data: {
            currency: "INR", subtotal, discount: promo.discount, fees, tax, payable,
            promoCode: promo.code, quantity, persons, quotedAt: now, eventId: input.eventId, zoneId: input.zoneId, zoneName: zone.zoneName,
            customer: { name: account.name, email: account.email, phone: account.phone },
            lines: lines.map(({ masterCategoryId, isSeasonPass, scanEnd, ...line }) => line),
            canPay, paymentMessage: canPay ? null : payable < 100 ? "The online payment minimum is ₹1." : checkoutUnavailable } };
    } catch {
        return { success: false, status: DATABASE[0], message: DATABASE[1] };
    }
}

exports.getQuote = async (input, account) => {
    const { event, promo, lines, fee, ...result } = await buildQuote(input, account);
    return result;
};

exports.createOrder = async (input, account) => {
    if (!gateway.checkoutConfigured()) return { success: false, status: 503, code: "PAYMENT_UNAVAILABLE", message: checkoutUnavailable };
    const buyer = new Types.ObjectId(account.id);
    // This ID correlates retries with an owned MongoDB record. It is never used as an authentication token.
    const attemptId = new Types.ObjectId(createHash("sha256").update(account.id + ":" + input.attempt).digest("hex").slice(0, 24));
    const requestKey = JSON.stringify([input.attempt, input.eventId, input.zoneId, input.promoCode ?? null, input.expectedAmount,
        input.items.map(item => [item.categoryId, item.quantity]).sort()]);
    const options = { amount: input.expectedAmount, channel: "website", attemptId, requestKey };
    const existing = await Booking.exists({ _id: attemptId });
    let details = { buyer };
    if (!existing) {
        const quote = await buildQuote(input, account);
        if (!quote.success) return quote;
        const { data, event } = quote;
        if (!data.canPay || data.payable !== input.expectedAmount) {
            return { success: false, status: 409, message: "The checkout total changed. Refresh your quote before continuing." };
        }
        options.promo = quote.promo;
        details = { buyer, booking_code: await commonFunc.uniqueNumber("booking"),
            event: event._id, organizer: event.organizer, zone: input.zoneId, eventDate: event.start_date,
            subtotal: data.subtotal / 100, discount: data.discount / 100, convenienceFee: data.fees / 100,
            tax: data.tax / 100, totalAmount: data.payable / 100,
            zoneCategory: quote.lines.map(line => ({
                id: line.categoryId, name: line.name, price: line.unitPrice / 100, quantity: line.quantity,
                personsPerTicket: line.personsPerTicket, isSeasonPass: line.isSeasonPass, scanEnd: line.scanEnd,
                convenience_fee: quote.fee * line.quantity / 100, total: line.subtotal / 100,
            })),
        };
    }
    const result = await bookingPayments.startOrder(details, options);
    if (!result.success) return result;
    const { booking } = result;
    return { success: true, status: result.status, data: {
        bookingId: String(booking._id), orderId: booking.orderId, amount: booking.checkout.amount, currency: "INR",
        keyId: process.env.RAZORPAY_KEY_ID, expiresAt: booking.expiresAt, paid: booking.paymentStatus === "paid",
    } };
};

exports.verifyPayment = async (input, account) => {
    const booking = await Booking.findOne({ _id: input.bookingId, buyer: account.id, orderId: input.orderId,
        "checkout.channel": "website" }).select("+checkout").lean();
    if (!booking) return { success: false, status: 404, message: "Booking not found." };
    if (!process.env.RAZORPAY_KEY_SECRET) return { success: false, status: 503, message: checkoutUnavailable };
    if (!gateway.verifyBookingPayment(booking.orderId, input.paymentId, input.signature)) {
        return { success: false, status: 400, message: "Invalid payment signature." };
    }
    const result = await bookingPayments.processPayment(input.orderId, input.paymentId, booking);
    return { ...result, data: { bookingId: input.bookingId, confirmed: result.success, message: result.message } };
};
