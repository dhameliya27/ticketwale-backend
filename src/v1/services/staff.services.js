const Auth = require("../../../model/auth.model");
const Event = require("../../../model/event.model");
const Organization = require("../../../model/organizer.model");
const Role = require("../models/staffRole");
const Activity = require("../models/adminActivity");
const { uniqueNumber } = require("../../../common/commonFunction");
const { DATABASE } = require("../../../common/errorMessage");
const { LEGACY_AUTH_ROLES, WEBSITE_ROLES, WEBSITE_STAFF_IDENTITY } = require("../constants/roles");
const { organizerStaffPermissions, organizerStaffPermissionKeys } = require("../constants/permissions");
const { queryTimeout, searchFilter } = require("../utils/management");
const { scope } = require("../utils/workspace");
const { withOrganizerWrite } = require("../utils/organizerOperations");

const fields = "name email phone is_status organization_id +websiteStaffRoleId +websiteStaffEventIds";
const unavailable = { success: false, status: DATABASE[0], message: DATABASE[1] };
const missing = { success: false, status: 404, message: "Record not found." };
const invalidRole = { success: false, status: 400, message: "Choose an active role in the authorized workspace." };
const duplicate = { success: false, status: 409, message: "The name or email is already in use." };
const denied = { success: false, status: 403, message: "Access denied." };
const organizationRequired = { success: false, status: 400, message: "Select a specific organization." };
const ownerRequired = { success: false, status: 409, message: "The selected organization needs a verified Organizer owner before assigning website staff." };
const invalidPermissions = { success: false, status: 403, message: "One or more permissions cannot be delegated by an organizer." };
const roleFilter = organizationId => ({ archivedAt: null, organizationId });
const memberFilter = access => ({ role: WEBSITE_STAFF_IDENTITY, ...(access.organizationId && { organization_id: access.organizationId }) });
const roleInfo = ({ _id, name, description, permissions, active, organizationId }, members) => ({
    id: String(_id), name, description, permissions: permissions.filter(key => organizerStaffPermissionKeys.includes(key)),
    active, organizationId: String(organizationId), members,
    hasUnsupportedPermissions: permissions.some(key => !organizerStaffPermissionKeys.includes(key)),
});
const memberInfo = row => ({
    id: String(row._id), name: row.name, email: row.email, phone: row.phone, active: row.is_status === true,
    roleId: String(row.websiteStaffRoleId), organizationId: row.organization_id ? String(row.organization_id) : null,
    eventIds: row.websiteStaffEventIds?.map(String) ?? null,
});
const ok = (data, status = 200) => ({ success: true, status, data });
async function managementScope(actor, requested) {
    if (actor.delegated) return denied;
    const access = scope(actor, requested);
    if (access.success === false) return access;
    if (!access.organizationId) return organizationRequired;
    if (actor.role === WEBSITE_ROLES.SUPER_ADMIN &&
        !await Organization.exists({ _id: access.organizationId }).maxTimeMS(queryTimeout)) return missing;
    return access;
}

async function writeInOrganization(organizationId, actor, principalId, write) {
    return withOrganizerWrite(organizationId, async () => {
        const organization = await Organization.findById(organizationId).select("authId").maxTimeMS(queryTimeout).lean();
        if (!organization) return missing;
        if (!principalId || (actor.role === WEBSITE_ROLES.ORGANIZER && String(organization.authId) !== principalId)) return denied;
        return write(organization);
    });
}

async function recordActivity(title, row, principal) {
    if (!principal) return;
    await Activity.create({ organizationId: row.organizationId ?? row.organization_id,
        title, record: row._id, principal }).catch(() => console.error("Could not record website staff activity."));
}

exports.getPermissions = async ({ query }, actor) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        return access.success === false ? access : ok({ modules: organizerStaffPermissions });
    } catch { return unavailable; }
};

exports.listRoles = async ({ query }, actor) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        const filter = { ...roleFilter(access.organizationId), ...searchFilter(query.q, ["name", "description"]),
            ...(query.active !== undefined && { active: query.active }) };
        const [rows, total] = await Promise.all([Role.find(filter).sort({ name: 1, _id: 1 })
            .skip((query.page - 1) * query.pageSize).limit(query.pageSize).maxTimeMS(queryTimeout).lean(),
        Role.countDocuments(filter).maxTimeMS(queryTimeout)]);
        const items = await Promise.all(rows.map(async row => roleInfo(row, await Auth.countDocuments({
            ...memberFilter(access), websiteStaffRoleId: row._id,
        }).maxTimeMS(queryTimeout))));
        return ok({ items, total, page: query.page, pageSize: query.pageSize });
    } catch { return unavailable; }
};

exports.getRole = async ({ params, query }, actor) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        const row = await Role.findOne({ _id: params.id, ...roleFilter(access.organizationId) }).maxTimeMS(queryTimeout).lean();
        if (!row) return missing;
        const members = await Auth.countDocuments({ ...memberFilter(access),
            websiteStaffRoleId: row._id }).maxTimeMS(queryTimeout);
        return ok(roleInfo(row, members));
    } catch { return unavailable; }
};

exports.createRole = async ({ body, query }, actor, principal) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        if (body.organizationId !== undefined && body.organizationId !== access.organizationId) return denied;
        if (body.permissions.some(key => !organizerStaffPermissionKeys.includes(key))) return invalidPermissions;
        await Role.init();
        return await writeInOrganization(access.organizationId, actor, principal, async () => {
            const key = body.name.toLowerCase();
            if (await Role.exists({ ...roleFilter(access.organizationId), key }).maxTimeMS(queryTimeout)) return duplicate;
            const row = await Role.create({ ...body, key, organizationId: access.organizationId });
            await recordActivity("Role created", row, principal);
            return ok(roleInfo(row, 0), 201);
        });
    } catch (error) { return error.code === 11000 ? duplicate : unavailable; }
};

exports.updateRole = async ({ params, body, query }, actor, principal) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        const { organizationId, ...changes } = body;
        if (organizationId !== undefined && organizationId !== access.organizationId) return denied;
        if (body.permissions.some(key => !organizerStaffPermissionKeys.includes(key))) return invalidPermissions;
        return await writeInOrganization(access.organizationId, actor, principal, async () => {
            const filter = roleFilter(access.organizationId);
            const existing = await Role.findOne({ ...filter, _id: params.id }).select("key").maxTimeMS(queryTimeout).lean();
            if (!existing) return missing;
            const key = body.name.toLowerCase();
            if (key !== existing.key && await Role.exists({ ...filter, key }).maxTimeMS(queryTimeout)) return duplicate;
            const row = await Role.findOneAndUpdate({ ...filter, _id: params.id }, {
                $set: { ...changes, key },
            }, { new: true }).maxTimeMS(queryTimeout).lean();
            if (!row) return missing;
            await recordActivity("Role updated", row, principal);
            const members = await Auth.countDocuments({ ...memberFilter(access),
                websiteStaffRoleId: row._id }).maxTimeMS(queryTimeout);
            return ok(roleInfo(row, members));
        });
    } catch (error) { return error.code === 11000 ? duplicate : unavailable; }
};

exports.deleteRole = async ({ params, query }, actor, principal) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        return await writeInOrganization(access.organizationId, actor, principal, async () => {
            const filter = { _id: params.id, ...roleFilter(access.organizationId) };
            const row = await Role.findOne(filter).select("organizationId").maxTimeMS(queryTimeout).lean();
            if (!row) return missing;
            const assigned = await Auth.exists({ role: WEBSITE_STAFF_IDENTITY, websiteStaffRoleId: row._id }).maxTimeMS(queryTimeout);
            if (assigned) return { success: false, status: 409, message: "Reassign the role's members before deleting it." };
            const result = await Role.updateOne(filter, { $set: { active: false, archivedAt: new Date(), key: "archived:" + row._id } });
            if (!result.modifiedCount) return missing;
            await recordActivity("Role archived", row, principal);
            return ok({ id: params.id });
        });
    } catch { return unavailable; }
};

async function memberPage(filter, query, view = memberInfo) {
    const criteria = { ...filter, ...searchFilter(query.q, ["name", "email"]),
        ...(query.active !== undefined && { is_status: query.active }) };
    const [rows, total] = await Promise.all([Auth.find(criteria).select(fields).sort({ name: 1, _id: 1 })
        .skip((query.page - 1) * query.pageSize).limit(query.pageSize).maxTimeMS(queryTimeout).lean(),
    Auth.countDocuments(criteria).maxTimeMS(queryTimeout)]);
    return ok({ items: rows.map(view), total, page: query.page, pageSize: query.pageSize });
}

exports.listMembers = async ({ query }, actor) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        if (query.roleId && !await Role.exists({ _id: query.roleId, ...roleFilter(access.organizationId) }).maxTimeMS(queryTimeout)) return missing;
        return await memberPage({ ...memberFilter(access), ...(query.roleId && { websiteStaffRoleId: query.roleId }) }, query);
    } catch { return unavailable; }
};

exports.listPlatformMembers = async ({ query }, actor) => {
    try {
        if (actor.role !== WEBSITE_ROLES.SUPER_ADMIN) return denied;
        const { active, ...pagination } = query;
        const filter = memberFilter({ organizationId: query.organizationId });
        if (active === true) {
            filter.is_status = true;
            filter.organization_id ??= { $ne: null };
        } else if (active === false) {
            filter.$and = [{ $or: [{ is_status: { $ne: true } }, { organization_id: null }] }];
        }
        return await memberPage(filter, pagination, row => {
            const { roleId, ...info } = memberInfo(row);
            return { ...info, active: row.organization_id ? info.active : false };
        });
    } catch { return unavailable; }
};

exports.getMember = async ({ params, query }, actor) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        const record = await Auth.findOne({ _id: params.id, ...memberFilter(access) }).select(fields).maxTimeMS(queryTimeout).lean();
        return record ? ok(memberInfo(record)) : missing;
    } catch { return unavailable; }
};

async function assignment(input, organization, allowInactive = false) {
    const role = await Role.findOne({ _id: input.roleId, ...roleFilter(organization._id),
        ...(!allowInactive && { active: true }) }).maxTimeMS(queryTimeout).lean();
    if (!role) return invalidRole;
    if (!organization.authId || !await Auth.exists({
        _id: organization.authId, role: LEGACY_AUTH_ROLES.ORGANIZER, organization_id: organization._id, org_id: null,
    }).maxTimeMS(queryTimeout)) return ownerRequired;
    if (input.eventIds?.length && await Event.countDocuments({ _id: { $in: input.eventIds },
        organizer: organization._id }).maxTimeMS(queryTimeout) !== input.eventIds.length) return invalidRole;
    return { organization_id: organization._id, org_id: organization.authId, websiteStaffRoleId: role._id,
        websiteStaffEventIds: input.eventIds ?? undefined };
}

exports.createMember = async ({ body, query }, actor, principalId) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        return await writeInOrganization(access.organizationId, actor, principalId, async organization => {
            const assigned = await assignment(body, organization);
            if (assigned.success === false) return assigned;
            if (await Auth.exists({ email: body.email }).collation({ locale: "en", strength: 2 }).maxTimeMS(queryTimeout)) return duplicate;
            await Auth.init();
            const row = await Auth.create({ ...assigned, name: body.name, email: body.email, phone: body.phone,
                password: body.password, authId: await uniqueNumber("auth"), role: WEBSITE_STAFF_IDENTITY,
                is_status: body.active, status: body.active ? "active" : "disabled", created_by: principalId });
            await recordActivity("Staff account created", row, principalId);
            return ok(memberInfo(row), 201);
        });
    } catch (error) { return error.code === 11000 ? duplicate : unavailable; }
};

exports.updateMember = async ({ params, body, query }, actor, principalId) => {
    try {
        const access = await managementScope(actor, query.organizationId);
        if (access.success === false) return access;
        return await writeInOrganization(access.organizationId, actor, principalId, async organization => {
            const row = await Auth.findOne({ _id: params.id, ...memberFilter(access) }).select(fields).maxTimeMS(queryTimeout);
            if (!row) return missing;
            const keepDisabledRole = !body.active && body.roleId === String(row.websiteStaffRoleId);
            const assigned = await assignment(body, organization, keepDisabledRole);
            if (assigned.success === false) return assigned;
            if (await Auth.exists({ _id: { $ne: row._id }, email: body.email }).collation({ locale: "en", strength: 2 }).maxTimeMS(queryTimeout)) return duplicate;
            row.set({ ...assigned, name: body.name, email: body.email, phone: body.phone, is_status: body.active,
                status: body.active ? "active" : "disabled", updated_by: principalId });
            if (body.password) row.password = body.password;
            await row.save({ validateModifiedOnly: true });
            await recordActivity("Staff access updated", row, principalId);
            return ok(memberInfo(row));
        });
    } catch (error) { return error.code === 11000 ? duplicate : unavailable; }
};
