const organizations = require("./organizers.services");
const events = require("./events.services");
const customers = require("./customers.services");
const bookings = require("./bookings.services");
const tickets = require("./inventory.services");
const zones = require("./zones.services");
const finance = require("./finance.services");
const gates = require("./gates.services");
const staff = require("./staff.services");
const activity = require("./activity.services");
const support = require("./support.services");
const notifications = require("./notifications.services");
const { WEBSITE_ROLES } = require("../constants/roles");
const { scope } = require("../utils/workspace");
const { DATABASE } = require("../../../common/errorMessage");

const reports = {
    organizations: { label: "Organizations", module: "organizations", columns: ["name", "status"],
        filters: ["q"], read: ({ query }) => organizations.getAllOrganizers(query) },
    events: { label: "Events", module: "events", columns: ["name", "organization", "status", "startsAt", "endsAt"],
        filters: ["q"], read: ({ query }, actor) => events.getAllEvents(query, actor) },
    customers: { label: "Customers", module: "customers", columns: ["name", "bookings", "tickets", "lastBookingAt"],
        filters: ["q", "eventId", "zoneId", "from", "to"], read: customers.listCustomers },
    bookings: { label: "Bookings and Gross Booking Values", module: "bookings", columns: ["reference", "event", "zone", "quantity", "amount", "bookingStatus", "paymentStatus", "createdAt"],
        filters: ["q", "eventId", "zoneId", "from", "to", "status"], read: bookings.listBookings },
    tickets: { label: "Issued Tickets", module: "tickets", columns: ["reference", "bookingReference", "event", "zone", "category", "scanStatus", "createdAt"],
        filters: ["q", "eventId", "zoneId", "from", "to"], read: tickets.listTickets },
    inventory: { label: "Zone Inventory", module: "inventory", columns: ["name", "event", "capacity", "sold", "held", "available"],
        filters: ["q", "eventId", "zoneId"], read: zones.listZones },
    categories: { label: "Ticket Category Inventory", module: "inventory", columns: ["name", "type", "event", "zone", "capacity", "sold", "held", "available", "personsPerTicket", "active"],
        filters: ["q", "eventId", "zoneId"], read: zones.listCategoryInventory },
    complimentary: { label: "Complimentary Tickets", module: "tickets", columns: ["reference", "event", "zone", "category", "scanStatus", "createdAt"],
        filters: ["q", "eventId", "zoneId", "from", "to"], read: ({ query }, actor) => tickets.listComplimentary({ query: { ...query, dataset: "issued" } }, actor) },
    payments: { label: "Payment Transactions", module: "finance", columns: ["reference", "bookingReference", "event", "organization", "paymentStatus", "amount", "verifiedAmount", "refundAmount", "currency", "paidAt"],
        filters: ["q", "eventId", "zoneId", "from", "to", "status"], read: finance.listPayments },
    refunds: { label: "Recorded Refunds", module: "finance", columns: ["reference", "bookingReference", "event", "organization", "refundAmount", "currency", "refundedAt"],
        filters: ["q", "eventId", "zoneId", "from", "to"], read: finance.listRefunds },
    eventfinances: { label: "Event Financial Summary", module: "finance", columns: ["name", "payments", "verifiedPayments", "verifiedAmount", "refundAmount"],
        filters: ["q", "eventId", "zoneId", "from", "to"], read: finance.listEventFinances },
    organizationfinances: { label: "Organization Financial Summary", module: "finance", columns: ["name", "payments", "verifiedPayments", "verifiedAmount", "refundAmount"],
        filters: ["q", "eventId", "zoneId", "from", "to"], read: finance.listOrganizationFinances },
    checkins: { label: "Latest Recorded Check-ins", module: "gates", columns: ["reference", "event", "zone", "scanStatus", "scannedAt"],
        filters: ["q", "eventId", "zoneId", "from", "to"], read: gates.listCheckIns },
    assignments: { label: "Event Assignments", module: "gates", columns: ["name", "legacyRole", "event", "organization", "active", "createdAt"],
        filters: ["q", "eventId"], read: gates.listAssignments },
    team: { label: "Website Team", columns: ["name", "organizationId", "active"], filters: ["q"],
        read: (input, actor) => actor.role === WEBSITE_ROLES.SUPER_ADMIN ? staff.listPlatformMembers(input, actor) : staff.listMembers(input, actor) },
    activity: { label: "Record Activity", module: "activity", columns: ["name", "reference", "event", "organization", "createdAt"],
        filters: ["q", "eventId", "from", "to"], read: activity.listActivity },
    support: { label: "Support Cases", module: "support", columns: ["subject", "priority", "status", "updatedAt"],
        filters: ["q", "eventId", "status"], read: support.listCases },
    notifications: { label: "Notifications", module: "notifications", columns: ["subject", "status", "createdAt", "acceptedAt"],
        filters: ["q", "eventId", "status"], read: notifications.listNotifications },
};
const exportLimit = 5000;
const unavailable = { success: false, status: DATABASE[0], message: DATABASE[1] };
function canRead(report, actor) {
    return !actor.delegated || (report.module && actor.delegated.permissions.includes(report.module + ".view") &&
        (actor.delegated.events === null || report.filters.includes("eventId")));
}

exports.listReports = async (_input, actor) => {
    try {
        const items = Object.entries(reports).filter(([, report]) => canRead(report, actor))
            .map(([id, { label, columns, filters }]) => ({ id, label, columns, filters }));
        return { success: true, status: 200, data: { items, exportLimit } };
    } catch { return unavailable; }
};

exports.preview = async ({ params, query }, actor) => {
    try {
        const report = Object.hasOwn(reports, params.report) ? reports[params.report] : null;
        if (!report || !canRead(report, actor)) return { success: false, status: 404, message: "Report not found." };
        const access = scope(actor, query.organizationId);
        if (access.success === false) return access;
        if (actor.delegated?.events && !actor.delegated.events.some(event => event.id === query.eventId)) {
            return { success: false, status: 403, message: "Choose an authorized event." };
        }
        if (["eventId", "zoneId", "from", "to", "status"].some(key => query[key] && !report.filters.includes(key))) {
            return { success: false, status: 400, message: "This report does not support one of the supplied filters." };
        }
        const filters = Object.fromEntries(report.filters.filter(key => query[key] !== undefined).map(key => [key, query[key]]));
        const result = await report.read({ query: { ...filters, organizationId: access.organizationId, sort: query.sort,
            page: query.page, pageSize: query.pageSize,
            ...(filters.status && { paymentStatus: filters.status }) } }, actor);
        if (!result.success) return result;
        return { ...result, data: { ...result.data, items: result.data.items.map(row =>
            Object.fromEntries(["id", ...report.columns].map(key => [key, row[key] ?? null]))) } };
    } catch { return unavailable; }
};

function csvCell(value) {
    let text = String(value ?? "");
    if (typeof value === "string" && /^[\s\uFEFF]*[=+\-@]/u.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
}

exports.exportCsv = async (input, actor) => {
    try {
        if (actor.delegated && !actor.delegated.permissions.includes("reports.view")) {
            return { success: false, status: 403, message: "Report access denied." };
        }
        const result = await exports.preview({ ...input, query: { ...input.query, page: 1, pageSize: exportLimit + 1 } }, actor);
        if (!result.success) return result;
        if (result.data.total > exportLimit || result.data.items.length > exportLimit) {
            return { success: false, status: 409, message: "More than 5,000 rows match. Narrow the filters and export again." };
        }
        const { columns } = reports[input.params.report];
        const csv = [columns.map(csvCell).join(","), ...result.data.items.map(row => columns.map(key => csvCell(row[key])).join(","))].join("\r\n");
        return { success: true, status: 200, csv, fileName: input.params.report + ".csv" };
    } catch { return unavailable; }
};
