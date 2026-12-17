const ticketService = require("../services/ticket");

const ticketController = {
    generateTickets: async (req, res) => {
        try {
            const { bookingId } = req.body;

            if (!bookingId) {
                return res.status(400).json({
                    success: false,
                    message: "Booking ID is required",
                });
            }

            const result = await ticketService.generateTicketsForBooking(bookingId);
            return res.status(result.success ? 200 : 400).json(result);
        } catch (error) {
            console.error("Error in generateTickets controller:", error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    },

    verifyTicket: async (req, res) => {
        try {
            const { qrPayload } = req.body;

            if (!qrPayload) {
                return res.status(400).json({
                    success: false,
                    message: "QR Payload is required",
                });
            }

            const result = await ticketService.verifyTicket(qrPayload);
            return res.status(result.success ? 200 : 400).json(result);
        } catch (error) {
            console.error("Error in verifyTicket controller:", error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    },

    scanTicket: async (req, res) => {
        try {
            const { qrPayload } = req.body;
            // Support both user and organizer (admin) auth
            const staffId = req.user?._id || req.auth?._id;

            if (!qrPayload) {
                return res.status(400).json({
                    success: false,
                    message: "QR Payload is required",
                });
            }

            if (!staffId) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication required",
                });
            }

            const result = await ticketService.scanTicket(qrPayload, staffId);
            return res.status(result.success ? 200 : 400).json(result);
        } catch (error) {
            console.error("Error in scanTicket controller:", error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    },

    newScan: async (req, res) => {
        try {
            const result = await ticketService.newScan(req.body, req.auth);
            return res.status(result.status || (result.success ? 200 : 400)).json(result);
        } catch (error) {
            console.error("Error in newScan controller:", error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    },

    getTicketDetails: async (req, res) => {
        try {
            const { bookingCode } = req.params;

            if (!bookingCode) {
                return res.status(400).json({
                    success: false,
                    message: "Booking Code is required",
                });
            }

            const result = await ticketService.getTicketDetails(bookingCode);
            return res.status(result.success ? 200 : 404).json(result);
        } catch (error) {
            console.error("Error in getTicketDetails controller:", error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    },

    getBookingTickets: async (req, res) => {
        try {
            const { bookingId } = req.params;

            if (!bookingId) {
                return res.status(400).json({
                    success: false,
                    message: "Booking ID is required",
                });
            }

            const result = await ticketService.getBookingTickets(bookingId);
            return res.status(result.success ? 200 : 404).json(result);
        } catch (error) {
            console.error("Error in getBookingTickets controller:", error);
            return res.status(500).json({
                success: false,
                message: "Internal server error",
            });
        }
    },
};

module.exports = ticketController;
