const { normalizeEmail, normalizePhone, matchVerifiedIdentifier } = require("./websiteIdentity");
exports.identifierQuery = (value) => {
    const phone = normalizePhone(value);
    if (!phone)
        return { email: normalizeEmail(value) };
    const separator = "[\\s()-]*";
    const countryCode = "(?:(?:\\+" + separator + ")?9" + separator + "1" + separator + ")?";
    return { phone: new RegExp("^" + separator + countryCode + [...phone].join(separator) + separator + "$") };
};
exports.isVerifiedIdentifier = (identity, account, value) => {
    const phone = normalizePhone(value);
    const email = phone ? normalizeEmail(account?.email) : normalizeEmail(value);
    if (!email || !matchVerifiedIdentifier(identity, account, "email", email))
        return false;
    return !phone || (identity.phone === phone && normalizePhone(account.phone) === phone);
};
