const { Types } = require("mongoose");
const User = require("../../../model/user.model");
const Organization = require("../../../model/organizer.model");
const { uniqueNumber } = require("../../../common/commonFunction");
const { WEBSITE_ROLES } = require("../constants/roles");
const { withOrganizerWrite } = require("../utils/organizerOperations");
const {
  failure,
  success,
  storageFailure,
  ensureIdentityIndexes,
  findDuplicateIdentity,
  findOrganizer,
  searchFilter,
  listPage,
} = require("../utils/management");

const duplicateUser = () =>
  failure(409, "A customer already uses this email or mobile number.");

function organizationScope(actor, requestedId) {
  return actor.role === WEBSITE_ROLES.ORGANIZER
    ? actor.organization.id
    : requestedId;
}

function userInfo(user, organization) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: WEBSITE_ROLES.USER,
    organization: { id: String(organization._id), name: organization.name },
  };
}

exports.createUser = async (body, actor) => {
  try {
    const scope = organizationScope(actor, body.organizationId);
    if (body.organizationId && body.organizationId !== scope)
      return failure(403, "Organization access denied.");
    if (!scope) return failure(400, "Select an organization.");

    return await withOrganizerWrite(scope, async () => {
      const organization = await findOrganizer(scope);
      if (!organization) return failure(404, "Organizer not found.");
      await ensureIdentityIndexes(User, {
        websiteOrganizationId: { $exists: true },
      });
      if (await findDuplicateIdentity(User, body)) return duplicateUser();

      const { name, email, phone, password } = body;
      const user = await User.create({
        userId: await uniqueNumber("user"),
        name,
        email,
        phone,
        password,
        role: WEBSITE_ROLES.USER,
        websiteOrganizationId: organization._id,
      });
      return success(201, "User created.", userInfo(user, organization));
    });
  } catch (error) {
    if (error.code === 11000) return duplicateUser();
    return storageFailure("createUser");
  }
};

exports.listUsers = async (query, actor) => {
  try {
    const scope = organizationScope(actor, query.organizationId);
    if (query.organizationId && query.organizationId !== scope)
      return failure(403, "Organization access denied.");

    const data = await listPage(
      User,
      [
        {
          $match: {
            websiteOrganizationId: scope
              ? new Types.ObjectId(scope)
              : { $type: "objectId" },
            role: WEBSITE_ROLES.USER,
            ...searchFilter(query.q, ["name", "email", "phone"]),
          },
        },
        {
          $lookup: {
            from: Organization.collection.name,
            localField: "websiteOrganizationId",
            foreignField: "_id",
            as: "organization",
            pipeline: [{ $project: { name: 1 } }],
          },
        },
        { $unwind: "$organization" },
      ],
      { name: 1, email: 1, phone: 1, organization: 1 },
      query,
      (user) => userInfo(user, user.organization),
    );
    return success(200, "Users fetched.", data);
  } catch {
    return storageFailure("listUsers");
  }
};
