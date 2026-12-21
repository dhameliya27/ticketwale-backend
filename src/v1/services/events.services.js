const { Types } = require("mongoose");
const { withOrganizerWrite } = require("../utils/organizerOperations");
const Event = require("../../../model/event.model");
const Organization = require("../../../model/organizer.model");
const Category = require("../models/eventCategory");
const { EVENT_STATUS } = require("../constants/events");
const { WEBSITE_ROLES } = require("../constants/roles");
const {
  reserveCategory,
  releaseCategory,
} = require("../utils/eventCategories");
const {
  EventImageError,
  prepareImages,
  writeImages,
  removeImages,
} = require("../utils/eventImages");
const {
  failure,
  success,
  storageFailure,
  queryTimeout,
  searchFilter,
  listPage,
} = require("../utils/management");

const notFound = () => failure(404, "Event not found.");
const organizerScope = (user) =>
  user.role === WEBSITE_ROLES.ORGANIZER ? user.organization.id : undefined;
const asId = (id) => new Types.ObjectId(id);
const scope = (organizationId) =>
  organizationId ? { organizer: asId(organizationId) } : {};
const relations = [
  {
    $lookup: {
      from: Organization.collection.name,
      localField: "organizer",
      foreignField: "_id",
      as: "organizationRow",
      pipeline: [{ $project: { name: 1 } }],
    },
  },
  {
    $lookup: {
      from: Category.collection.name,
      localField: "event_category_id",
      foreignField: "_id",
      as: "categoryRow",
      pipeline: [{ $project: { name: 1 } }],
    },
  },
];
const eventSummary = (total, rows = []) => ({
  total,
  draft: rows.find((row) => row._id === EVENT_STATUS.DRAFT)?.total ?? 0,
  published: rows.find((row) => row._id === EVENT_STATUS.PUBLISHED)?.total ?? 0,
});

function eventInfo(row) {
  return {
    id: String(row._id),
    name: row.name,
    description: row.description,
    categoryId: row.event_category_id ? String(row.event_category_id) : null,
    category: row.categoryRow?.[0]?.name ?? row.category ?? null,
    organizationId: String(row.organizer),
    organization: row.organizationRow?.[0]?.name ?? null,
    mainImage: row.main_image ?? null,
    galleryImage: row.g_images?.[0] ?? null,
    venueName: row.venue_name,
    city: row.city,
    state: row.state,
    locationLink: row.location_link,
    address: row.address,
    startsAt: row.start_date,
    endsAt: row.end_date,
    bookingStartsAt: row.booking_start,
    bookingEndsAt: row.booking_end,
    status: row.status ?? null,
    refundPolicy: row.refund_policy ?? null,
  };
}

async function findEvent(id, organizationId) {
  const [row] = await Event.aggregate([
    { $match: { _id: asId(id), ...scope(organizationId) } },
    ...relations,
  ]).option({ maxTimeMS: queryTimeout });
  return row;
}

exports.getAllEvents = async (query, user) => {
  try {
    const own = organizerScope(user);
    if (own && query.organizationId && own !== query.organizationId)
      return failure(403, "Organization access denied.");
    const filter = {
      ...scope(own ?? query.organizationId),
      ...(query.status ? { status: query.status } : {}),
    };
    if (query.categoryId) {
      const category = await Category.findById(query.categoryId)
        .select("names")
        .maxTimeMS(queryTimeout)
        .lean();
      if (!category)
        return success(200, "Events fetched.", {
          items: [],
          page: query.page,
          pageSize: query.pageSize,
          total: 0,
          summary: eventSummary(0),
        });
      const legacyNames = category.names.map(
        (name) =>
          new RegExp(
            "^" + searchFilter(name, ["category"]).$or[0].category.$regex + "$",
            "i",
          ),
      );
      filter.$or = [
        { event_category_id: category._id },
        { event_category_id: null, category: { $in: legacyNames } },
      ];
    }
    const stages = [
      { $match: filter },
      ...relations,
      {
        $match: searchFilter(query.q, [
          "name",
          "category",
          "categoryRow.name",
          "venue_name",
          "city",
          "organizationRow.name",
        ]),
      },
    ];
    const { breakdown, ...page } = await listPage(
      Event,
      stages,
      { __v: 0 },
      query,
      eventInfo,
      "$status",
    );
    return success(200, "Events fetched.", {
      ...page,
      summary: eventSummary(page.total, breakdown),
    });
  } catch {
    return storageFailure("getAllEvents");
  }
};

exports.getEventById = async (id, user) => {
  try {
    const row = await findEvent(id, organizerScope(user));
    return row ? success(200, "Event fetched.", eventInfo(row)) : notFound();
  } catch {
    return storageFailure("getEventById");
  }
};

function fields(body, category, principalId) {
  return {
    name: body.name,
    description: body.description,
    category: category.name,
    event_category_id: category._id,
    venue_name: body.venueName,
    city: body.city,
    state: body.state,
    location_link: body.locationLink,
    address: body.address,
    start_date: body.startsAt,
    end_date: body.endsAt,
    booking_start: body.bookingStartsAt,
    booking_end: body.bookingEndsAt,
    status: body.status,
    refund_policy: body.refundPolicy,
    updated_by: principalId,
  };
}

function uncertainWrite(error) {
  // A server rejection has a numeric code. Transport and timeout failures can leave the outcome unknown.
  return !(
    ["ValidationError", "CastError", "StrictModeError"].includes(error.name) ||
    (error.name === "MongoServerError" &&
      typeof error.code === "number" &&
      ![50, 64, 91, 189, 262, 11600, 11602].includes(error.code))
  );
}

async function persistEvent(body, files, organization, principalId, previous) {
  const images = await prepareImages(files);
  if (!previous && (!images.main || !images.gallery))
    return failure(400, "Main and gallery images are required.");
  const id = previous?._id ?? new Types.ObjectId();
  const operationId = new Types.ObjectId();
  const category = await reserveCategory(body.categoryId, operationId);
  if (!category) return failure(400, "Select an available event category.");
  const written = {};
  let retainFiles = false;
  let retainReservation = false;
  try {
    await writeImages(organization._id, id, images, written);
    const values = fields(body, category, principalId);
    if (written.main) values.main_image = written.main;
    if (written.gallery)
      values.g_images = [
        written.gallery,
        ...(previous?.g_images ?? []).slice(1),
      ];
    let row;
    try {
      if (previous) {
        row = await Event.findOneAndUpdate(
          {
            _id: id,
            organizer: organization._id,
            __v: previous.__v ?? { $exists: false },
            updatedAt: previous.updatedAt ?? { $exists: false },
          },
          { $set: values, $inc: { __v: 1 } },
          { new: true, runValidators: true },
        )
          .maxTimeMS(queryTimeout)
          .lean();
      } else {
        const slug =
          body.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "event";
        row = await Event.create({
          ...values,
          _id: id,
          organizer: organization._id,
          eventId: "EVT_" + id,
          slug: slug + "-" + id,
          created_by: principalId,
        });
        row = row.toObject();
      }
    } catch (error) {
      retainFiles = retainReservation = uncertainWrite(error);
      throw error;
    }
    if (!row)
      return failure(409, "The event changed. Reopen it before saving.");
    retainFiles = true;
    if (previous)
      await removeImages(organization._id, id, {
        main: written.main ? previous.main_image : undefined,
        gallery: written.gallery ? previous.g_images?.[0] : undefined,
      });
    return success(
      previous ? 200 : 201,
      previous ? "Event updated." : "Event created.",
      eventInfo({
        ...row,
        organizationRow: [organization],
        categoryRow: [category],
      }),
    );
  } finally {
    if (!retainFiles) await removeImages(organization._id, id, written);
    if (!retainReservation) {
      await releaseCategory(category._id, operationId).catch(() =>
        console.error("Could not release an event category reservation."),
      );
    }
  }
}

exports.createEvent = async (body, files, user, principalId) => {
  try {
    const own = organizerScope(user);
    if (own && body.organizationId && own !== body.organizationId)
      return failure(403, "Organization access denied.");
    const organizationId = own ?? body.organizationId;
    if (!organizationId) return failure(400, "Select an organization.");
    return await withOrganizerWrite(organizationId, async () => {
      const organization = await Organization.findById(organizationId)
        .select("name")
        .maxTimeMS(queryTimeout)
        .lean();
      if (!organization) return failure(400, "Select an available organization.");
      return await persistEvent(body, files, organization, principalId);
    });
  } catch (error) {
    return error instanceof EventImageError
      ? failure(400, error.message)
      : storageFailure("createEvent");
  }
};

exports.updateEvent = async (id, body, files, user, principalId) => {
  try {
    const first = await findEvent(id, organizerScope(user));
    if (!first) return notFound();
    return await withOrganizerWrite(first.organizer, async () => {
      const previous = await findEvent(id, String(first.organizer));
      if (!previous) return notFound();
      if (
        body.organizationId &&
        body.organizationId !== String(previous.organizer)
      )
        return failure(403, "An event cannot be moved to another organization.");
      const organization = previous.organizationRow[0];
      if (!organization)
        return failure(400, "The event organization is unavailable.");
      return await persistEvent(body, files, organization, principalId, previous);
    });
  } catch (error) {
    return error instanceof EventImageError
      ? failure(400, error.message)
      : storageFailure("updateEvent");
  }
};
