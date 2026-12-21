const { Types } = require("mongoose");
const Auth = require("../../../model/auth.model");
const Organization = require("../../../model/organizer.model");
const errorMessage = require("../../../common/errorMessage");
const { LEGACY_AUTH_ROLES, WEBSITE_ROLES } = require("../constants/roles");
const {
  ORGANIZER_STATUS,
  isActiveAccount,
} = require("../constants/organizerStatus");

const pendingIndexes = new WeakMap();
const emailCollation = { locale: "en", strength: 2 };
const queryTimeout = 5000;

function failure(status, message) {
  return { success: false, status, message };
}

function success(status, message, data) {
  return { success: true, status, message, data };
}

function storageFailure(operation) {
  console.error("V1 management storage error", operation);
  return failure(...errorMessage.DATABASE);
}

async function ensureIdentityIndexes(Model, partialFilterExpression) {
  if (!pendingIndexes.has(Model)) {
    const indexes = Model.collection
      .createIndexes([
        {
          key: { email: 1 },
          name: "v1_website_email",
          unique: true,
          collation: emailCollation,
          partialFilterExpression,
        },
        {
          key: { phone: 1 },
          name: "v1_website_phone",
          unique: true,
          partialFilterExpression,
        },
      ])
      .catch((error) => {
        pendingIndexes.delete(Model);
        throw error;
      });
    pendingIndexes.set(Model, indexes);
  }
  await pendingIndexes.get(Model);
}

function findDuplicateIdentity(Model, { email, phone }, session, exceptId) {
  const contacts = Object.entries({ email, phone })
    .filter(([, value]) => value !== undefined)
    .map(([field, value]) => ({ [field]: value }));
  return Model.exists({
    $or: contacts,
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  })
    .collation(emailCollation)
    .session(session ?? null)
    .maxTimeMS(queryTimeout);
}

function ownerStages() {
  return [
    {
      $lookup: {
        from: Auth.collection.name,
        localField: "authId",
        foreignField: "_id",
        as: "owner",
        pipeline: [
          {
            $project: {
              name: 1,
              email: 1,
              phone: 1,
              role: 1,
              organization_id: 1,
              org_id: 1,
              is_status: 1,
              status: 1,
            },
          },
        ],
      },
    },
    { $unwind: "$owner" },
    {
      $match: {
        "owner.role": LEGACY_AUTH_ROLES.ORGANIZER,
        "owner.org_id": null,
        $expr: { $eq: ["$_id", "$owner.organization_id"] },
      },
    },
  ];
}

function findOrganizer(id) {
  return Organization.aggregate([
    { $match: { _id: new Types.ObjectId(id) } },
    ...ownerStages(),
    { $project: { name: 1, orgId: 1, initialEventName: 1, owner: 1, createdAt: 1, description: 1, address: 1,
      logo: 1, t_c: 1, notes: 1, contact_person: 1, contact_phone: 1 } },
  ])
    .option({ maxTimeMS: queryTimeout })
    .then(([organization]) => organization);
}

function organizerInfo(organization, owner) {
  return {
    id: String(organization._id),
    organizationName: organization.name,
    eventName: organization.initialEventName ?? null,
    ...(organization.logo !== undefined && { logo: organization.logo }),
    ...(organization.t_c !== undefined && { t_c: organization.t_c }),
    ...(organization.notes !== undefined && { notes: organization.notes }),
    contact_person: organization.contact_person?.trim() || owner.name,
    // Only the verified linked Auth address can be used to sign in.
    contact_email: owner.email,
    contact_phone: organization.contact_phone?.trim() || owner.phone,
    role: WEBSITE_ROLES.ORGANIZER,
    status: owner.status === ORGANIZER_STATUS.PENDING_APPROVAL
      ? ORGANIZER_STATUS.PENDING_APPROVAL
      : isActiveAccount(owner) ? ORGANIZER_STATUS.ACTIVE : ORGANIZER_STATUS.DISABLED,
  };
}

function searchFilter(q, fields) {
  if (!q) return {};
  const pattern = q.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
  return {
    $or: fields.map((field) => ({
      [field]: { $regex: pattern, $options: "i" },
    })),
  };
}

async function listPage(Model, stages, projection, { page, pageSize }, toItem, breakdown) {
  const [result] = await Model.aggregate([
    ...stages,
    { $sort: { _id: -1 } },
    {
      $facet: {
        rows: [
          { $skip: (page - 1) * pageSize },
          { $limit: pageSize },
          { $project: projection },
        ],
        count: [{ $count: "total" }],
        ...(breakdown ? { breakdown: [{ $group: { _id: breakdown, total: { $sum: 1 } } }] } : {}),
      },
    },
  ]).option({ maxTimeMS: queryTimeout });
  return {
    items: result.rows.map(toItem),
    page,
    pageSize,
    total: result.count[0]?.total ?? 0,
    ...(breakdown ? { breakdown: result.breakdown } : {}),
  };
}

module.exports = {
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
  listPage,
};
