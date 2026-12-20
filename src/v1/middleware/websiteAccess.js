const authService = require("../services/auth.services");
const { cookieName, cookieOptions, read } = require("./session");
const { DATABASE } = require("../../../common/errorMessage");

exports.requireWebsiteRole = (...roles) => async (req, res, next) => {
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

        req.websiteUser = current.data;
        req.websitePrincipalId = read(req.cookies[cookieName])?.principalId;
        return next();
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
