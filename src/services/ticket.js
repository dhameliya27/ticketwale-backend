const Booking = require("../../model/booking.model");
const Ticket = require("../../model/ticket.model");
const jwtHelper = require("../../helpers/jwt.helper");
const AssignEvent = require("../../model/assignevent.model");
const socketHelper = require("../../helpers/socket.helper");

const ticketService = {
    generateTicketsForBooking: async (bookingId) => {
        try {
            const booking = await Booking.findById(bookingId);

            if (!booking) {
                return { success: false, message: "Booking not found" };
            }

            if (!["paid", "complete"].includes(booking.paymentStatus)) {
                return {
                    success: false,
                    message: "Payment not confirmed for this booking",
                };
            }

            const totalTickets = booking.zoneCategory.reduce(
                (sum, cat) => sum + cat.quantity,
                0
            );

            const qrPayload = jwtHelper.signQRPayload({
                bookingId: booking._id.toString(),
                bookingCode: booking.booking_code,
                buyerId: booking.buyer.toString(),
                eventId: booking.event.toString(),
            });

            const ticketToken = jwtHelper.generateTicketToken();

            const updatedBooking = await Booking.findByIdAndUpdate(
                bookingId,
                {
                    ticketToken,
                    qrPayload,
                },
                { new: true }
            );

            const tickets = await Ticket.find({ bookId: bookingId });
            for (const ticket of tickets) {
                await Ticket.findByIdAndUpdate(ticket._id, {
                    qrPayload,
                    scanStatus: "NOT_SCANNED",
                });
            }

            return {
                success: true,
                message: "Tickets generated successfully",
                data: {
                    bookingId: booking._id,
                    bookingCode: booking.booking_code,
                    ticketToken,
                    qrPayload,
                    totalTickets,
                },
            };
        } catch (error) {
            console.error("Error generating tickets:", error);
            return { success: false, message: "Error generating tickets" };
        }
    },

    verifyTicket: async (qrPayload) => {
        try {
            const decoded = jwtHelper.verifyQRPayload(qrPayload);

            if (!decoded) {
                return { success: false, message: "Invalid or expired QR payload" };
            }

            const booking = await Booking.findById(decoded.bookingId)
                .populate("buyer", "name email phone")
                .populate("event", "name start_date end_date")
                .lean();

            if (!booking) {
                return { success: false, message: "Booking not found" };
            }

            if (!["paid", "complete"].includes(booking.paymentStatus)) {
                return {
                    success: false,
                    message: "Payment not confirmed for this booking",
                };
            }

            // Check if event has ended
            const now = new Date();
            const eventEndDate = new Date(booking.event.end_date);
            if (now > eventEndDate) {
                return {
                    success: false,
                    message: "Event has already ended. Tickets cannot be scanned.",
                };
            }

            // Check if event hasn't started yet (optional - might want to allow early entry verification)
            const eventStartDate = new Date(booking.event.start_date);
            if (now < eventStartDate) {
                return {
                    success: false,
                    message: "Event has not started yet. Tickets cannot be scanned.",
                };
            }

            const tickets = await Ticket.find({ bookId: booking._id }).lean();
            const scannedCount = tickets.filter(
                (t) => t.scanStatus === "SCANNED"
            ).length;

            return {
                success: true,
                message: "Ticket verified successfully",
                data: {
                    bookingCode: booking.booking_code,
                    buyer: booking.buyer,
                    event: booking.event,
                    totalTickets: tickets.length,
                    scannedTickets: scannedCount,
                    remainingTickets: tickets.length - scannedCount,
                    allScanned: scannedCount === tickets.length,
                },
            };
        } catch (error) {
            console.error("Error verifying ticket:", error);
            return { success: false, message: "Error verifying ticket" };
        }
    },

    scanTicket: async (qrPayload, staffId) => {
        try {
            const decoded = jwtHelper.verifyQRPayload(qrPayload);

            if (!decoded) {
                return { success: false, message: "Invalid or expired QR payload" };
            }

            const booking = await Booking.findById(decoded.bookingId).populate("event", "start_date end_date");

            if (!booking) {
                return { success: false, message: "Booking not found" };
            }

            if (!["paid", "complete"].includes(booking.paymentStatus)) {
                return {
                    success: false,
                    message: "Payment not confirmed for this booking",
                };
            }

            // Check if event has ended
            const now = new Date();
            const eventEndDate = new Date(booking.event.end_date);
            if (now > eventEndDate) {
                return {
                    success: false,
                    message: "Event has already ended. Tickets cannot be scanned.",
                };
            }

            // Check if event hasn't started yet
            const eventStartDate = new Date(booking.event.start_date);
            if (now < eventStartDate) {
                return {
                    success: false,
                    message: "Event has not started yet. Tickets cannot be scanned.",
                };
            }

            const tickets = await Ticket.find({ bookId: booking._id });
            const unscannedTickets = tickets.filter(
                (t) => t.scanStatus !== "SCANNED"
            );

            if (unscannedTickets.length === 0) {
                const scannedTicket = tickets[0];
                return {
                    success: false,
                    message: "All tickets already scanned",
                    data: {
                        totalTickets: tickets.length,
                        scannedCount: tickets.length,
                        scannedAt: scannedTicket.scannedAt,
                        scannedByStaff: scannedTicket.scannedByStaff,
                    },
                };
            }

            const ticketToScan = unscannedTickets[0];
            const now_scan = new Date();

            const updatedTicket = await Ticket.findByIdAndUpdate(
                ticketToScan._id,
                {
                    scanStatus: "SCANNED",
                    scannedAt: now_scan,
                    scannedByStaff: staffId,
                },
                { new: true }
            )
                .populate("authId", "name email phone")
                .populate("scannedByStaff", "name email");

            const updatedBooking = await Booking.findById(booking._id)
                .populate("buyer", "name email phone")
                .populate("event", "name start_date end_date");

            const allTickets = await Ticket.find({ bookId: booking._id }).lean();
            const scannedCount = allTickets.filter(
                (t) => t.scanStatus === "SCANNED"
            ).length;

            return {
                success: true,
                message: "Ticket scanned successfully",
                data: {
                    bookingCode: updatedBooking.booking_code,
                    buyer: updatedBooking.buyer,
                    event: updatedBooking.event,
                    ticketNumber: updatedTicket.ticket_number,
                    scannedAt: updatedTicket.scannedAt,
                    scannedByStaff: updatedTicket.scannedByStaff,
                    progress: {
                        totalTickets: allTickets.length,
                        scannedCount: scannedCount,
                        remainingCount: allTickets.length - scannedCount,
                    },
                },
            };
        } catch (error) {
            console.error("Error scanning ticket:", error);
            return { success: false, message: "Error scanning ticket" };
        }
    },

    getTicketDetails: async (bookingCode) => {
        try {
            const booking = await Booking.findOne({ booking_code: bookingCode })
                .populate("buyer", "name email phone")
                .populate("event", "name start_date location")
                .lean();

            if (!booking) {
                return { success: false, message: "Booking not found" };
            }

            const tickets = await Ticket.find({ bookId: booking._id })
                .populate("scannedByStaff", "name email")
                .lean();

            const scannedTickets = tickets.filter((t) => t.scanStatus === "SCANNED");

            return {
                success: true,
                message: "Ticket details retrieved successfully",
                data: {
                    bookingCode: booking.booking_code,
                    buyer: booking.buyer,
                    event: booking.event,
                    paymentStatus: booking.paymentStatus,
                    tickets: {
                        total: tickets.length,
                        scanned: scannedTickets.length,
                        remaining: tickets.length - scannedTickets.length,
                        list: tickets.map((t) => ({
                            ticketNumber: t.ticket_number,
                            status: t.scanStatus,
                            scannedAt: t.scannedAt,
                            scannedByStaff: t.scannedByStaff,
                        })),
                    },
                },
            };
        } catch (error) {
            console.error("Error retrieving ticket details:", error);
            return { success: false, message: "Error retrieving ticket details" };
        }
    },

    getBookingTickets: async (bookingId) => {
        try {
            const booking = await Booking.findById(bookingId).lean();

            if (!booking) {
                return { success: false, message: "Booking not found" };
            }

            const tickets = await Ticket.find({ bookId: bookingId })
                .populate("scannedByStaff", "name email")
                .lean();

            return {
                success: true,
                message: "Booking tickets retrieved successfully",
                data: {
                    bookingCode: booking.booking_code,
                    totalTickets: tickets.length,
                    tickets,
                },
            };
        } catch (error) {
            console.error("Error retrieving booking tickets:", error);
            return { success: false, message: "Error retrieving booking tickets" };
        }
    },

    newScan: async (body, auth) => {
        try {

            const findTicket = await Ticket.findById(body.ticketId);
            if (!findTicket) {
                return { success: false, message: "Invalid Ticket" };
            }

            if (findTicket?.scanStatus == "SCANNED") {
                return {
                    status: 400,
                    success: false,
                    message: `Already Scanned ${findTicket?.ticket_number}`,
                };
            }
            if (["getStaff", "staff"].includes(auth?.role)) {
                const checkEvent = await AssignEvent.exists({ event_id: findTicket?.eventId, user_id: auth._id });
                if (!checkEvent) {
                    return {
                        status: 400,
                        success: false,
                        message: "You don't have access for event",
                    };
                }
            }
            const scanEndDate = findTicket?.scan_end_date;
            const isScanExpired =
                scanEndDate &&
                !isNaN(new Date(scanEndDate).getTime()) &&
                new Date(scanEndDate).getTime() < Date.now();
            if (isScanExpired) {
                return {
                    status: 400,
                    success: false,
                    message: "Ticket scanning time has expired",
                };
            }
            const qty = Number(body?.qty);
            const update = {
                scanned_by: auth?.id || auth?._id,
                scanStatus: "SCANNED",
                scannedAt: new Date()
            };
            if (qty && qty <= findTicket?.person) {
                update["person"] = findTicket?.person - qty;
                if (update["person"] > 0) {
                    delete update.scanStatus;
                }
            }
            await Ticket.findByIdAndUpdate(body.ticketId, update, { new: true });
            const findTicDetails = await Ticket.findById(body.ticketId)
                .populate([
                    { path: "authId", select: "userId name phone" },
                    { path: "organizer", select: "name logo" },
                    { path: "eventId", select: "name category main_image venue_name address" },
                    { path: "zoneId", select: "zoneName main_image ticketCategories" },
                    { path: "bookId", select: "booking_code zoneCategory orderId paymentId eventDate" },
                ]);

            // Socket real-time notification
            socketHelper.emitTicketScan({
                ticket: findTicDetails,
                auth,
                update,
                ticketId: body.ticketId,
                fallbackTicket: findTicket,
            });

            return {
                status: 200,
                success: true,
                message: "Ticket scanned successfully",
                data: findTicDetails,
            };

        } catch (error) {
            console.error("Error scanning ticket:", error);
            return { success: false, message: "Error scanning ticket" };
        }
    }
};

module.exports = ticketService;
