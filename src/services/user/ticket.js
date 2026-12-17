const Ticket = require("../../../model/ticket.model");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const User = require("../../../model/user.model");
const Booking = require("../../../model/booking.model");
const commonFunc = require("../../../common/commonFunction");

const ticketService = {
    getAllTicket: async (query, user) => {
        try {
            // Pagination
            const page = parseInt(query.page) || 1;
            const limit = parseInt(query.limit) || 10;
            const skip = (page - 1) * limit;
            const startOfToday = new Date();
            startOfToday.setHours(0, 0, 0, 0);

            const events = await Ticket.find({ authId: user._id }).skip(skip).limit(limit)
                .populate([
                    { path: "authId", select: "userId name phone", },
                    { path: "eventId", select: "name slug description category main_image venue_name address city state location_link", },
                    { path: "zoneId", select: "zoneName slug main_image description ticketCategories", },
                ])
            // Total Count
            const total = await Ticket.countDocuments({ authId: user._id });

            return {
                success: true,
                status: 200,
                message: "Ticket list",
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                },
                data: events,
            };

        } catch (error) {
            return {
                success: false,
                status: 400,
                message: "Something went wrong",
            };
        }
    },

    getTicketById: async (params, user) => {
        try {

            const ticket = await Ticket.findOne({ _id: params.id, authId: user._id }).lean().exec();
            if (!ticket) {
                return {
                    success: false,
                    status: 404,
                    message: "Ticket not found",
                };
            }

            const [
                findEvent,
                findZone,
                findUser,
                findChildUser,
                findBooking,
            ] = await Promise.all([
                Event.findById(ticket.eventId).select("name slug description category main_image venue_name address city state location_link").lean(),
                Zone.findById(ticket.zoneId).select("zoneName slug main_image description ticketCategories").lean(),
                User.findById(ticket.authId).select("userId name phone").lean(),
                Ticket.find({ pareteTicketId: params.id, }).select("authId").select("_id person ticket_number authId").populate({ path: "authId", select: "userId name phone", }).lean(),
                Booking.findById(ticket.bookId).select("booking_code orderId subtotal tax convenienceFee totalAmount bookingStatus paymentStatus bookingSource paymentMethod eventDate expiresAt paymentId").lean(),
            ]);
            const zoneCateName = findZone.ticketCategories.filter((v) => v._id.toString() == ticket.zoneCateId.toString())[0]["name"] || ""
            ticket["zoneCateName"] = zoneCateName
            delete ticket.eventId; ticket.zoneId; ticket.authId; ticket.bookId;

            return {
                success: true,
                status: 200,
                message: "Ticket details",
                data: {
                    ...ticket,
                    event: findEvent,
                    zone: findZone,
                    auth: findUser,
                    child_ticket: findChildUser,
                    booking: findBooking,
                },
            };

        } catch (error) {
            console.log(":::getEventById:::", error)
            return {
                success: false,
                status: 400,
                message: "Something went wrong",
            };
        }
    },

    splitTicket: async (params, body, user) => {
        try {
            const findTicket = await Ticket.findOne({ _id: params.id, authId: user.id });
            if (!findTicket) {
                return {
                    success: false,
                    status: 404,
                    message: "Ticket not found.",
                };
            }
            if (["NOT_SCANNED"].includes(findTicket?.scanStatus)) {
                const ticketQty = Number(findTicket?.person)
                const qty = body?.qty || 0
                if (qty <= ticketQty && qty != 0) {
                    const newQty = ticketQty - qty

                    let findUser = await User.findOne({ phone: body?.phone })
                    if (findUser == null) {
                        const userId = await commonFunc.uniqueNumber('user');
                        await User.create({
                            userId: userId,
                            phone: body?.phone,
                            name: body?.name
                        })
                        findUser = await User.findOne({ userId: userId })
                    }

                    const ticketNum = await commonFunc.uniqueNumber("ticket")
                    const newObj = {
                        authId: findUser._id,
                        organizer: findTicket?.organizer,
                        eventId: findTicket?.eventId,
                        zoneId: findTicket?.zoneId,
                        date: findTicket?.date,
                        isFree: findTicket?.isFree,
                        status: findTicket?.status,
                        scan_end_date: findTicket?.scan_end_date,
                        scanStatus: findTicket?.scanStatus,
                        scannedAt: findTicket?.scannedAt,
                        pareteTicketId: params.id,
                        isSeason: findTicket?.isSeason,

                        person: qty,
                        ticket_number: ticketNum,
                        transferBy: user.id,
                    }
                    await Ticket.create(newObj)
                    const updatedTicket = await Ticket.findByIdAndUpdate(params.id, { person: newQty }, { new: true })
                    return {
                        success: true,
                        status: 200,
                        message: "Ticket Split success.",
                        data: updatedTicket
                    };

                } else {
                    return {
                        success: false,
                        status: 400,
                        message: "Split quantity cannot be greater than ticket quantity.",
                    };
                }
            } else {
                return {
                    success: false,
                    status: 400,
                    message: "You can not split ticket already scanned.",
                };
            }
        } catch (error) {
            console.log(":::getEventById:::", error)
            return {
                success: false,
                status: 400,
                message: "Something went wrong",
            };
        }
    },

    getSplitedTicket: async (params, user) => {
        try {

            const findTicket = await Ticket.findOne({
                _id: params.id,
                authId: user._id,
            })
            if (!findTicket) {
                return {
                    success: false,
                    status: 404,
                    message: "Ticket not found",
                };
            }
            const findChildTicket = await Ticket.find({
                pareteTicketId: params.id
            })

            return {
                success: true,
                status: 200,
                message: "Ticket details",
                data: {
                    main: findTicket,
                    chaild: findChildTicket
                },
            };

        } catch (error) {
            console.log(":::getEventById:::", error)
            return {
                success: false,
                status: 400,
                message: "Something went wrong",
            };
        }
    },

    revertSplitedTicket: async (params, body, user) => {
        try {

            const findTicket = await Ticket.findOne({
                _id: params.id,
                pareteTicketId: body?.ticketId,
                transferBy: user.id,
            })
            if (!findTicket) {
                return {
                    success: false,
                    status: 404,
                    message: "Ticket not found",
                };
            }
            const newQty = Number(body?.qty);
            if (newQty == findTicket?.person) {
                await Ticket.findByIdAndDelete(params.id)
            } else {
                await Ticket.findByIdAndUpdate(params.id, { $inc: { person: -newQty } }, { new: true })
            }
            const updateParentTic = await Ticket.findByIdAndUpdate(body?.ticketId, { $inc: { person: newQty } }, { new: true })

            return {
                success: true,
                status: 200,
                message: "Ticket details",
                data: updateParentTic
            };

        } catch (error) {
            console.log(":::getEventById:::", error)
            return {
                success: false,
                status: 400,
                message: "Something went wrong",
            };
        }
    },
};

module.exports = ticketService;