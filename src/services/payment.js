const mongoose = require("mongoose");
const Booking = require("../../model/booking.model");
const Event = require("../../model/event.model");
const Zone = require("../../model/zone.model");
const commonFunc = require("../../common/commonFunction");
const Setting = require("../../model/setting");
const razorpay = require("../../helpers/razorpay");
const redisHelper = require("../../helpers/redisFunc");

const {
    getChannel,
    EXCHANGE,
} = require("../../config/rabbitmq");
const { bookingExpire } = require("../../helpers/booking.helper");

const paymentService = {
    // createPayment: async (body, user) => {
    //     try {
    //         const findEvent = await Event.findById(body.eventId);
    //         const findSetting = await Setting.findOne({});

    //         const zone = await Zone.findOne({ eventId: body?.eventId, _id: body.zoneId });
    //         if (!zone) { return { success: false, status: 404, message: "Selected zone not found.", } }

    //         let finalTotal = 0
    //         const cateArr = []
    //         const totalQuantity = body?.category.reduce((total, item) => total + Number(item.quantity), 0);
    //         if (totalQuantity < 0) { return { success: false, status: 400, message: "Quantity should be greater than zero.", } }
    //         if (totalQuantity >= 30) { return { success: false, status: 400, message: `Maximum ${MAX_TICKETS} tickets are allowed per booking` } }

    //         for (const cate of body?.category || []) {
    //             const findCate = zone.ticketCategories.filter((v) => v._id.toString() == cate.id.toString())[0] || {}
    //             const now = new Date();
    //             const bookingStartDate = new Date(findCate?.bookingStart);
    //             const bookingEndDate = new Date(findCate?.bookingEnd);
    //             if (bookingStartDate <= now && now <= bookingEndDate) {
    //                 if (findCate?.isActive) {
    //                     if (findCate?.isEnabled) {
    //                         if (cate?.quantity >= findCate?.availableQuantity) {
    //                             return { success: false, status: 400, message: `${zone?.zoneName} has only ${findCate?.availableQuantity} seats available.` };
    //                         }
    //                         const subtotal = (findCate?.price * Number(cate?.quantity)) + (findSetting?.convenience_fee * Number(cate?.quantity));
    //                         finalTotal += subtotal
    //                         // cateArr.push({ id: cate.id, price: findCate?.price, quantity: cate?.quantity, convenience_fee: cate?.quantity * findSetting?.convenience_fee, total: subtotal, isSeasonPass: findCate?.isSeasonPass })
    //                         cateArr.push({ id: cate.id, price: findCate?.price, quantity: cate?.quantity, convenience_fee: cate?.quantity * findSetting?.convenience_fee, total: subtotal })
    //                         const updatedZone = await Zone.findOneAndUpdate(
    //                             {
    //                                 _id: body.zoneId,
    //                                 eventId: body.eventId,

    //                                 ticketCategories: {
    //                                     $elemMatch: {
    //                                         _id: cate.id,
    //                                         availableQuantity: {
    //                                             $gte: cate?.quantity
    //                                         }
    //                                     }
    //                                 }
    //                             },
    //                             {
    //                                 $inc: {
    //                                     "ticketCategories.$.availableQuantity": -cate?.quantity,
    //                                     "ticketCategories.$.holdQuantity": cate?.quantity
    //                                 }
    //                             },
    //                             {
    //                                 new: true
    //                             }
    //                         );
    //                     }
    //                 }
    //             } else {
    //                 return { success: false, status: 400, message: "Not Bookable", };
    //             }
    //         }

    //         const zoneQty = cateArr.reduce((final, item) => final + Number(item.quantity), 0);
    //         const updateZonr = await Zone.findByIdAndUpdate(
    //             body.zoneId,
    //             {
    //                 $inc: {
    //                     "availableSeats": -zoneQty,
    //                     "holdQuantity": zoneQty
    //                 }
    //             }
    //         )

    //         const booking_code = await commonFunc.uniqueNumber("booking");
    //         const expiresAt = new Date(Date.now() + 20 * 60 * 1000);

    //         // calculation
    //         const discount = 0;
    //         const zoneTotal = cateArr.reduce((final, item) => final + Number(item.total), 0);
    //         const zoneConFee = cateArr.reduce((con, item) => con + Number(item.convenience_fee), 0);
    //         const tax = (zoneConFee * findSetting?.gst) / 100;
    //         const totalAmount = zoneTotal + tax;

    //         // create booking
    //         const razorpayOrder = await razorpay.createOrder({ amount: totalAmount, bookId: booking_code, userId: user._id })
    //         const booking = await Booking.create(
    //             {
    //                 booking_code,
    //                 buyer: user._id,
    //                 organizer: findEvent?.organizer,
    //                 event: findEvent._id,
    //                 zone: zone._id,
    //                 subtotal: zoneTotal,
    //                 discount: discount,
    //                 tax: tax,
    //                 convenienceFee: zoneConFee,
    //                 totalAmount: totalAmount,
    //                 expiresAt,
    //                 paymentStatus: "initialisation",
    //                 bookingStatus: "create",
    //                 orderId: razorpayOrder?.id,
    //                 bookingSource: body?.bookingSource,
    //                 zoneCategory: cateArr,
    //                 expiresAt: expiresAt,
    //                 eventDate: body.date || null
    //             });

    //         const key = `${booking?._id}:${findEvent._id}:${user._id}`;
    //         await redisHelper.set(key, key, 1200) // 20 * 60 = 20 min


    //         return {
    //             success: true,
    //             status: 201,
    //             message: "Booking created successfully.",
    //             data: booking,
    //         };
    //     } catch (error) {
    //         console.log("===error===", error);
    //         return {
    //             success: false,

    //             status: 500,

    //             message: "Something went wrong",
    //         };
    //     }
    // },

    createPayment: async (body, user) => {
        try {
            const findEvent = await Event.findById(body.eventId);
            const findSetting = await Setting.findOne({});

            const zone = await Zone.findOne({ eventId: body?.eventId, _id: body.zoneId });
            if (!zone) { return { success: false, status: 404, message: "Selected zone not found.", } }

            let finalTotal = 0
            const cateArr = []
            const totalQuantity = body?.category.reduce((total, item) => total + Number(item.quantity), 0);
            if (totalQuantity < 0) { return { success: false, status: 400, message: "Quantity should be greater than zero.", } }
            if (totalQuantity >= 30) { return { success: false, status: 400, message: `Maximum ${MAX_TICKETS} tickets are allowed per booking` } }

            for (const cate of body?.category || []) {
                const findCate = zone.ticketCategories.filter((v) => v._id.toString() == cate.id.toString())[0] || {}
                const now = new Date();
                const bookingStartDate = new Date(findCate?.bookingStart);
                const bookingEndDate = new Date(findCate?.bookingEnd);
                if (bookingStartDate <= now && now <= bookingEndDate) {
                    if (findCate?.isActive) {
                        if (findCate?.isEnabled) {
                            if (cate?.quantity >= findCate?.availableQuantity) {
                                return { success: false, status: 400, message: `${zone?.zoneName} has only ${findCate?.availableQuantity} seats available.` };
                            }
                            const subtotal = (findCate?.price * Number(cate?.quantity)) + (findSetting?.convenience_fee * Number(cate?.quantity));
                            finalTotal += subtotal
                            // cateArr.push({ id: cate.id, price: findCate?.price, quantity: cate?.quantity, convenience_fee: cate?.quantity * findSetting?.convenience_fee, total: subtotal, isSeasonPass: findCate?.isSeasonPass })
                            cateArr.push({ id: cate.id, price: findCate?.price, quantity: cate?.quantity, convenience_fee: cate?.quantity * findSetting?.convenience_fee, total: subtotal, isSeasonPass: findCate?.isSeasonPass })
                            const updatedZone = await Zone.findOneAndUpdate(
                                {
                                    _id: body.zoneId,
                                    eventId: body.eventId,

                                    ticketCategories: {
                                        $elemMatch: {
                                            _id: cate.id,
                                            availableQuantity: {
                                                $gte: cate?.quantity
                                            }
                                        }
                                    }
                                },
                                {
                                    $inc: {
                                        "ticketCategories.$.availableQuantity": -cate?.quantity,
                                        "ticketCategories.$.holdQuantity": cate?.quantity
                                    }
                                },
                                {
                                    new: true
                                }
                            );
                        }
                    }
                } else {
                    return { success: false, status: 400, message: "Not Bookable", };
                }
            }

            const zoneQty = cateArr.reduce((final, item) => final + Number(item.quantity), 0);
            const updateZonr = await Zone.findByIdAndUpdate(
                body.zoneId,
                {
                    $inc: {
                        "availableSeats": -zoneQty,
                        "holdQuantity": zoneQty
                    }
                }
            )

            

            const booking_code = await commonFunc.uniqueNumber("booking");
            const expiresAt = new Date(Date.now() + 20 * 60 * 1000);

            // calculation
            const discount = 0;
            const zoneTotal = cateArr.reduce((final, item) => final + Number(item.total), 0);
            const zoneConFee = cateArr.reduce((con, item) => con + Number(item.convenience_fee), 0);
            const tax = (zoneConFee * findSetting?.gst) / 100;
            const totalAmount = zoneTotal + tax;

            // create booking
            const razorpayOrder = await razorpay.createOrder({ amount: totalAmount, bookId: booking_code, userId: user._id })
            const booking = await Booking.create(
                {
                    booking_code,
                    buyer: user._id,
                    organizer: findEvent?.organizer,
                    event: findEvent._id,
                    zone: zone._id,
                    subtotal: zoneTotal,
                    discount: discount,
                    tax: tax,
                    convenienceFee: zoneConFee,
                    totalAmount: totalAmount,
                    expiresAt,
                    paymentStatus: "initialisation",
                    bookingStatus: "create",
                    orderId: razorpayOrder?.id,
                    bookingSource: body?.bookingSource,
                    zoneCategory: cateArr,
                    expiresAt: expiresAt,
                    eventDate: body.date || null
                });

            const key = `${booking?._id}:${findEvent._id}:${user._id}`;
            await redisHelper.set(key, key, 1200) // 20 * 60 = 20 min


            return {
                success: true,
                status: 201,
                message: "Booking created successfully.",
                data: booking,
            };
        } catch (error) {
            console.log("===error===", error);
            return {
                success: false,

                status: 500,

                message: "Something went wrong",
            };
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
