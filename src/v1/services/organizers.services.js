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

exports.createOrganizer = async (body) => {
  try {
    await ensureIdentityIndexes(Auth, { websiteManagedOrganizer: true });
    let created;
    await Auth.db.transaction(async (session) => {
      if (await findDuplicateIdentity(Auth, body, session)) {
        created = undefined;
        return;
      }

      const { name, email, phone, password, eventName, status } = body;
      const owner = new Auth({
        authId: await uniqueNumber("auth"),
        role: LEGACY_AUTH_ROLES.ORGANIZER,
        name,
        email,
        phone,
        password,
        status,
        websiteManagedOrganizer: true,
      });
      const organization = new Organization({
        orgId: await uniqueNumber("org"),
        name,
        authId: owner._id,
        initialEventName: eventName,
      });
      owner.organization_id = organization._id;

      await organization.save({ session });
      await owner.save({ session });
      created = organizerInfo(organization, owner);
    });
    return created
      ? success(201, "Organizer created.", created)
      : duplicateOrganizer();
  } catch (error) {
    if (error.code === 11000) return duplicateOrganizer();
    if (error.code === 20)
      return failure(
        503,
        "Organizer creation requires a MongoDB deployment that supports transactions.",
      );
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
