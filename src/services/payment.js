const Booking = require("../../model/booking.model");
const Event = require("../../model/event.model");
const Zone = require("../../model/zone.model");
const commonFunc = require("../../common/commonFunction");
const Setting = require("../../model/setting");
const checkout = require("./bookingPayments.services");

const MAX_TICKETS = 29;
const paymentService = {
    createPayment: async (body, user) => {
        try {
            const [event, settings, zone] = await Promise.all([
                Event.findById(body.eventId).lean(),
                Setting.findOne().lean(),
                Zone.findOne({ eventId: body.eventId, _id: body.zoneId }).lean(),
            ]);
            if (!zone || !event) return { success: false, status: 404, message: "Selected zone not found." };

            const quantities = new Map();
            for (const item of body.category) {
                const id = String(item.id).toLowerCase();
                const quantity = Number(item.quantity);
                if (!Number.isSafeInteger(quantity) || quantity < 1) {
                    return { success: false, status: 400, message: "Quantity should be greater than zero." };
                }
                quantities.set(id, (quantities.get(id) ?? 0) + quantity);
            }
            const count = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0);
            if (!count || count > MAX_TICKETS) {
                return { success: false, status: 400, message: "Maximum " + MAX_TICKETS + " tickets are allowed per booking" };
            }
            const now = new Date();
            const zoneCategory = [];
            for (const [id, quantity] of quantities) {
                const category = zone.ticketCategories.find(row => String(row._id) === id);
                if (!category?.isActive || !category.isEnabled || !category.bookingStart ||
                    !(category.bookingStart <= now && now <= category.bookingEnd)) {
                    return { success: false, status: 400, message: "Not Bookable" };
                }
                if (quantity > category.availableQuantity) {
                    return { success: false, status: 400, message: zone.zoneName + " has only " + category.availableQuantity + " seats available." };
                }
                const fee = Number(settings?.convenience_fee ?? 0) * quantity;
                zoneCategory.push({ id, price: category.price, quantity, convenience_fee: fee,
                    total: category.price * quantity + fee, isSeasonPass: category.isSeasonPass });
            }
            const subtotal = zoneCategory.reduce((total, item) => total + item.total, 0);
            const convenienceFee = zoneCategory.reduce((total, item) => total + item.convenience_fee, 0);
            const tax = convenienceFee * Number(settings?.gst ?? 0) / 100;
            const amount = Math.round((subtotal + tax) * 100);
            const result = await checkout.startOrder({
                booking_code: await commonFunc.uniqueNumber("booking"), buyer: user._id, organizer: event.organizer, event: event._id,
                zone: zone._id, subtotal, discount: 0, tax, convenienceFee, totalAmount: amount / 100,
                bookingSource: body.bookingSource, zoneCategory, eventDate: body.date || null,
            }, { channel: "mobile", amount });
            if (!result.success) return { ...result, status: result.status === 409 ? 400 : result.status };
            const { checkout: internal, ...data } = result.booking;
            return { success: true, status: 201, message: result.message, data };
        } catch {
            return { success: false, status: 500, message: "Something went wrong" };
        }
    },

    getPayment: async (params, user) => {
        try {

            const filter = {
                buyer: user._id,
                _id: params.id

            };
            const bookings = await Booking.find(filter)
                .populate({
                    path: "buyer",
                    select: "userId name email phone",
                })
                .populate({
                    path: "organizer",
                    select: "name logo email phone",
                })
                .populate({
                    path: "event",
                    select: "name bannerImage venueName city state startDateTime endDateTime",
                })
                .populate({
                    path: "zone",
                    select: "zoneName main_image description",
                }).lean();

            return {
                success: true,
                status: 200,
                message: "My bookings fetched successfully.",
                book: bookings,
            };
        } catch (error) {
            return {
                success: false,
                status: 500,
                message: "Something went wrong",
            };
        }
    },
    getAllPayment: async (query, user) => {
        try {

            let {
                page = 1,
                limit = 10,
                search,
                bookingStatus,
                paymentStatus,
                event,
                organizer,
                buyer,
                startDate,
                endDate,
            } = query;

            page = Number(page);
            limit = Number(limit);

            const filter = {};

            // Search Booking Number
            if (search) {
                filter.bookingNumber = {
                    $regex: search,
                    $options: "i",
                };
            }

            // Filters
            if (bookingStatus) {
                filter.bookingStatus = bookingStatus;
            }

            if (paymentStatus) {
                filter.paymentStatus = paymentStatus;
            }

            if (event) {
                filter.event = event;
            }

            if (organizer) {
                filter.organizer = organizer;
            }

            filter.buyer = user?._id;

            // Date Filter
            if (startDate || endDate) {
                filter.createdAt = {};

                if (startDate) {
                    filter.createdAt.$gte = new Date(startDate);
                }

                if (endDate) {
                    filter.createdAt.$lte = new Date(endDate);
                }
            }

            const total = await Booking.countDocuments(filter);

            const bookings = await Booking.find(filter)
                .populate({
                    path: "buyer",
                    select: "userId name email phone",
                })
                .populate({
                    path: "organizer",
                    select: "name logo email phone",
                })
                .populate({
                    path: "event",
                    select: "name bannerImage venueName city state startDateTime endDateTime",
                })
                .populate({
                    path: "zone",
                    select: "zoneName main_image description",
                })
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean();

            return {
                success: true,
                status: 200,
                message: "Bookings fetched successfully.",
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                },
                book: bookings,
            };

        } catch (error) {

            console.log(error);

            return {
                success: false,
                status: 500,
                message: "Something went wrong",
            };

        }
    },

    refundPayment: async (params, body, user) => {
        
    }
};

module.exports = paymentService;
