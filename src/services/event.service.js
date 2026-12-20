const Event = require("../../model/event.model");
const Organizer = require("../../model/organizer.model");
const commonFunc = require("../../common/commonFunction");
const errorMessage = require("../../common/errorMessage");
const bcrypt = require("bcrypt");
const Zone = require("../../model/zone.model");
const AssignEvent = require("../../model/assignevent.model");

const eventService = {
  createEvent: async (body, auth) => {
    try {

      const organizer = await Organizer.findById(body.organizer);
      if (!organizer) {
        return {
          success: false,
          status: 404,
          message: "Organizer not found",
        };
      }

      const checkEvent = await Event.findOne({ name: body?.name })
      if (checkEvent != null) {
        return {
          success: false,
          status: 404,
          message: "Event already exits",
        };
      }

      const eventId = await commonFunc.uniqueNumber("EVT");
      const event = await Event.create({
        slug: commonFunc.toSlug(body?.name),
        ...body,
        eventId,
        created_by: auth?._id
      });

      return {
        success: true,
        status: 201,
        message: "Event created successfully",
        data: event,
      };
    } catch (error) {
      console.log(":::error>>>>", error)
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  getAllEvents: async (query, auth) => {
    try {

      // Pagination
      const page = parseInt(query.page) || 1;
      const limit = parseInt(query.limit) || 10;
      const skip = (page - 1) * limit;
      const events = await Event.find({ organizer: auth?.organization_id })
        .populate("organizer", "name contact_phone ")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit).lean();
      const result = events.map(event => ({
        ...event,
        special_ticket: 1000
      }));

      // Total Count
      const total = await Event.countDocuments({ organizer: auth?.organization_id });

      return {
        success: true,
        status: 200,
        message: "Event list",
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        data: result,
      };

    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  getEventById: async (params, auth) => {
    try {

      const event = await Event.findById({ _id: params.id, organizer: auth?.organization_id })
        .populate("organizer", "name contact_phone").lean();

      if (!event) {
        return {
          success: false,
          status: 404,
          message: "Event not found",
        };
      }

      return {
        success: true,
        status: 200,
        message: "Event details",
        data: { ...event, special_ticket: 1000 },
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

  updateEvent: async (params, body, auth) => {
    try {
      const checkEvent = await Event.findById({ _id: params.id })
      if (!checkEvent) {
        return {
          success: false,
          status: 404,
          message: "Event not found",
        };
      }
      const updateObj = {
        slug: body?.name ? commonFunc.toSlug(body?.name) : checkEvent?.slug,
        ...body,
        updated_by: auth._id
      }
      const event = await Event.findByIdAndUpdate(
        { _id: params.id },
        {
          $set: updateObj,
        },
        {
          new: true,
        }
      );

      return {
        success: true,
        status: 200,
        message: "Event updated successfully",
        data: event,
      };

    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  deleteEvent: async (params, body, auth) => {
    try {
      const checkEvent = await Event.findById({ _id: params.id })
      if (!checkEvent) {
        return {
          success: false,
          status: 404,
          message: "Event not found",
        };
      }
      if (checkEvent?.total_sold > 0) {
        return {
          success: false,
          status: 404,
          message: "You can not delete event ticket after sold started",
        };
      }
      const checkPass = await bcrypt.compare(body.password, auth.password);
      if (checkPass == true) {
        const event = await Event.findByIdAndDelete({ _id: params.id });
        return {
          success: true,
          status: 200,
          message: "Event deleted successfully",
        };
      } else {
        obj = {
          success: false,
          status: 400,
          message: errorMessage.CHECK_PASSWORD,
        }
        return obj;
      }


    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  publicEvent: async (query) => {
    try {

      // Pagination
      const page = parseInt(query.page) || 1;
      const limit = parseInt(query.limit) || 10;
      const skip = (page - 1) * limit;


      const events = await Event.aggregate([
        { $match: Event.publicVisibility() },
        {
          $lookup: {
            from: "zones", // MongoDB collection name
            localField: "_id",
            foreignField: "eventId",
            as: "zones"
          }
        },
        {
          $addFields: {
            lowestPrice: { $min: "$zones.price" }
          }
        },
        {
          $sort: {
            createdAt: -1
          }
        },
        {
          $lookup: {
            from: "organizations", // organizer collection name
            localField: "organizer",
            foreignField: "_id",
            as: "organizer"
          }
        },
        {
          $unwind: {
            path: "$organizer",
            preserveNullAndEmptyArrays: true
          }
        },
        {
          $project: {
            name: 1,
            slug: 1,
            description: 1,
            category: 1,
            main_image: 1,
            g_images: 1,
            venue_name: 1,
            address: 1,
            city: 1,
            state: 1,
            location_link: 1,
            start_date: 1,
            end_date: 1,
            booking_start: 1,
            booking_end: 1,
            t_c: 1,
            createdAt: 1,
            price: {
              $ifNull: ["$lowestPrice", 0]
            },
            organization: {
              _id: 1,
              name: "$organizer.name",
              contact_phone: "$organizer.contact_phone"
            }
          }
        }
      ]);

      // Total Count
      const total = await Event.countDocuments();

      return {
        success: true,
        status: 200,
        message: "Event list",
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

  publicGetEventById: async (params, auth) => {
    try {

      const [event, zones] = await Promise.all([
        Event.findOne({ _id: params.id, ...Event.publicVisibility() })
          .populate("organizer", "name contact_phone"),
        Zone.find(
          { eventId: params.id },
          "zoneName slug main_image g_images description price status"
        )
      ]);

      if (!event) {
        return {
          success: false,
          status: 404,
          message: "Event not found",
        };
      }

      const result = {
        ...event.toObject(),
        zones
      };

      return {
        success: true,
        status: 200,
        message: "Event details",
        data: result,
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

  assignEvent: async (params, body, auth) => {
    try {
      const { eventId } = body;
      const userId = params.id;
      const assignBy = auth?._id;

      const findEvent = await Event.findById(eventId);
      if (!findEvent) return { success: false, status: 400, message: "Event not found" };

      // Check user is already assigned to this event
      const alreadyAssigned = await AssignEvent.findOne({ event_id: eventId, user_id: userId });
      if (alreadyAssigned) return { success: false, status: 400, message: "User is already assigned to this event" };

      // Assign event to user
      const addUser = await AssignEvent.create({ event_id: eventId, user_id: userId, assign_by: assignBy });
      return { success: true, status: 201, message: "Event assigned successfully", data: addUser };

    } catch (error) {
      console.error("assignEvent error:", error);
      return {
        status: false,
        message: "Something went wrong",
        error: "Something went wrong"
      };
    }
  },

  deleteAssignEvent: async (params, auth) => {
    try {
      const id = params.id;
      if (auth.role == "staff") {
        return { success: false, status: 400, message: "You cannot Remove Event" };
      }

      const deleteAssigned = await AssignEvent.findByIdAndDelete({ _id: id });
      return { success: true, status: 200, message: "User assigned event deleted" };

    } catch (error) {
      console.error("Delete Assign Event error:", error);
      return {
        status: false,
        message: "Something went wrong",
        error: "Something went wrong"
      };
    }
  },

  getAssignEvent: async (query, auth) => {
    try {
      const { userId, eventId } = query
      const filter = {}

      if (auth.role != "staff") {
        if (userId) { filter["user_id"] = userId }
        if (eventId) { filter["event_id"] = eventId }

      } else if (auth.role == "staff") {
        if (eventId) { filter["event_id"] = eventId }
        filter["user_id"] = auth._id

      }
      const findAssign = await AssignEvent.find(filter).populate([
        { path: "event_id", select: "_id name slug description category main_image " },
        { path: "user_id", select: "_id name" },
        { path: "assign_by", select: "_id name" }
      ]);;
      return { success: true, status: 201, message: "Fetch Event assigned", data: findAssign };

    } catch (error) {
      console.error("Delete Assign Event error:", error);
      return {
        status: false,
        message: "Something went wrong",
        error: "Something went wrong"
      };
    }
  }

};

module.exports = eventService;
