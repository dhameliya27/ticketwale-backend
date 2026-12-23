const Event = require("../../../model/event.model");
const Organization = require("../../../model/organizer.model");
const Auth = require("../../../model/auth.model");
const Zone = require("../../../model/zone.model");
const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const Payment = require("../../../model/payment.model");
const Acknowledgment = require("../models/alertAcknowledgment");
const AdminActivity = require("../models/adminActivity");
const AssignEvent = require("../../../model/assignevent.model");
const { DATABASE } = require("../../../common/errorMessage");
const { queryTimeout, searchFilter } = require("../utils/management");
const w = require("../utils/workspace");
const unavailable = {
  success: false,
  status: DATABASE[0],
  message: DATABASE[1],
};

function stream(
  model,
  label,
  timestamp,
  org,
  event,
  reference,
  to,
  extra = [],
) {
  return {
    model,
    pipeline: [
      ...extra,
      { $match: { [timestamp]: { $type: "date" } } },
      {
        $project: {
          record: "$_id",
          occurredAt: "$" + timestamp,
          organizationId: "$" + org,
          eventId: event ? "$" + event : { $literal: null },
          title: { $literal: label },
          reference: "$" + reference,
          destination: { $literal: to },
        },
      },
    ],
  };
}

const sources = [
  stream(
    Event,
    "Event created",
    "createdAt",
    "organizer",
    "_id",
    "name",
    "/events/",
  ),
  stream(
    Event,
    "Event last updated",
    "updatedAt",
    "organizer",
    "_id",
    "name",
    "/events/",
    [{ $match: { $expr: { $gt: ["$updatedAt", "$createdAt"] } } }],
  ),
  stream(
    Zone,
    "Zone created",
    "createdAt",
    "orgId",
    "eventId",
    "zoneName",
    "/events/",
  ),
  stream(
    Zone,
    "Zone last updated",
    "updatedAt",
    "orgId",
    "eventId",
    "zoneName",
    "/events/",
    [{ $match: { $expr: { $gt: ["$updatedAt", "$createdAt"] } } }],
  ),
  stream(
    Booking,
    "Booking created",
    "createdAt",
    "organizer",
    "event",
    "booking_code",
    "/bookings/",
  ),
  stream(
    Payment,
    "Payment recorded",
    "paidAt",
    "organizer",
    "event",
    "paymentNumber",
    null,
  ),
  stream(
    Ticket,
    "Ticket issued",
    "createdAt",
    "organizer",
    "eventId",
    "ticket_number",
    "/tickets/",
  ),
  stream(
    Ticket,
    "Latest recorded check-in",
    "scannedAt",
    "organizer",
    "eventId",
    "ticket_number",
    "/tickets/",
  ),
  stream(
    Organization,
    "Organization created",
    "createdAt",
    "_id",
    null,
    "name",
    "/organizations/",
  ),
  stream(
    AssignEvent,
    "Gate assignment recorded",
    "createdAt",
    "eventLink.organizer",
    "event_id",
    "eventLink.name",
    "/events/",
    w.lookup(Event, "event_id", "eventLink", { organizer: 1, name: 1 }),
  ),
  {
    model: AdminActivity,
    pipeline: [
      {
        $project: {
          record: 1,
          occurredAt: "$createdAt",
          organizationId: 1,
          eventId: 1,
          title: 1,
          principal: 1,
          destination: { $literal: null },
        },
      },
    ],
  },
];

exports.listActivity = async ({ query }, actor) => {
  try {
    const access = w.scope(actor, query.organizationId);
    if (access.success === false) return access;
    const filter = {
      ...w.whereOrg(access.organizationId, "organizationId"),
      ...(query.eventId && { eventId: w.objectId(query.eventId) }),
      ...w.interval(query, "occurredAt"),
    };
    const selected = sources.filter(
      (source) =>
        !query.kind ||
        source.model === AdminActivity ||
        source.pipeline.at(-1).$project.title.$literal === query.kind,
    );
    if (!selected.length)
      return {
        success: true,
        status: 200,
        data: {
          items: [],
          total: 0,
          page: query.page,
          pageSize: query.pageSize,
        },
      };
    const source = selected[0];
    const direction = query.sort === "oldest" ? 1 : -1;
    const [result] = await source.model
      .aggregate([
        ...source.pipeline,
        { $match: filter },
        ...selected
          .slice(1)
          .map((item) => ({
            $unionWith: {
              coll: item.model.collection.name,
              pipeline: [...item.pipeline, { $match: filter }],
            },
          })),
        ...w.lookup(
          Organization,
          "organizationId",
          "orgRow",
          { name: 1 },
          true,
        ),
        {
          $match: {
            $or: [
              { "orgRow._id": { $exists: true } },
              { organizationId: null, principal: { $exists: true } },
            ],
          },
        },
        ...w.lookup(
          Event,
          "eventId",
          "eventRow",
          { name: 1, organizer: 1 },
          true,
        ),
        {
          $match: {
            $expr: {
              $or: [
                { $eq: ["$eventId", null] },
                { $eq: ["$organizationId", "$eventRow.organizer"] },
              ],
            },
          },
        },
        ...(query.kind ? [{ $match: { title: query.kind } }] : []),
        ...w.lookup(Auth, "principal", "actor", { name: 1 }, true),
        {
          $match: searchFilter(query.q, [
            "title",
            "reference",
            "eventRow.name",
            "orgRow.name",
          ]),
        },
        {
          $facet: {
            items: [
              { $sort: { occurredAt: direction, record: direction, title: 1 } },
              { $skip: (query.page - 1) * query.pageSize },
              { $limit: query.pageSize },
            ],
            total: [{ $count: "count" }],
          },
        },
      ])
      .option({ maxTimeMS: queryTimeout });
    const items = result.items.map((row) => ({
      id: row.record + ":" + row.title,
      name: row.title,
      reference: row.reference ?? null,
      createdAt: row.occurredAt,
      organization: row.orgRow?.name ?? null,
      organizationId: w.reference(row.organizationId),
      operator: row.actor?.name ?? null,
      source: row.principal ? "audit" : "record",
      event: row.eventRow?.name,
      eventId: row.eventId ? String(row.eventId) : null,
      target: row.destination
        ? row.destination +
          (row.destination === "/events/" ? row.eventId : row.record)
        : null,
    }));
    return {
      success: true,
      status: 200,
      data: {
        items,
        total: result.total[0]?.count ?? 0,
        page: query.page,
        pageSize: query.pageSize,
      },
    };
  } catch {
    return unavailable;
  }
};

exports.listAlerts = async ({ query }, actor, principal) => {
  try {
    const access = w.scope(actor, query.organizationId);
    if (access.success === false) return access;
    const id = query.eventId ? w.objectId(query.eventId) : undefined;
    const [inventory, captures, organizers] = await Promise.all([
      Zone.find({
        ...w.whereOrg(access.organizationId, "orgId"),
        ...(id && { eventId: id }),
        status: /^active$/i,
        totalCapacity: { $gt: 0 },
        availableSeats: 0,
      })
        .select("zoneName orgId eventId updatedAt")
        .sort({ updatedAt: -1 })
        .limit(100)
        .maxTimeMS(queryTimeout)
        .lean(),
      Booking.find({
        ...w.whereOrg(access.organizationId, "organizer"),
        ...(id && { event: id }),
        $or: [
          { paymentStatus: "reconciliation_required" },
          { "checkout.reconciliation": { $exists: true } },
        ],
      })
        .select("booking_code organizer event updatedAt")
        .sort({ updatedAt: -1 })
        .limit(100)
        .maxTimeMS(queryTimeout)
        .lean(),
      id || actor.role !== "super_admin"
        ? []
        : Auth.find({
            ...w.whereOrg(access.organizationId, "organization_id"),
            role: "organizer",
            status: "pending_approval",
            org_id: null,
          })
            .select("name organization_id updatedAt")
            .sort({ updatedAt: -1 })
            .limit(100)
            .maxTimeMS(queryTimeout)
            .lean(),
    ]);
    const eventIds = [
      ...inventory.map((row) => row.eventId),
      ...captures.map((row) => row.event),
    ];
    const events = new Map(
      (
        await Event.find({ _id: { $in: eventIds } })
          .select("organizer name")
          .lean()
      ).map((row) => [String(row._id), row]),
    );
    const approvals = new Map(
      (
        await Organization.find({
          _id: { $in: organizers.map((row) => row.organization_id) },
        })
          .select("authId name")
          .lean()
      ).map((row) => [String(row._id), row]),
    );
    const items = [
      ...inventory
        .filter(
          (row) =>
            String(events.get(String(row.eventId))?.organizer) ===
            String(row.orgId),
        )
        .map((row) => ({
          id: "inventory:" + row._id,
          name: "Inventory exhausted",
          reference: row.zoneName,
          event: events.get(String(row.eventId)).name,
          eventId: String(row.eventId),
          target: "/events/" + row.eventId + "?tab=zones",
          createdAt: row.updatedAt,
        })),
      ...captures
        .filter(
          (row) =>
            String(events.get(String(row.event))?.organizer) ===
            String(row.organizer),
        )
        .map((row) => ({
          id: "payment:" + row._id,
          name: "Payment requires reconciliation",
          reference: row.booking_code,
          event: events.get(String(row.event)).name,
          eventId: String(row.event),
          target: "/bookings/" + row._id,
          createdAt: row.updatedAt,
        })),
      ...organizers
        .filter(
          (row) =>
            String(approvals.get(String(row.organization_id))?.authId) ===
            String(row._id),
        )
        .map((row) => ({
          id: "approval:" + row._id,
          name: "Organizer approval pending",
          reference: approvals.get(String(row.organization_id)).name,
          target: "/organizations/" + row.organization_id,
          createdAt: row.updatedAt,
        })),
    ]
      .filter(
        (row) =>
          (!query.q ||
            [row.name, row.reference, row.event].some((value) =>
              value?.toLowerCase().includes(query.q.toLowerCase()),
            )) &&
          (!query.kind || row.name === query.kind),
      )
      .sort(
        (a, b) =>
          (query.sort === "oldest" ? 1 : -1) * (+a.createdAt - +b.createdAt),
      );
    const page = items.slice(
      (query.page - 1) * query.pageSize,
      query.page * query.pageSize,
    );
    const seen = principal
      ? await Acknowledgment.find({
          principal,
          reference: { $in: page.map((row) => row.id) },
        })
          .select("reference acknowledgedAt")
          .maxTimeMS(queryTimeout)
          .lean()
      : [];
    const acknowledged = new Map(
      seen.map((row) => [row.reference, row.acknowledgedAt]),
    );
    return {
      success: true,
      status: 200,
      data: {
        items: page.map((row) => ({
          ...row,
          status: acknowledged.has(row.id) ? "Acknowledged" : "Unread",
          acknowledgedAt: acknowledged.get(row.id) ?? null,
        })),
        total: items.length,
        page: query.page,
        pageSize: query.pageSize,
        coverage: "Latest 100 source records per alert condition.",
      },
    };
  } catch {
    return unavailable;
  }
};

exports.acknowledge = async ({ params, query }, actor, principal) => {
  try {
    const listed = await exports.listAlerts(
      { query: { ...query, page: 1, pageSize: 300 } },
      actor,
      principal,
    );
    if (!listed.success) return listed;
    if (!listed.data.items.some((row) => row.id === params.reference)) {
      return {
        success: false,
        status: 404,
        message: "Active alert not found.",
      };
    }
    await Acknowledgment.updateOne(
      { _id: principal + ":" + params.reference },
      {
        $setOnInsert: {
          principal,
          reference: params.reference,
          acknowledgedAt: new Date(),
        },
      },
      { upsert: true },
    );
    return {
      success: true,
      status: 200,
      data: { id: params.reference, status: "Acknowledged" },
    };
  } catch {
    return unavailable;
  }
};
