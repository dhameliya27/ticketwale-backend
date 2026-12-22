const User = require("../../../model/user.model");
const Auth = require("../../../model/auth.model");
const { Types } = require("mongoose");
exports.identities = () => User.db.db.collection("v1_website_identities");
exports.readIdentity = (id, role) => {
    if (!Types.ObjectId.isValid(id))
        return null;
    return exports.identities().findOne({ _id: new Types.ObjectId(id), role, state: "ready" });
};
exports.normalizePhone = (value) => {
    if (typeof value !== "string")
        return null;
    const normalized = value.replace(/[\s()-]/g, "");
    return /^(?:\+?91)?(\d{10})$/.exec(normalized)?.[1] ?? null;
};
exports.normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
exports.matchVerifiedIdentifier = (identity, account, channel, value) => {
    const field = channel === "email" ? "email" : "phone";
    const normalize = channel === "email" ? exports.normalizeEmail : exports.normalizePhone;
    return Boolean(identity?.[field + "VerifiedAt"] && identity[field] === value && normalize(account?.[field]) === value);
};
exports.allowsLegacyPhoneLogin = async (account, value) => {
    const phone = exports.normalizePhone(value);
    if (!account && !phone)
        return true;
    const scope = account ? { _id: account._id } : { phone };
    const identity = await exports.identities().findOne({ role: "user", ...scope }, {
        projection: { state: 1, phone: 1, phoneVerifiedAt: 1 }, maxTimeMS: 5000
    });
    if (!identity)
        return true;
    return Boolean(account && phone && identity.state === "ready" &&
        exports.matchVerifiedIdentifier(identity, account, "sms", phone));
};
exports.accountModel = (role) => role === "user" ? User : Auth;
exports.accountScope = (role) => role === "user"
    ? { role: "user", websiteOrganizationId: null }
    : { role: "organizer", org_id: null, organization_id: { $type: "objectId" } };
