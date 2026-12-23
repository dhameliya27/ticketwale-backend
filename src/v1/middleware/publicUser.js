const { DATABASE } = require("../../../common/errorMessage");
const service = require("../services/publicAuth.services");

exports.requirePublicUser = async (req, res, next) => {
    try {
        const result = await service.getAuthenticatedUser(req.cookies[service.publicCookieName]);
        if (!result.success) {
            if (result.status === 401) res.clearCookie(service.publicCookieName, service.publicCookieOptions);
            return res.status(result.status).json({ message: result.message });
        }
        req.publicAccount = result.account;
        return next();
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};
