const Organizer = require("../../model/organizer.model");
const Auth = require("../../model/auth.model");
const commonFunc = require("../../common/commonFunction");
const Ticket = require("../../model/ticket.model");
const Event = require("../../model/event.model");
const Zone = require("../../model/zone.model");
const mongoose = require("mongoose");
const Book = require("../../model/booking.model");
const AddTicket = require("../../model/addticket");
const AddTicketHistory = require("../../model/addtickethistory");

const organizerService = {
  createOrganizer: async (body, auth) => {
    let obj = {};
    try {
      const authRole = auth.role == "organizer";
      if (!authRole) {
        obj = {
          success: false,
          status: 400,
          message: "You don't have permission",
        };
      }
      const checkOrg = await Organizer.findOne({ authId: auth._id });
      if (checkOrg == null) {
        const orgId = await commonFunc.uniqueNumber("org");

        const organizer = await Organizer.create({
          orgId: orgId,
          authId: auth._id,
          ...body,
        });
        await Auth.findByIdAndUpdate(
          { _id: auth._id },
          {
            organization_id: organizer?._id,
          },
          { new: true },
        );

        obj = {
          success: true,
          status: 201,
          message: "Organizer created successfully",
          data: organizer,
        };

        return obj;
      } else {
        obj = {
          success: true,
          status: 400,
          message: "Organizer already create",
        };

        return obj;
      }
    } catch (error) {
      obj = {
        success: false,
        status: 400,
        message: "Something went wrong",
      };

      return obj;
    }
  },

  updateOrganizer: async (params, body) => {
    try {
      const checkOrg = await Organizer.findById({ _id: params.id });
      if (!checkOrg) {
        return {
          success: false,
          status: 404,
          message: "Organizer not found",
        };
      }

      const organizer = await Organizer.findByIdAndUpdate(
        { _id: params.id },
        { $set: body },
        { new: true },
      );

      return {
        success: true,
        status: 200,
        message: "Organizer updated successfully",
        data: organizer,
      };
    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went Wrong",
      };
    }
  },

  getOrganizer: async (params, auth) => {
    let obj = {};

    try {
      const organizer = await Organizer.findById(auth.organization_id);

      if (!organizer) {
        return {
          success: false,
          status: 404,
          message: "Organizer not found",
        };
      }

      return {
        success: true,
        status: 200,
        message: "Organizer details",
        data: organizer,
      };
    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  getAllOrganizers: async () => {
    let obj = {};

    try {
      const organizers = await Organizer.find().sort({ createdAt: -1 });

      return {
        success: true,
        status: 200,
        message: "Organizer list",
        data: organizers,
      };
    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  deleteOrganizer: async (organizerId) => {
    try {
      const organizer = await Organizer.findOneAndDelete({
        organizerId,
      });

      if (!organizer) {
        return {
          success: false,
          status: 404,
          message: "Organizer not found",
        };
      }

      return {
        success: true,
        status: 200,
        message: "Organizer deleted successfully",
      };
    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  createFreeTicket: async (body, auth) => {
    try {
      const ticket_number = await commonFunc.uniqueNumber("ticket");
      const createBody = {
        ticket_number,
        date: event_date,
        isFree: true,
        ...body,
      };
      delete createBody.event_date;

      const saveTicket = await Ticket.create(createBody);

      return {
        success: true,
        status: 200,
        message: "Ticket create successfully",
        data: saveTicket,
      };
    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  manageAllTicket: async (query, auth) => {
    try {
      const page = parseInt(query.page) || 1;
      const limit = parseInt(query.limit) || 10;
      const skip = (page - 1) * limit;

      const authId = auth?.organization_id;
      // const authId = auth?.role == "organizer" ? auth._id : auth?.org_id
      // const getTickets = await Ticket.find({ organizer: authId })
      //   .skip(skip)
      //   .limit(limit)
      //   .populate([
      //     { path: "authId", select: "userId name phone", },
      //     { path: "eventId", select: "name slug category main_image ", },
      //     { path: "zoneId", select: "zoneName slug main_image", },
      //   ])
      //   .select("paymentId orderId ticket_number person status bookId organizer").lean();

      const filter = { organizer: authId };
      if (query?.eventId) {
        filter["eventId"] = new mongoose.Types.ObjectId(query?.eventId);
      }
      if (query?.zoneId) {
        filter["zoneId"] = new mongoose.Types.ObjectId(query?.zoneId);
      }
      if (query?.isFree) {
        filter["isFree"] = query?.isFree == "true" ? true : false;
      }

      const getTickets = await Ticket.aggregate([
        {
          $match: filter,
        },

        // Latest tickets first
        {
          $sort: {
            createdAt: -1,
            _id: -1,
          },
        },

        {
          $facet: {
            data: [
              {
                $skip: skip,
              },
              {
                $limit: limit,
              },

              // User
              {
                $lookup: {
                  from: "users",
                  localField: "authId",
                  foreignField: "_id",
                  pipeline: [
                    {
                      $project: {
                        userId: 1,
                        name: 1,
                        phone: 1,
                      },
                    },
                  ],
                  as: "user",
                },
              },

              // Event
              {
                $lookup: {
                  from: "events",
                  localField: "eventId",
                  foreignField: "_id",
                  pipeline: [
                    {
                      $project: {
                        name: 1,
                        slug: 1,
                        category: 1,
                        main_image: 1,
                      },
                    },
                  ],
                  as: "event",
                },
              },

              // Zone
              {
                $lookup: {
                  from: "zones",
                  localField: "zoneId",
                  foreignField: "_id",
                  pipeline: [
                    {
                      $project: {
                        zoneName: 1,
                        slug: 1,
                        main_image: 1,
                      },
                    },
                  ],
                  as: "zone",
                },
              },

              {
                $unwind: {
                  path: "$user",
                  preserveNullAndEmptyArrays: true,
                },
              },

              {
                $unwind: {
                  path: "$event",
                  preserveNullAndEmptyArrays: true,
                },
              },

              {
                $unwind: {
                  path: "$zone",
                  preserveNullAndEmptyArrays: true,
                },
              },

              // Flat object
              {
                $project: {
                  _id: 1,

                  userId: "$user.userId",
                  userName: "$user.name",
                  phone: "$user.phone",

                  eventId: "$event._id",
                  eventName: "$event.name",
                  eventSlug: "$event.slug",
                  eventCategory: "$event.category",
                  eventImage: "$event.main_image",

                  zoneId: "$zone._id",
                  zoneName: "$zone.zoneName",
                  zoneSlug: "$zone.slug",
                  zoneImage: "$zone.main_image",

                  paymentId: 1,
                  orderId: 1,
                  isFree: 1,
                  ticket_number: 1,
                  person: 1,
                  status: 1,
                  organizer: 1,
                  createdAt: 1,
                },
              },
            ],

            // Total count
            total: [
              {
                $count: "count",
              },
            ],
          },
        },
      ]);
      const total = getTickets[0]["total"][0]?.count || 0;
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
        data: getTickets[0]["data"] || [],
      };
    } catch (error) {
      console.log(":::error::::", error.message);
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  manageAnalytics: async (params, query, auth) => {
    try {
      const authId = auth?.organization_id;

      const result = await Event.aggregate([
        {
          $match: {
            organizer: authId,
          },
        },

        // Get zones + free tickets statistics
        {
          $lookup: {
            from: "zones",
            let: {
              eventId: "$_id",
              organizerId: "$organizer",
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$eventId", "$$eventId"] },
                      { $eq: ["$orgId", "$$organizerId"] },
                    ],
                  },
                },
              },
              {
                $count: "count",
              },
            ],
            as: "zoneStats",
          },
        },

        {
          $lookup: {
            from: "tickets",
            let: {
              eventId: "$_id",
              organizerId: "$organizer",
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$eventId", "$$eventId"] },
                      { $eq: ["$organizer", "$$organizerId"] },
                      { $eq: ["$isFree", true] },
                    ],
                  },
                },
              },
              {
                $count: "count",
              },
            ],
            as: "freeTicketStats",
          },
        },

        {
          $project: {
            _id: 1,
            eventId: 1,
            name: 1,

            total_zone: {
              $ifNull: [{ $arrayElemAt: ["$zoneStats.count", 0] }, 0],
            },

            total_capacity: 1,
            total_sold: 1,
            available_seats: 1,
            reserved_seats: 1,

            freeTicketCount: {
              $ifNull: [{ $arrayElemAt: ["$freeTicketStats.count", 0] }, 0],
            },
          },
        },

        // Add totals
        {
          $group: {
            _id: null,

            totalEvent: {
              $sum: 1,
            },

            totalZone: {
              $sum: "$total_zone",
            },

            events: {
              $push: {
                _id: "$_id",
                eventId: "$eventId",
                name: "$name",
                total_zone: "$total_zone",
                total_capacity: "$total_capacity",
                total_sold: "$total_sold",
                available_seats: "$available_seats",
                reserved_seats: "$reserved_seats",
                freeTicketCount: "$freeTicketCount",
              },
            },
          },
        },

        {
          $project: {
            _id: 0,
            totalEvent: 1,
            totalZone: 1,
            events: 1,
          },
        },
      ]);
      const data = result[0] || {
        totalEvent: 0,
        totalZone: 0,
        events: [],
      };

      return {
        success: true,
        status: 200,
        data,
      };
    } catch (error) {
      console.log(":::error::::", error.message);
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  manageAnalyticsEvent: async (params, query, auth) => {
    try {
      const authId = auth?.organization_id;
      const eventId = params?.eventId;

      const zones = await Zone.find(
        {
          eventId: eventId,
          orgId: authId,
        },
        {
          _id: 1,
          zoneId: 1,
          zoneName: 1,
          status: 1,
          totalCapacity: 1,
          availableSeats: 1,
          soldSeats: 1,
          holdQuantity: 1,
        },
      ).lean();

      return {
        success: true,
        status: 200,
        zones,
      };
    } catch (error) {
      console.log(":::error::::", error.message);
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  dashboard: async (auth) => {
    try {
      const authId = auth?.organization_id;

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);

      const [revenueResult, eventResult, activeEvent, todayCheckIn] =
        await Promise.all([
          // Total Revenue
          Book.aggregate([
            { $match: { organizer: authId } },
            { $group: { _id: null, total: { $sum: "$totalAmount" } } },
            { $project: { _id: 0, total: { $ifNull: ["$total", 0] } } },
          ]),

          // Total Sold
          Event.aggregate([
            { $match: { organizer: authId } },
            { $group: { _id: null, total: { $sum: "$total_sold" } } },
            { $project: { _id: 0, total: { $ifNull: ["$total", 0] } } },
          ]),

          // Active Events
          Event.countDocuments({
            organizer: authId,
            status: "published",
          }),

          // Today's Check-in
          Ticket.countDocuments({
            scanned_date: {
              $gte: startOfDay,
              $lte: endOfDay,
            },
          }),
        ]);

      return {
        status: 200,
        success: true,
        dashboard: {
          revenue: revenueResult[0]?.total || 0,
          totalSold: eventResult[0]?.total || 0,
          activeEvent: activeEvent || 0,
          todayCheckIn: todayCheckIn || 0,
        },
      };
    } catch (error) {
      console.log(":::error::::", error.message);

      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  addTicket: async (body, auth) => {
    try {
      if (auth?.role != "superadmin") {
        return {
          success: false,
          status: 400,
          message: "You don't have access",
        };
      }
      const findLast = await AddTicket.findOne({ authId: body.authId });

      if (findLast == null) {
        await AddTicket.create({
          authId: body.authId,
          qty: Number(body.qty),
          created_by: auth._id,
        });
        await AddTicketHistory.create({
          authId: body.authId,
          action: "in",
          current_qty: Number(body.qty),
          new_qty: 0,
          created_by: auth._id,
        });
      } else {
        await AddTicket.findOneAndUpdate(
          { authId: body.authId },
          {
            qty: findLast?.qty + Number(body.qty),
            updated_by: auth._id,
          },
          { new: true },
        );
        await AddTicketHistory.create({
          authId: body.authId,
          action: "in",
          current_qty: findLast?.qty,
          new_qty: findLast?.qty + Number(body.qty),
          created_by: auth._id,
        });
      }

      const findOrg = await AddTicket.findOne({ authId: body.authId });

      return {
        status: 200,
        success: true,
        findOrg,
      };
    } catch (error) {
      console.log(":::error::::", error);

      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  getTicket: async (auth) => {
    try {
      const freeTicket = await AddTicket.findOne({
        authId: auth._id,
      });
      // if (!freeTicket) {
      //   return {
      //     success: false,
      //     status: 400,
      //     message: "Auth Not Found",
      //   };
      // }

      return {
        status: 200,
        success: true,
        ticket: freeTicket,
      };
    } catch (error) {
      console.log(":::error::::", error);

      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  transferAdmin: async (body, auth) => {
    try {
      const freeTicket = await AddTicket.findOne({
        authId: auth._id,
      });
      if (!freeTicket) {
        return {
          success: false,
          status: 400,
          message: "Auth Not Found",
        };
      }
      const qty = Number(body?.qty);
      const newQty = Number(freeTicket?.qty) - qty;
      if (freeTicket?.qty >= qty) {
        await AddTicket.findByIdAndUpdate(
          { _id: freeTicket._id },
          { qty: newQty, eventId: body?.eventId, zoneId: body?.zoneId, updated_by: auth._id },
          { new: true },
        );
        await AddTicketHistory.create({
          authId: body?.authId,
          action: "out",
          current_qty: freeTicket?.qty,
          new_qty: newQty,
          eventId: body?.eventId,
          zoneId: body?.zoneId,
          created_by: auth._id,
        });

        await AddTicket.create({
          authId: body?.authId,
          eventId: body?.eventId,
          zoneId: body?.zoneId,
          qty: qty,
          created_by: auth._id,
        });
      } else {
        return {
          success: false,
          status: 400,
          message: `Transfer Only ${freeTicket?.qty}`,
        };
      }

      const findTicket = await AddTicket.findOne({ authId: body?.authId });

      return {
        status: 200,
        success: true,
        ticket: findTicket,
      };
    } catch (error) {
      console.log(":::error::::", error);

      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  returnTicket: async (body, auth) => {
    try {
      const findHistory = await AddTicket.findOne({ created_by: auth._id });

      const qty = body?.qty;
      console.log(">>>>>>", findHistory?.qty - qty, findHistory._id)
      // const updateOty = await AddTicket.findByIdAndUpdate(findHistory._id, { qty: findHistory?.qty - qty, updated_by: body.returnId })
      // await AddTicketHistory.create({
      //   authId: findHistory?.authId,
      //   action: "out",
      //   current_qty: findHistory?.qty,
      //   new_qty: findHistory?.qty - qty,
      //   eventId: findHistory?.eventId,
      //   zoneId: findHistory?.zoneId,
      //   created_by: findHistory.created_by,
      // });
      // const findParant = await AddTicket.findOne({ authId: auth._id })
      // const updateParent = await AddTicket.findOneAndUpdate({ authId: findHistory.created_by }, { qty: findParant?.qty + (findHistory?.qty - qty) })
      // await AddTicketHistory.create({
      //   authId: auth._id,
      //   action: "in",
      //   current_qty: findParant?.qty,
      //   new_qty: findParant?.qty + (findHistory?.qty - qty),
      //   eventId: findHistory?.eventId,
      //   zoneId: findHistory?.zoneId,
      //   created_by: auth._id,
      // });

      return {
        status: 200,
        success: true,
        ticket: findHistory,
      };
    } catch (error) {
      console.log(":::error::::", error);

      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },
};

module.exports = organizerService;
