const Event = require("../../../model/event.model");
const mongoose = require("mongoose");

const eventService = {
  home: async (query) => {
    try {

      // Pagination
      const page = parseInt(query.page) || 1;
      const limit = parseInt(query.limit) || 10;
      const skip = (page - 1) * limit;
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const events = await Event.aggregate([
        // Today and future
        {
          $match: {
            ...Event.publicVisibility(),
            start_date: {
              $gte: startOfToday
            }
          }
        },

        // Sort
        // {
        //   $sort: {
        //     start_date: 1
        //   }
        // },

        // Common pagination
        {
          $skip: skip
        },
        {
          $limit: limit
        },

        // Organizer
        {
          $lookup: {
            from: "organizations",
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

        { $project: { "organizer.contact_email": 0 } },

        // Split into arrays
        {
          $facet: {
            isBanner: [
              {
                $match: {
                  isBanner: true
                }
              }
            ],

            isTicket: [
              {
                $match: {
                  isTicket: true
                }
              }
            ],

            isTrending: [
              {
                $match: {
                  isTrending: true
                }
              }
            ],

            isSport: [
              {
                $match: {
                  isSport: true
                }
              }
            ]
          }
        }
      ]);
      // const events = await Event.aggregate([
      //   {
      //     $match: {
      //       start_date: {
      //         $gte: startOfToday
      //       }
      //     }
      //   },
      //   // Sort events first
      //   {
      //     $sort: {
      //       start_date: 1
      //     }
      //   },

      //   // Pagination
      //   {
      //     $skip: skip
      //   },
      //   {
      //     $limit: limit
      //   },

      //   // Populate organizer manually
      //   {
      //     $lookup: {
      //       from: "organizations", // Check your actual MongoDB collection name
      //       localField: "organizer",
      //       foreignField: "_id",
      //       as: "organizer"
      //     }
      //   },

      //   {
      //     $unwind: {
      //       path: "$organizer",
      //       preserveNullAndEmptyArrays: true
      //     }
      //   },

      //   // Group
      //   {
      //     $group: {
      //       _id: {
      //         isBanner: "$isBanner",
      //         isTicket: "$isTicket",
      //         isTrending: "$isTrending",
      //         isSport: "$isSport"
      //       },
      //       events: {
      //         $push: "$$ROOT"
      //       }
      //     }
      //   },

      //   // Response structure
      //   {
      //     $project: {
      //       _id: 0,
      //       isBanner: "$_id.isBanner",
      //       isTicket: "$_id.isTicket",
      //       isTrending: "$_id.isTrending",
      //       isSport: "$_id.isSport",
      //       events: 1
      //     }
      //   }
      // ]);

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

  getAllEvents: async (query) => {
    try {

      // Pagination
      const page = parseInt(query.page) || 1;
      const limit = parseInt(query.limit) || 10;
      const skip = (page - 1) * limit;
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const filter = {
        start_date: {
          $gte: startOfToday
        }
      }
      if (query?.category) { filter["category"] = query?.category }
      if (query?.lat) { filter["lat"] = query?.lat }
      if (query?.long) { filter["long"] = query?.long }
      if (query?.city) { filter["city"] = query?.city }
      if (query?.state) { filter["state"] = query?.state }
      if (query?.status) { filter["status"] = query?.status }

      // Search
      if (query?.search?.trim()) {
        const search = query.search.trim();

        filter.$or = [
          { name: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
          { city: { $regex: search, $options: "i" } },
          { state: { $regex: search, $options: "i" } },
          { category: { $regex: search, $options: "i" } }
        ];
      }

      const events = await Event.aggregate([
        {
          $match: { $and: [filter, Event.publicVisibility()] }
        },

        // Get lowest zone price
        {
          $lookup: {
            from: "zones",
            let: { eventId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: ["$eventId", "$$eventId"]
                  }
                }
              },
              {
                $group: {
                  _id: null,
                  lowestPrice: {
                    $min: "$price"
                  }
                }
              }
            ],
            as: "zonePrice"
          }
        },

        // Add lowestPrice
        {
          $addFields: {
            lowestPrice: {
              $ifNull: [
                { $arrayElemAt: ["$zonePrice.lowestPrice", 0] },
                0
              ]
            }
          }
        },

        // Populate organizer
        {
          $lookup: {
            from: "organizations",
            localField: "organizer",
            foreignField: "_id",
            pipeline: [
              {
                $project: {
                  name: 1,
                  contact_phone: 1
                }
              }
            ],
            as: "organizer"
          }
        },

        // Convert organizer array to object
        {
          $unwind: {
            path: "$organizer",
            preserveNullAndEmptyArrays: true
          }
        },

        // Remove temporary field
        {
          $project: {
            zonePrice: 0
          }
        },

        // Sort
        {
          $sort: {
            start_date: 1
          }
        },

        // Pagination
        {
          $skip: skip
        },
        {
          $limit: limit
        }
      ]);
      // Total Count
      const total = await Event.countDocuments(filter);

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

  // getAllEvents: async (query) => {
  //   try {

  //     // Pagination
  //     const page = parseInt(query.page) || 1;
  //     const limit = parseInt(query.limit) || 10;
  //     const skip = (page - 1) * limit;
  //     const startOfToday = new Date();
  //     startOfToday.setHours(0, 0, 0, 0);

  //     const filter = {
  //       start_date: {
  //         $gte: startOfToday
  //       }
  //     }
  //     if(query?.category){
  //       filter["category"] = query?.category
  //     }

  //     const events = await Event.find(filter)
  //       .populate("organizer", "name contact_phone ")
  //       .sort({ start_date: 1 })
  //       .skip(skip)
  //       .limit(limit);

  //     // Total Count
  //     const total = await Event.countDocuments(filter);

  //     return {
  //       success: true,
  //       status: 200,
  //       message: "Event list",
  //       pagination: {
  //         total,
  //         page,
  //         limit,
  //         totalPages: Math.ceil(total / limit),
  //       },
  //       data: events,
  //     };

  //   } catch (error) {
  //     return {
  //       success: false,
  //       status: 400,
  //       message: "Something went wrong",
  //     };
  //   }
  // },

  getEventById: async (params) => {
    try {

      const event = await Event.aggregate([
        {
          $match: {
            _id: new mongoose.Types.ObjectId(params.id),
            ...Event.publicVisibility()
          }
        },

        // Organizer
        {
          $lookup: {
            from: "organizations",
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

        { $project: { "organizer.contact_email": 0 } },

        // All zones for this event
        {
          $lookup: {
            from: "zones",
            localField: "_id",
            foreignField: "eventId",
            as: "zones"
          }
        }
      ]);

      if (!event.length) {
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
        data: event,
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

module.exports = eventService;
