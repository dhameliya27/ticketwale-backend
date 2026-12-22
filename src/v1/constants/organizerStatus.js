exports.ORGANIZER_STATUS = Object.freeze({
    ACTIVE: "active",
    DISABLED: "disabled",
    PENDING_APPROVAL: "pending_approval",
});
exports.isActiveAccount = (account) => account?.is_status === true &&
    (account.status == null ||
        (typeof account.status === "string" &&
            account.status.trim().toLowerCase() === exports.ORGANIZER_STATUS.ACTIVE));
