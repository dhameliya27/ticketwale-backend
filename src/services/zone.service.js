const Zone = require("../../model/zone.model");
const Event = require("../../model/event.model");
const Organizer = require("../../model/organizer.model");
const commonFunc = require("../../common/commonFunction");
const errorMessage = require("../../common/errorMessage");
const bcrypt = require("bcrypt");
const inventory = require("./bookingInventory.services");

const eventService = {
  createZone: async (body, auth) => {
    try {

      const organizer = await Organizer.findById(auth?.organization_id);
      if (!organizer) {
        return { success: false, status: 404, message: "Organization not found", };
      }

      const checkEvent = await Event.findOne({ _id: body?.eventId, organizer: auth?.organization_id })
      if (!checkEvent) {
        return { success: false, status: 404, message: "Event not found", };
      }

      const checkZone = await Zone.findOne({ zoneName: body?.zoneName, orgId: auth?.organization_id, eventId: body?.eventId })
      if (checkZone != null) {
        return { success: false, status: 404, message: "Zone already exits", };
      }
      const categories = (body.ticketCategories ?? []).map(item => ({ ...item, totalQuantity: Number(item.totalQuantity ?? 0), soldQuantity: 0, holdQuantity: 0, availableQuantity: Number(item.totalQuantity ?? 0) }));
      if (categories.some(category => !Number.isSafeInteger(category.totalQuantity) || category.totalQuantity < 0)) {
        return { success: false, status: 400, message: "Invalid ticket category capacity." };
      }
      let totalCapacityCount = 0
      if (!categories.length) {
        if (body?.totalCapacity && body?.totalCapacity > 0) {
          totalCapacityCount = body?.totalCapacity
        }
      } else {
        const categoryTypes = new Set();
        for (const category of categories) {

          if (!category.name) {
            return {
              success: false,
              status: 400,
              message: "Ticket category name is required"
            };
          }

          if (Number(category.price) < 0) {
            return {
              success: false,
              status: 400,
              message: `Invalid price for ${category.name}`
            };
          }

          // Prevent duplicate category type
          // if (categoryTypes.has(category.type)) {
          //   return {
          //     success: false,
          //     status: 400,
          //     message: `${category.type} category already exists`
          //   };
          // }

          // categoryTypes.add(category.type);

          // ------------------------------------
          // Season Pass validation
          // ------------------------------------

          if (category.type === "SEASON_PASS") {

            if (!category.seasonPass?.enabled) {
              return {
                success: false,
                status: 400,
                message: "Season pass must be enabled"
              };
            }

            if (
              !category.seasonPass?.validFrom ||
              !category.seasonPass?.validUntil
            ) {
              return {
                success: false,
                status: 400,
                message: "Season pass validity dates are required"
              };
            }

            const validFrom = new Date(category.seasonPass.validFrom);
            const validUntil = new Date(category.seasonPass.validUntil);

            if (validFrom >= validUntil) {
              return {
                success: false,
                status: 400,
                message: "Season pass validUntil must be greater than validFrom"
              };
            }
          }
        }
        totalCapacityCount = categories.reduce((sum, v) => sum + (v.totalQuantity || 0), 0);
        // delete body.totalCapacity;
      }

      await Event.findByIdAndUpdate(
        body?.eventId,
        {
          $inc: {
            total_zone: 1,
            total_capacity: totalCapacityCount
          }
        },
        { new: true }
      )

      const zoneId = await commonFunc.uniqueNumber("zone");
      const zone = await Zone.create({
        slug: commonFunc.toSlug(body?.zoneName),
        ...body,
        ticketCategories: categories,
        totalCapacity: totalCapacityCount,
        availableSeats: totalCapacityCount,
        orgId: auth?.organization_id,
        zoneId,
        created_by: auth?._id
      });

      return {
        success: true,
        status: 201,
        message: "Zone created successfully",
        data: zone,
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

  updateZone: async (params, body, auth) => {
    try {
      const checkZone = await Zone.collection.findOne({ _id: new Zone.base.Types.ObjectId(params.id) });
      if (!checkZone) {
        return {
          success: false,
          status: 404,
          message: "Zone not found",
        };
      }
      const updates = { ...body, updated_by: auth._id };
      if (body.zoneName) updates.slug = commonFunc.toSlug(body.zoneName);
      if (body.ticketCategories || body.totalCapacity !== undefined) {
        const previous = new Map(checkZone.ticketCategories.map(row => [String(row._id), row]));
        const categories = [];
        const used = new Set();
        for (const item of body.ticketCategories ?? checkZone.ticketCategories) {
          const id = item._id ? String(item._id) : null;
          if (id && used.has(id)) return { success: false, status: 400, message: "Duplicate ticket category." };
          if (id) used.add(id);
          const stored = previous.get(id);
          const { soldQuantity, holdQuantity, availableQuantity, availableQty, ...fields } = item.toObject?.() ?? item;
          const total = Number(item.totalQuantity ?? stored?.totalQuantity ?? 0);
          const sold = stored?.soldQuantity ?? 0;
          const held = stored?.holdQuantity ?? 0;
          if (!Number.isSafeInteger(total) || total < sold + held ||
              (stored && stored.availableQuantity + sold + held !== stored.totalQuantity)) {
            return { success: false, status: 404, message: "Cannot decrease: not enough available tickets" };
          }
          categories.push({ ...stored, ...fields, totalQuantity: total,
            availableQuantity: total - sold - held, soldQuantity: sold, holdQuantity: held });
        }
        if ([...previous].some(([id, row]) => !used.has(id) && (row.soldQuantity > 0 || row.holdQuantity > 0))) {
          return { success: false, status: 400, message: "Cannot remove a category with held or sold tickets." };
        }
        updates.ticketCategories = categories;
        updates.totalCapacity = categories.length ? categories.reduce((sum, row) => sum + row.totalQuantity, 0) :
          body.totalCapacity ?? checkZone.totalCapacity ?? 0;
        updates.availableSeats = updates.totalCapacity - (checkZone.soldSeats ?? 0) - (checkZone.holdQuantity ?? 0);
        if (updates.availableSeats < 0) return { success: false, status: 400, message: "Not enough available tickets." };
      }
      const event = await Zone.findOneAndUpdate(inventory.legacyEditFilter(checkZone), { $set: updates }, { new: true });
      if (!event) return { success: false, status: 400, message: "Zone inventory changed. Refresh and retry." };
      const delta = (event.totalCapacity ?? 0) - (checkZone.totalCapacity ?? 0);
      if (delta) await Event.updateOne({ _id: checkZone.eventId }, { $inc: { total_capacity: delta } });

      return {
        success: true,
        status: 200,
        message: "Zone updated successfully",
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

  getZoneById: async (params, auth) => {
    try {

      const zone = await Zone.findById({ _id: params.id });

      if (!zone) {
        return {
          success: false,
          status: 404,
          message: "Zone not found",
        };
      }

      return {
        success: true,
        status: 200,
        message: "Zone details",
        data: zone,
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

  getAllZone: async (params, query, auth) => {
    try {
      // Pagination
      const page = parseInt(query.page) || 1;
      const limit = parseInt(query.limit) || 10;
      const skip = (page - 1) * limit;
      const zones = await Zone.find({ eventId: params.id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

      // Total Count
      const total = await Zone.countDocuments({ eventId: params.id });

      return {
        success: true,
        status: 200,
        message: "Zone list",
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        data: zones,
      };

    } catch (error) {
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },

  deleteZone: async (params, body, auth) => {
    try {
      const checkZone = await Zone.findById({ _id: params.id })
      if (!checkZone) {
        return {
          success: false,
          status: 404,
          message: "Zone not found",
        };
      }
      if (checkZone.soldSeats > 0 || checkZone.holdQuantity > 0) {
        return { success: false, status: 404, message: "You can not delete event ticket after sold started" };
      }
      if (!await bcrypt.compare(body.password, auth.password)) {
        return { success: false, status: 400, message: errorMessage.CHECK_PASSWORD };
      }
      const result = await Zone.collection.deleteOne(inventory.legacyEditFilter(checkZone));
      if (!result.deletedCount) return { success: false, status: 400, message: "Zone inventory changed. Refresh and retry." };
      await Event.updateOne({ _id: checkZone.eventId },
        { $inc: { total_zone: -1, total_capacity: -(checkZone.totalCapacity ?? 0) } });
      return { success: true, status: 200, message: "Zone deleted successfully" };

    } catch (error) {
      console.log(":::error::::", error)
      return {
        success: false,
        status: 400,
        message: "Something went wrong",
      };
    }
  },
};

module.exports = eventService;
