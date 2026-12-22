const service = require("../services/publicAuth.services");
const { cookieName } = require("../middleware/session");
const { writeAdminCookie } = require("./auth.controller");
const { DATABASE } = require("../../../common/errorMessage");

exports.writeUserCookie = (res, session) => {
    res.cookie(service.publicCookieName, session.token, service.publicCookieOptions);
};

exports.login = async (req, res) => {
    try {
        const result = await service.login(req.body, req.cookies[service.publicCookieName], req.websiteAuthConfig);
        if (result.success === false) {
            return res.status(result.status).json({ message: result.message, ...(result.code && { code: result.code }) });
        }
        const { session, ...body } = result;
        if (session) {
            exports.writeUserCookie(res, session);
        }
        return res.status(result.status).json(body);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.getCurrentUser = async (req, res) => {
    try {
        const result = await service.getCurrentUser(req.cookies[service.publicCookieName]);
        if (result.status === 401) {
            res.clearCookie(service.publicCookieName, service.publicCookieOptions);
        }
        if (result.success === false) {
            return res.status(result.status).json({ message: result.message, ...(result.code && { code: result.code }) });
        }
        const { session, ...body } = result;
        if (session) {
            exports.writeUserCookie(res, session);
        }
        return res.status(result.status).json(body);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.logout = async (req, res) => {
    try {
        const result = service.logout(req.cookies[service.publicCookieName]);
        res.clearCookie(service.publicCookieName, service.publicCookieOptions);
        if (result.success === false) {
            return res.status(result.status).json({ message: result.message, ...(result.code && { code: result.code }) });
        }
        const { session, ...body } = result;
        if (session) {
            exports.writeUserCookie(res, session);
        }
        return res.status(result.status).json(body);
    } catch {
        return res.status(DATABASE[0]).json({ message: DATABASE[1] });
    }
};

exports.redeemHandoff = async (req, res) => {
    try {
        const session = await service.redeemHandoff(req.body.code, req.websiteAuthConfig, req.cookies[cookieName]);
        if (!session) {
            return res.status(401).json({ message: "This sign-in transfer expired. Return to the website and sign in again." });
        }
        writeAdminCookie(res, session);
        return res.redirect(303, req.websiteAuthConfig.origin + "/dashboard");
    } catch {
        return res.status(503).json({ message: "Organizer sign-in is temporarily unavailable." });
    }
};
