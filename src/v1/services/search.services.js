const organizations = require("./organizers.services");
const events = require("./events.services");
const customers = require("./customers.services");
const bookings = require("./bookings.services");
const tickets = require("./inventory.services");
const { scope } = require("../utils/workspace");
const { DATABASE } = require("../../../common/errorMessage");

exports.searchRecords = async ({ query }, actor) => {
    try {
        const access = scope(actor, query.organizationId);
        if (access.success === false) return access;
        const filters = { q: query.q, organizationId: access.organizationId, page: 1, pageSize: 5, sort: "newest" };
        const mayRead = permission => !actor.delegated || actor.delegated.permissions.includes(permission);
        const limited = actor.delegated?.events !== null && actor.delegated?.events !== undefined;
        const requests = [
            ["Organizations", "/organizations/", mayRead("organizations.view") && !limited, () => organizations.getAllOrganizers(filters)],
            ["Events", "/events/", mayRead("events.view"), () => events.getAllEvents(filters, actor)],
            ["Customers", "/customers/", mayRead("customers.view") && !limited, () => customers.listCustomers({ query: filters }, actor)],
            ["Bookings", "/bookings/", mayRead("bookings.view") && !limited, () => bookings.listBookings({ query: filters }, actor)],
            ["Tickets", "/tickets/", mayRead("tickets.view") && !limited, () => tickets.listTickets({ query: filters }, actor)],
        ];
        const result = await Promise.all(requests.filter(([, , enabled]) => enabled).map(async ([group, path, , read]) => {
            const rows = await read();
            return { group, unavailable: !rows.success, items: rows.success ? rows.data.items.map(row => ({
                id: row.id, label: row.name ?? row.reference ?? row.id, detail: row.event ?? row.organization ?? null,
                path: path + row.id,
            })) : [] };
        }));
        return { success: true, status: 200, data: { groups: result } };
    } catch { return { success: false, status: DATABASE[0], message: DATABASE[1] }; }
};
