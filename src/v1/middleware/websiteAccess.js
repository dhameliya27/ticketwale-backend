const authService = require("../services/auth.services");
const { cookieName, cookieOptions, read } = require("./session");
const { DATABASE } = require("../../../common/errorMessage");
const authorize = (roles, permission, eventScope) => async (req, res, next) => {
    try {
        const current = await authService.getCurrentUser(req.cookies[cookieName], req.superAdminIds);
        if (!current.success) {
            if (current.status === 401) {
                res.clearCookie(cookieName, cookieOptions);
            }
            return res.status(current.status).json({ message: current.message });
        }
        if (!roles.includes(current.data.role)) {
            return res.status(403).json({ message: "Access denied." });
        }
        if (current.data.delegated) {
            const { permissions, events } = current.data.delegated;
            if (![permission].flat().some(key => permissions.includes(key))) return res.status(403).json({ message: "Access denied." });
            if (events !== null && (!eventScope || !await eventScope(req, events.map(event => event.id)))) {
                return res.status(403).json({ message: "Event access denied." });
            }
        }
        req.websiteUser = current.data;
        req.websitePrincipalId = read(req.cookies[cookieName])?.principalId;
        return next();
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
exports.requireWebsiteRole = (...roles) => authorize(roles);
exports.requireWebsitePermission = (permission, eventScope) => authorize(["super_admin", "organizer"], permission, eventScope);
exports.requestedEvent = (req, ids) => ids.includes(req.query.eventId);
exports.routeEvent = (req, ids) => ids.includes(req.params.id);
