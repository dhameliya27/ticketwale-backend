const { randomBytes } = require("node:crypto");
const { Types } = require("mongoose");
const Organization = require("../../../model/organizer.model");
const Auth = require("../../../model/auth.model");
const { uniqueNumber } = require("../../../common/commonFunction");
const { LEGACY_AUTH_ROLES, WEBSITE_ROLES } = require("../constants/roles");
const { ORGANIZER_STATUS } = require("../constants/organizerStatus");
const { revokePrincipal } = require("../middleware/session");
const {
  failure,
  success,
  storageFailure,
  queryTimeout,
  ensureIdentityIndexes,
  findDuplicateIdentity,
  ownerStages,
  findOrganizer,
  organizerInfo,
  searchFilter,
} = require("../utils/management");

const duplicateOrganizer = () =>
  failure(409, "An account already uses this email or mobile number.");

const organizerReservation = {
  websiteManagedOrganizer: true,
  role: { $exists: false },
  is_status: false,
  org_id: null,
  organization_id: { $type: "objectId" },
};
const standaloneWriteConcern = { w: 1, j: true };

async function finishOrganizerReservation(owner, body, session) {
  const link = { _id: owner.organization_id, authId: owner._id };
  const now = new Date();
  const organization = await Organization.findOneAndUpdate(
    link,
    {
      $setOnInsert: {
        orgId: await uniqueNumber("org"),
        name: owner.name,
        initialEventName: body.eventName,
        createdAt: now,
        updatedAt: now,
      },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      timestamps: false,
      ...(session ? { session } : { writeConcern: standaloneWriteConcern }),
    },
  )
    .select("+initialEventName")
    .maxTimeMS(queryTimeout);
  if (organization.name !== owner.name || organization.initialEventName !== body.eventName)
    return undefined;

  // Keep the reservation protected if another request finished it during bcrypt.
  owner.$where = {
    ...organizerReservation,
    organization_id: organization._id,
    name: owner.name,
    email: owner.email,
    phone: owner.phone,
    status: owner.status,
    password: owner.password,
  };
  owner.role = LEGACY_AUTH_ROLES.ORGANIZER;
  owner.is_status = true;
  owner.password = body.password;
  await owner.save(session ? { session } : standaloneWriteConcern);
  return organizerInfo(organization, owner);
}

async function saveOrganizer(body, session) {
  const { name, email, phone, password, eventName, status } = body;
  const reserved = await Auth.findOne({
    ...organizerReservation,
    name,
    email,
    phone,
    status,
  })
    .session(session ?? null)
    .maxTimeMS(queryTimeout);
  if (await findDuplicateIdentity(Auth, body, session, reserved?._id))
    return undefined;
  if (reserved) return finishOrganizerReservation(reserved, body, session);

  const owner = new Auth({
    authId: await uniqueNumber("auth"),
    organization_id: new Types.ObjectId(),
    role: session ? LEGACY_AUTH_ROLES.ORGANIZER : undefined,
    name,
    email,
    phone,
    // The legacy login checks passwords even on inactive accounts.
    password: session ? password : randomBytes(32).toString("base64url"),
    status,
    is_status: Boolean(session),
    websiteManagedOrganizer: true,
  });
  if (!session) {
    await owner.save(standaloneWriteConcern);
    return finishOrganizerReservation(owner, body);
  }
  const organization = new Organization({
    _id: owner.organization_id,
    orgId: await uniqueNumber("org"),
    name,
    authId: owner._id,
    initialEventName: eventName,
  });
  await organization.save({ session });
  await owner.save({ session });
  return organizerInfo(organization, owner);
}

exports.createOrganizer = async (body) => {
  try {
    const topology = await Auth.db.db.admin().command({ hello: 1 });
    const supportsTransactions = topology.setName || topology.msg === "isdbgrid";
    if (!supportsTransactions && topology.isWritablePrimary !== true)
      return failure(503, "Organizer creation requires a writable database.");

    await ensureIdentityIndexes(Auth, { websiteManagedOrganizer: true });
    let created;
    if (supportsTransactions) {
      await Auth.db.transaction(async (session) => {
        created = await saveOrganizer(body, session);
      });
    } else {
      created = await saveOrganizer(body);
    }
    return created
      ? success(201, "Organizer created.", created)
      : duplicateOrganizer();
  } catch (error) {
    if (error.code === 11000 || error.name === "DocumentNotFoundError")
      return duplicateOrganizer();
    return storageFailure("createOrganizer");
  }
};

const organizerAccountFilter = (id) => ({
  organization_id: id,
  role: LEGACY_AUTH_ROLES.ORGANIZER,
  org_id: null,
});

exports.getAllOrganizers = async (query) => {
  try {
    const { organizationId, page, pageSize, status } = query;
    const statusFilter = status
      ? { $match: { websiteStatus: status } }
      : { $match: {} };
    const [result] = await Organization.aggregate([
      ...(organizationId
        ? [{ $match: { _id: new Types.ObjectId(organizationId) } }]
        : []),
      ...ownerStages(),
      {
        $match: searchFilter(query.q, [
          "owner.name",
          "owner.email",
          "owner.phone",
          "name",
          "initialEventName",
        ]),
      },
      {
        $set: {
          websiteStatus: {
            $cond: [
              {
                $and: [
                  { $eq: ["$owner.is_status", true] },
                  {
                    $or: [
                      { $eq: [{ $ifNull: ["$owner.status", null] }, null] },
                      {
                        $eq: [
                          {
                            $toLower: {
                              $trim: {
                                input: {
                                  $cond: [
                                    {
                                      $eq: [
                                        { $type: "$owner.status" },
                                        "string",
                                      ],
                                    },
                                    "$owner.status",
                                    "",
                                  ],
                                },
                              },
                            },
                          },
                          ORGANIZER_STATUS.ACTIVE,
                        ],
                      },
                    ],
                  },
                ],
              },
              ORGANIZER_STATUS.ACTIVE,
              ORGANIZER_STATUS.DISABLED,
            ],
          },
        },
      },
      {
        $facet: {
          rows: [
            statusFilter,
            { $sort: { _id: -1 } },
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },
            { $project: { name: 1, initialEventName: 1, owner: 1 } },
          ],
          count: [statusFilter, { $count: "total" }],
          statusCounts: [
            { $group: { _id: "$websiteStatus", count: { $sum: 1 } } },
          ],
        },
      },
    ]).option({ maxTimeMS: queryTimeout });
    const counts = Object.fromEntries(
      result.statusCounts.map(({ _id, count }) => [_id, count]),
    );
    const active = counts[ORGANIZER_STATUS.ACTIVE] ?? 0;
    const disabled = counts[ORGANIZER_STATUS.DISABLED] ?? 0;
    const data = {
      items: result.rows.map((organization) =>
        organizerInfo(organization, organization.owner),
      ),
      page,
      pageSize,
      total: result.count[0]?.total ?? 0,
      summary: { total: active + disabled, active, disabled },
    };
    return success(200, "Organizers fetched.", data);
  } catch {
    return storageFailure("listOrganizers");
  }
};

exports.getOrganizerById = async (id, actor) => {
  try {
    if (
      actor.role === WEBSITE_ROLES.ORGANIZER &&
      actor.organization.id !== id
    ) {
      return failure(403, "Organization access denied.");
    }
    const organization = await findOrganizer(id);
    if (!organization) return failure(404, "Organizer not found.");
    return success(
      200,
      "Organizer fetched.",
      organizerInfo(organization, organization.owner),
    );
  } catch {
    return storageFailure("getOrganizer");
  }
};

exports.updateOrganizer = async (
  id,
  { name, email, phone, password, eventName, status },
) => {
  try {
    let result;
    let principalToRevoke;
    await Auth.db.transaction(async (session) => {
      principalToRevoke = undefined;
      const organization = await Organization.findById(id)
        .session(session)
        .maxTimeMS(queryTimeout);
      const owner =
        organization?.authId &&
        (await Auth.findOne({
          _id: organization.authId,
          ...organizerAccountFilter(organization._id),
        })
          .session(session)
          .maxTimeMS(queryTimeout));
      if (!owner) {
        result = failure(404, "Organizer not found.");
        return;
      }
      if (status === ORGANIZER_STATUS.ACTIVE && owner.is_status !== true) {
        result = failure(409, "The legacy account is inactive.");
        return;
      }

      const emailChanged = email !== undefined && owner.email !== email;
      const phoneChanged = phone !== undefined && owner.phone !== phone;
      if (
        (emailChanged || phoneChanged) &&
        (await findDuplicateIdentity(
          Auth,
          {
            email: emailChanged ? email : undefined,
            phone: phoneChanged ? phone : undefined,
          },
          session,
          owner._id,
        ))
      ) {
        result = duplicateOrganizer();
        return;
      }

      if (name !== undefined) {
        if (organization.name === owner.name) organization.name = name;
        owner.name = name;
      }
      if (eventName !== undefined)
        organization.initialEventName = eventName || undefined;
      if (emailChanged) owner.email = email;
      if (phoneChanged) owner.phone = phone;
      if (status !== undefined) owner.status = status;
      if (password) owner.password = password;

      await organization.save({ session });
      await owner.save({ session });
      result = success(
        200,
        "Organizer updated.",
        organizerInfo(organization, owner),
      );
      if (password || emailChanged || status === ORGANIZER_STATUS.DISABLED)
        principalToRevoke = String(owner._id);
    });
    if (principalToRevoke) revokePrincipal(principalToRevoke);
    return result;
  } catch (error) {
    if (error.code === 11000) return duplicateOrganizer();
    if (error.code === 20)
      return failure(
        503,
        "Organizer updates require a MongoDB deployment that supports transactions.",
      );
    return storageFailure("updateOrganizer");
  }
};

exports.updateOrganizerStatus = async (id, { status }) => {
  try {
    const organization = await findOrganizer(id);
    if (!organization) return failure(404, "Organizer not found.");
    const activating = status === ORGANIZER_STATUS.ACTIVE;
    const owner = await Auth.findOneAndUpdate(
      {
        _id: organization.owner._id,
        ...organizerAccountFilter(organization._id),
        ...(activating ? { is_status: true } : {}),
      },
      { $set: { status } },
      { new: true, runValidators: true },
    )
      .select("name email phone status is_status")
      .maxTimeMS(queryTimeout)
      .lean();
    if (!owner)
      return failure(
        409,
        "The legacy account is inactive or its organization link changed.",
      );
    if (!activating) revokePrincipal(String(owner._id));
    return success(
      200,
      "Organizer status updated.",
      organizerInfo(organization, owner),
    );
  } catch {
    return storageFailure("setOrganizerStatus");
  }
};
