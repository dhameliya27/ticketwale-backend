const mongoose = require("mongoose");
const Event = require("../model/event.model");
const Zone = require("../model/zone.model");
const Book = require("../model/booking.model");

const validateBooking = async (eventId) => {
    const event = await Event.findById(eventId);

    if (!event) {
        return {
            success: false,
            status: 404,
            message: "Event not found"
        }
    }
    if (event.status !== "published") {
        return {
            success: false,
            status: 400,
            message: "Event is not available for booking."
        }
    }
    const now = new Date();
    if (now <= event.booking_start) {
        return {
            success: false,
            status: 400,
            message: "Booking has not started yet."
        };
    }
    if (now > event.booking_end) {
        return {
            success: false,
            status: 400,
            message: "Booking has been closed."
        };
    }

    return {
        success: true,
        event
    };
}

// find zones
const findZone = async (eventId, zoneId) => {
    const findZone = await Zone.findOne({ eventId: eventId, _id: zoneId })
    return findZone;
};

// calculate available seats
const getAvailableSeats = (zone) => {
    return (
        zone.totalCapacity - (zone.soldSeats || 0) - (zone.reservedSeats || 0)
    );
}

// calculate booking amount

const calculateBookingAmount = (event, items) => {
    let subtotal = 0;

    let totalTickets = 0;

    const bookingItems = [];

    for (const item of items) {
        const zone = findZone(event, item.zone);

        if (!zone) {
            throw new Error("Zone not found.");
        }

        const total = Number(zone.price) * Number(item.quantity);

        subtotal += total;
        totalTickets += Number(item.quantity);

        bookingItems.push({
            zone: zone._id,
            zoneName: zone.zoneName,
            quantity: Number(item.quantity),
            price: Number(zone.price),
            totalAmount: total
        })
    }

    return {
        bookingItems,
        subtotal,
        totalTickets
    }
}

// reserve seats

const reserveSeats = async (event, items) => {
    items.forEach(item => {
        const zone = event.zones.id(item.zone);

        zone.reservedSeats =
            (zone.reservedSeats || 0) + Number(item.quantity);
    });

    await event.save();

}

// release reserved seats

const releaseReservedSeats = async (event, items) => {
    items.forEach(item => {
        const zone = event.zones.id(item.zone);

        zone.reservedSeats = Math.max(0, (zone.reservedSeats || 0) - Number(item.quantity))
    });

    await event.save();
};


const confirmSeats = async (event, items) => {
    items.forEach(item => {
        const zone = event.zones.id(item.zone);

        zone.reservedSeats =
            (zone.reservedSeats || 0) - Number(item.quantity);

        zone.soldSeats =
            (zone.soldSeats || 0) + Number(item.quantity);
    });

    event.totalSoldTickets =
        (event.totalSoldTickets || 0) +
        items.reduce((sum, item) => sum + Number(item.quantity), 0);

    await event.save();
}

const bookingExpire = async (bookId, eventId, userId) => {
    try {
        const findBooking = await Book.findById(bookId);
        const findEvent = await Event.findById(eventId);
        const findZone = await Zone.findById(findBooking?.zone);

        const zoneQty = findBooking?.zoneCategory?.reduce((final, item) => final + Number(item.quantity), 0);
        if (!["paid", "failed"].includes(findBooking)) {
            for (const cate of findBooking?.zoneCategory || []) {
                const updatedZone = await Zone.findOneAndUpdate(
                    {
                        _id: findBooking?.zone,
                        eventId: eventId,
                        ticketCategories: {
                            $elemMatch: { _id: cate.id, }
                        }
                    },
                    {
                        $inc: {
                            "ticketCategories.$.availableQuantity": cate?.quantity,
                            "ticketCategories.$.holdQuantity": -cate?.quantity
                        }
                    },
                    {
                        new: true
                    }
                );
            }
            const updateZonr = await Zone.findByIdAndUpdate(
                findBooking?.zone,
                {
                    $inc: {
                        "availableSeats": zoneQty,
                        "holdQuantity": -zoneQty
                    }
                }
            )
            const deleteBook = await Book.findByIdAndDelete(bookId);
            console.log(":::deleteBook:::",deleteBook)
        }
    } catch (error) {
        console.log("::::error:::", error);
    }
}


module.exports = {
    validateBooking,
    findZone,
    getAvailableSeats,
    calculateBookingAmount,
    reserveSeats,
    releaseReservedSeats,
    confirmSeats,
    bookingExpire,
};
