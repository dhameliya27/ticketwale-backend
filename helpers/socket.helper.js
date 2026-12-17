const { getIO } = require("../socket");

const socketHelper = {
    /**
     * Emits ticket scan event to all connected clients, event rooms, and organizer rooms
     * @param {Object} params
     * @param {Object} params.ticket - The populated ticket document
     * @param {Object} params.auth - Authenticated staff / user object
     * @param {Object} params.update - The update fields applied to the ticket
     * @param {string} params.ticketId - Ticket ID
     * @param {Object} [params.fallbackTicket] - Original ticket before population (optional fallback)
     */
    emitTicketScan: ({ ticket, auth, update = {}, ticketId = null, fallbackTicket = null }) => {
        try {
            const io = getIO();
            if (!io) {
                console.warn("[SocketHelper] Socket.io not initialized, skipping broadcast.");
                return null;
            }

            const eventId =
                ticket?.eventId?._id?.toString() ||
                ticket?.eventId?.toString() ||
                fallbackTicket?.eventId?.toString();

            const organizerId =
                ticket?.organizer?._id?.toString() ||
                ticket?.organizer?.toString() ||
                fallbackTicket?.organizer?.toString();

            const socketPayload = {
                success: true,
                message: "Ticket scanned successfully",
                ticket,
                ticketId: ticketId || ticket?._id,
                scannedAt: update?.scannedAt || new Date(),
                scannedBy: {
                    id: auth?.id || auth?._id,
                    role: auth?.role,
                    name: auth?.name,
                },
                scanStatus: update?.scanStatus || ticket?.scanStatus,
                personRemaining: update?.person !== undefined ? update.person : ticket?.person,
            };

            // Broadcast globally
            io.emit("ticketScanned", socketPayload);
            io.emit("newScan", socketPayload);

            // Broadcast to event-specific rooms
            if (eventId) {
                io.to(`event_${eventId}`).emit("ticketScanned", socketPayload);
                io.to(eventId).emit("ticketScanned", socketPayload);
            }

            // Broadcast to organizer-specific rooms
            if (organizerId) {
                io.to(`organizer_${organizerId}`).emit("ticketScanned", socketPayload);
                io.to(organizerId).emit("ticketScanned", socketPayload);
            }

            return socketPayload;
        } catch (error) {
            console.error("[SocketHelper] Error emitting ticket scan:", error);
            return null;
        }
    },

    /**
     * Registers all scan-related socket listeners on a connected socket
     * @param {Object} socket - Socket instance
     * @param {Object} io - Socket.io server instance
     */
    registerScanSocketHandlers: (socket, io) => {
        // Room join events
        socket.on("join", (room) => {
            if (room) {
                socket.join(room);
                console.log(`[Socket] ${socket.id} joined room: ${room}`);
            }
        });

        socket.on("joinEvent", (eventId) => {
            if (eventId) {
                socket.join(`event_${eventId}`);
                socket.join(eventId);
                console.log(`[Socket] ${socket.id} joined event: ${eventId}`);
            }
        });

        socket.on("joinOrganizer", (organizerId) => {
            if (organizerId) {
                socket.join(`organizer_${organizerId}`);
                socket.join(organizerId);
                console.log(`[Socket] ${socket.id} joined organizer: ${organizerId}`);
            }
        });

        // Handle ticket scanning directly via socket
        socket.on("scanTicket", async (data, callback) => {
            console.log(`[Socket] Received scanTicket from ${socket.id}:`, data);
            try {
                const ticketService = require("../src/services/ticket");
                const result = await ticketService.newScan(data?.body || data, data?.auth || socket.auth);
                if (typeof callback === "function") {
                    callback(result);
                }
            } catch (err) {
                console.error("[Socket] Error in scanTicket handler:", err);
                if (typeof callback === "function") {
                    callback({ success: false, message: err.message || "Internal server error" });
                }
            }
        });

        // Test scan emit for mobile testing
        socket.on("testEmitScan", (data, callback) => {
            console.log(`[Socket] testEmitScan received from ${socket.id}:`, data);
            const mockPayload = {
                success: true,
                message: "Test Ticket scanned successfully",
                ticketId: data?.ticketId || "TEST_TICKET_12345",
                ticket: {
                    _id: data?.ticketId || "TEST_TICKET_12345",
                    ticket_number: data?.ticketNumber || "TW-TEST-001",
                    person: data?.personRemaining ?? 1,
                    scanStatus: "SCANNED",
                    eventId: {
                        _id: data?.eventId || "test_event_1",
                        name: data?.eventName || "Sunburn Music Festival",
                    },
                    authId: {
                        name: "Test Attendee",
                        phone: "+91 9876543210",
                    },
                    bookId: {
                        booking_code: "TW-BK-999",
                    },
                },
                scannedAt: new Date(),
                scannedBy: {
                    id: socket.id,
                    role: "staff",
                    name: "Mobile Staff Scanner",
                },
                scanStatus: "SCANNED",
                personRemaining: data?.personRemaining ?? 0,
            };

            io.emit("ticketScanned", mockPayload);
            io.emit("newScan", mockPayload);
            if (data?.eventId) {
                io.to(`event_${data.eventId}`).emit("ticketScanned", mockPayload);
                io.to(data.eventId).emit("ticketScanned", mockPayload);
            }

            if (typeof callback === "function") {
                callback({ success: true, message: "Test scan broadcasted", payload: mockPayload });
            }
        });
    },
};

module.exports = socketHelper;
