exports.EVENT_STATUS = Object.freeze({ DRAFT: "draft", PUBLISHED: "published" });
exports.REFUND_POLICY = Object.freeze({ REFUNDABLE: "refundable", NON_REFUNDABLE: "non-refundable" });
exports.imageLimit = 5 * 1024 * 1024;
exports.LEGACY_TICKET_TYPES = Object.freeze(["EARLY_BIRD", "REGULAR", "COUPLE", "SEASON_PASS"]);
exports.legacyTicketType = (code) => exports.LEGACY_TICKET_TYPES.includes(code) ? code : "REGULAR";
