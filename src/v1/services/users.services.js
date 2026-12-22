const errorMessage = require("../../../common/errorMessage");
const { Types } = require("mongoose");
const User = require("../../../model/user.model");
const Organization = require("../../../model/organizer.model");
const { uniqueNumber } = require("../../../common/commonFunction");
const { WEBSITE_ROLES } = require("../constants/roles");
const { withOrganizerWrite } = require("../utils/organizerOperations");
const { queryTimeout, ensureIdentityIndexes, findDuplicateIdentity, findOrganizer, searchFilter } = require("../utils/management");
const duplicateUser = () => ({ success: false, status: 409, message: "A customer already uses this email or mobile number." });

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
        if (body.organizationId && body.organizationId !== scope) {
            return { success: false, status: 403, message: "Organization access denied." };
        }
        if (!scope) {
            return { success: false, status: 400, message: "Select an organization." };
        }
        return await withOrganizerWrite(scope, async () => {
            const organization = await findOrganizer(scope);
            if (!organization) {
                return { success: false, status: 404, message: "Organizer not found." };
            }
            await ensureIdentityIndexes(User, {
                websiteOrganizationId: { $exists: true },
            });
            if (await findDuplicateIdentity(User, body)) {
                return duplicateUser();
            }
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
            return { success: true, status: 201, message: "User created.", data: userInfo(user, organization) };
        });
    } catch (error) {
        if (error.code === 11000) {
            return duplicateUser();
        }
        console.error("V1 management storage error", "createUser");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};

exports.listUsers = async (query, actor) => {
    try {
        const scope = organizationScope(actor, query.organizationId);
        if (query.organizationId && query.organizationId !== scope) {
            return { success: false, status: 403, message: "Organization access denied." };
        }
        const [pageResult] = await User.aggregate([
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
            { $sort: { _id: -1 } },
            {
                $facet: {
                    rows: [
                        { $skip: (query.page - 1) * query.pageSize },
                        { $limit: query.pageSize },
                        { $project: { name: 1, email: 1, phone: 1, organization: 1 } },
                    ],
                    count: [{ $count: "total" }],
                },
            },
        ]).option({ maxTimeMS: queryTimeout });
        const data = {
            items: pageResult.rows.map((user) => userInfo(user, user.organization)),
            page: query.page,
            pageSize: query.pageSize,
            total: pageResult.count[0]?.total ?? 0,
        };
        return { success: true, status: 200, message: "Users fetched.", data: data };
    } catch {
        console.error("V1 management storage error", "listUsers");
        return { success: false, status: errorMessage.DATABASE[0], message: errorMessage.DATABASE[1] };
    }
};
