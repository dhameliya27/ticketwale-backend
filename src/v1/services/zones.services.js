const Zone = require("../../../model/zone.model");
const Organization = require("../../../model/organizer.model");
const Event = require("../../../model/event.model");
const { storageFailure, searchFilter } = require("../utils/management");
const w = require("../utils/workspace");

const projection = {
  zoneId: 1,
  zoneName: 1,
  status: 1,
  totalCapacity: 1,
  availableSeats: 1,
  soldSeats: 1,
  holdQuantity: 1,
  "ticketCategories._id": 1,
  "ticketCategories.name": 1,
  "ticketCategories.totalQuantity": 1,
  "ticketCategories.soldQuantity": 1,
  "ticketCategories.availableQuantity": 1,
  "ticketCategories.holdQuantity": 1,
  "ticketCategories.bookingStart": 1,
  "ticketCategories.bookingEnd": 1,
  "ticketCategories.price": 1,
  "ticketCategories.personsPerTicket": 1,
  "ticketCategories.isActive": 1,
  "ticketCategories.isEnabled": 1,
  "ticketCategories.isSeasonPass": 1,
  "ticketCategories.seasonPass": 1,
  eventId: 1,
  orgId: 1,
  "eventRow.name": 1,
  "orgRow.name": 1,
};

const stockFields = {
  capacity: "totalCapacity",
  sold: "soldSeats",
  available: "availableSeats",
  held: "holdQuantity",
};
const stockSummary = [
  {
    $group: {
      _id: null,
      ...Object.fromEntries(
        Object.entries(stockFields).flatMap(([label, field]) => [
          [label, { $sum: "$" + field }],
          [
            label + "Missing",
            { $sum: { $cond: [{ $isNumber: "$" + field }, 0, 1] } },
          ],
        ]),
      ),
    },
  },
  {
    $project: {
      _id: 0,
      ...Object.fromEntries(
        Object.keys(stockFields).map((label) => [
          label,
          { $cond: [{ $eq: ["$" + label + "Missing", 0] }, "$" + label, null] },
        ]),
      ),
    },
  },
];

function zoneInfo(row) {
  return {
    id: String(row._id),
    reference: row.zoneId ?? null,
    name: row.zoneName,
    status: row.status ?? null,
    eventId: String(row.eventId),
    event: row.eventRow.name,
    organizationId: String(row.orgId),
    organization: row.orgRow.name,
    capacity: w.number(row.totalCapacity),
    sold: w.number(row.soldSeats),
    available: w.number(row.availableSeats),
    held: w.number(row.holdQuantity),
    types: (row.ticketCategories ?? []).map((item) => ({
      id: String(item._id),
      name: item.name,
      price: w.number(item.price),
      capacity: w.number(item.totalQuantity),
      sold: w.number(item.soldQuantity),
      available: w.number(item.availableQuantity),
      held: w.number(item.holdQuantity),
      bookingStart: item.bookingStart ?? null,
      bookingEnd: item.bookingEnd ?? null,
      personsPerTicket: w.number(item.personsPerTicket),
      active: item.isActive ?? null,
      enabled: item.isEnabled ?? null,
      season: item.isSeasonPass ?? null,
      seasonWindow: item.isSeasonPass
        ? {
            validFrom: item.seasonPass?.validFrom ?? null,
            validUntil: item.seasonPass?.validUntil ?? null,
            maxEntries: w.number(item.seasonPass?.maxEntries),
          }
        : null,
    })),
  };
}

async function stages(query, actor, eventId, zoneId) {
  const scoped = w.scope(actor, query.organizationId);
  if (scoped.success === false) return scoped;
  const id = eventId ?? query.eventId;
  const event = id && (await w.scopedEvent(id, scoped.organizationId));
  if (id && !event) return w.notFound();
  return [
    {
      $match: {
        ...w.whereOrg(scoped.organizationId, "orgId"),
        ...(id ? { eventId: w.objectId(id) } : {}),
        ...(zoneId || query.zoneId
          ? { _id: w.objectId(zoneId ?? query.zoneId) }
          : {}),
      },
    },
    ...w.lookup(Event, "eventId", "eventRow", { organizer: 1, name: 1 }),
    { $match: { $expr: { $eq: ["$eventRow.organizer", "$orgId"] } } },
    ...w.lookup(Organization, "orgId", "orgRow", { name: 1 }),
    {
      $match: searchFilter(query.q, [
        "zoneName",
        "zoneId",
        "eventRow.name",
        "ticketCategories.name",
      ]),
    },
  ];
}

exports.listZones = async ({ params, query }, actor) => {
  try {
    const pipeline = await stages(query, actor, params?.id);
    return Array.isArray(pipeline)
      ? await w.result(
          Zone,
          pipeline,
          projection,
          query,
          zoneInfo,
          params ? undefined : stockSummary,
        )
      : pipeline;
  } catch {
    return storageFailure("listZones");
  }
};

exports.getZone = async ({ params, query }, actor) => {
  try {
    const pipeline = await stages(query, actor, params.id, params.zoneId);
    return Array.isArray(pipeline)
      ? await w.detail(Zone, pipeline, projection, zoneInfo)
      : pipeline;
  } catch {
    return storageFailure("getZone");
  }
};
