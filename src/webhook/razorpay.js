const Booking = require("../../model/booking.model");
const Event = require("../../model/event.model");
const Zone = require("../../model/zone.model");
const Ticket = require("../../model/ticket.model");
const commonFunc = require("../../common/commonFunction");
const jwtHelper = require("../../helpers/jwt.helper");
const mongoose = require("mongoose");
const User = require("../../model/user.model");

exports.webhook = async (req, res) => {
    const body = req.body;
    const eventName = body?.event;
    const payment = body?.payload?.payment?.entity;

    if (!["order.paid", "payment.failed"].includes(eventName)) {
        return res.status(200).json({ success: true });
    }

    const orderId = payment?.order_id;
    const paymentId = payment?.id;

    if (!orderId || !paymentId) {
        return res.status(400).json({
            success: false,
            message: "Missing order/payment ID",
        });
    }
    try {

        const booking = await Booking.findOne({ orderId }).lean();

        if (!booking) {
            // Retry may be useful if the booking has not yet replicated
            // or become visible. Investigate before acknowledging permanently.
            return res.status(500).json({
                success: false,
                message: "Booking not found",
            });
        }

        if (eventName === "payment.failed") {
            // A failed attempt does not necessarily mean the order
            // has failed. Do not release inventory here blindly.
            return res.status(200).json({ success: true });
        }

        if (booking.paymentStatus === "paid") {
            return res.status(200).json({
                success: true,
                message: "Already processed",
            });
        }
        // Atomic claim prevents two workers from normally processing
        // the same pending booking at the same time.
        const claimed = await Booking.findOneAndUpdate(
            {
                _id: booking._id,
                paymentStatus: "initialisation",
            },
            {
                $set: {
                    paymentStatus: "processing",
                    paymentId,
                },
            },
            { new: true }
        );

        if (!claimed) {
            const latest = await Booking.findById(booking._id).lean();

            if (latest?.paymentStatus === "paid") {
                return res.status(200).json({ success: true });
            }

            // Do not silently acknowledge an unfinished booking.
            // A recovery worker must handle stale processing bookings.
            return res.status(500).json({
                success: false,
                message: "Booking is being processed; retry required",
            });
        }

        const event = await Event.findById(booking.event).lean();

        if (!event) {
            throw new Error("Event not found");
        }

        const findUser = await User.findById(booking.buyer)

        const zoneDetails = await Zone.findById(booking.zone);

        const categories = booking.zoneCategory || [];

        if (!categories.length) {
            throw new Error("No ticket categories found");
        }
        const merged = new Map();

        for (const category of categories) {
            const id = String(category.id);
            const quantity = Number(category.quantity);

            if (!Number.isSafeInteger(quantity) || quantity <= 0) {
                throw new Error("Invalid ticket quantity");
            }

            merged.set(
                id,
                (merged.get(id) || 0) + quantity
            );
        }

        for (const [categoryId, quantity] of merged.entries()) {
            const result = await Zone.updateOne(
                {
                    _id: booking.zone,
                    eventId: booking.event,
                    ticketCategories: {
                        $elemMatch: {
                            _id: new mongoose.Types.ObjectId(categoryId),
                            availableQuantity: { $gte: quantity },
                            holdQuantity: { $gte: quantity },
                        },
                    },
                },
                {
                    $inc: {
                        "ticketCategories.$.availableQuantity": -quantity,
                        "ticketCategories.$.holdQuantity": -quantity,
                        availableSeats: -quantity,
                        holdQuantity: -quantity,
                        soldSeats: quantity,
                    },
                }
            );

            if (result.modifiedCount === 0) {
                const zone = await Zone.findById(booking.zone).lean();
            }
        }
        const ticketOperations = [];

        for (const [categoryId, quantity] of merged.entries()) {
            const ticketNumber =
                await commonFunc.uniqueNumber("ticket");

            const findZoneCateName = zoneDetails.ticketCategories.find((v) => v._id.toString() == categoryId)["name"] || ""

            const tObj = {
                ticket_number: ticketNumber,
                authId: booking.buyer,
                authName: findUser.name,
                authPhone: findUser.phone,
                organizer: booking.organizer,
                eventId: booking.event,
                eventName: event.name,
                zoneId: booking.zone,
                zoneName: zoneDetails.zoneName,
                zoneCateId: new mongoose.Types.ObjectId(categoryId),
                zoneCateName: findZoneCateName,
                orderId,
                paymentId,
                person: quantity,
                avalable_ticket: quantity,
                status: "create",
                bookId: booking._id,
                scan_end_date: event.end_date,
            }
            const qrPayload = await commonFunc.encrypt(JSON.stringify(tObj));
            ticketOperations.push({
                updateOne: {
                    filter: {
                        bookId: booking._id,
                        zoneCateId: new mongoose.Types.ObjectId(categoryId),
                    },
                    update: {
                        $setOnInsert: {
                            ...tObj,
                            qrPayload: qrPayload,
                        },
                    },
                    upsert: true,
                },
            });
        }

        await Ticket.bulkWrite(ticketOperations, { ordered: true });

        await Booking.updateOne(
            {
                _id: booking._id,
                paymentStatus: "processing",
            },
            {
                $set: {
                    paymentStatus: "paid",
                    ticketProcessingStatus: "completed",
                },
            }
        );
        process.nextTick(async function () {
            try {
                const updateToken = await Ticket.find({ bookId: booking._id })
                for (let i = 0; i < updateToken.length; i++) {
                    const decode = await commonFunc.decrypt(updateToken[i]["qrPayload"]);
                    await commonFunc.encrypt(JSON.stringify({ ...decode, _id: updateToken[i]["_id"] }));

                }
            } catch (error) {
                console.error(error);
            }
        });

        return res.status(200).json({ success: true });
    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.cashfree = async (req, res) => {
    try {

    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
}

exports.getWhatsapp = async () => {
    try {
        const mode = req.query["hub.mode"];
        const token = req.query["hub.verify_token"];
        const challenge = req.query["hub.challenge"];

        if (mode === "subscribe" && token === "ticketwale") {
            console.log("✅ Webhook verified");
            return res.status(200).send(challenge);
        }

        console.warn("Webhook verification failed");
        return res.sendStatus(403);
    } catch (error) {

    }
};

exports.whatsapp = async () => {
    try {
        const body = req.body;
        console.log("webhook POST received:", JSON.stringify(body, null, 2));
        res.sendStatus(200);
    } catch (error) {
        console.error("Webhook error:", error.message);
        res.status(500);
    }
};