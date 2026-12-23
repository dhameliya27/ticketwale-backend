exports.permissions = Object.freeze({
    dashboard: ["view"],
    organizations: ["view"],
    events: ["view", "create", "edit"],
    zones: ["view", "create", "edit", "delete"],
    customers: ["view"],
    bookings: ["view"],
    tickets: ["view"],
    inventory: ["view"],
    finance: ["view"],
    gates: ["view", "assign"],
    support: ["view", "create", "edit"],
    notifications: ["view", "create", "send"],
    activity: ["view"],
    alerts: ["view", "acknowledge"],
    analytics: ["view"],
    reports: ["view", "export"],
});
exports.permissionKeys = Object.entries(exports.permissions).flatMap(([module, actions]) =>
    actions.map(action => module + "." + action));

// Current Organizer workspace modules. Platform operations and changes to staff access
// stay outside the delegation catalogue, independently of the owner's existing routes.
const organizerModules = [
    "dashboard", "organizations", "events", "zones", "customers", "bookings", "tickets", "inventory",
    "finance", "gates", "activity", "alerts", "analytics", "reports",
];
exports.organizerStaffPermissions = Object.freeze(Object.fromEntries(organizerModules.map(module => [
    module, Object.freeze(exports.permissions[module].filter(action => module !== "gates" || action !== "assign")),
])));
exports.organizerStaffPermissionKeys = Object.entries(exports.organizerStaffPermissions).flatMap(([module, actions]) =>
    actions.map(action => module + "." + action));
