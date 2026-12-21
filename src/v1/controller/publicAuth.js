const service = require("../services/publicAuth.services");
const { cookieName } = require("../middleware/session");
const { writeAdminCookie } = require("./auth");

exports.writeUserCookie = (res, session) => {
    res.cookie(service.publicCookieName, session.token, service.publicCookieOptions);
};

function respond(res, result) {
    if (result.success === false) {
        return res.status(result.status).json({ message: result.message, ...(result.code && { code: result.code }) });
    }
    const { session, ...body } = result;
    if (session) exports.writeUserCookie(res, session);
    return res.status(result.status).json(body);
}

exports.login = async (req, res) => {
    const result = await service.login(req.body, req.cookies[service.publicCookieName], req.websiteAuthConfig);
    return respond(res, result);
};

exports.getCurrentUser = async (req, res) => {
    const result = await service.getCurrentUser(req.cookies[service.publicCookieName]);
    if (result.status === 401) res.clearCookie(service.publicCookieName, service.publicCookieOptions);
    return respond(res, result);
};

exports.logout = (req, res) => {
    const result = service.logout(req.cookies[service.publicCookieName]);
    res.clearCookie(service.publicCookieName, service.publicCookieOptions);
    return respond(res, result);
};

exports.redeemHandoff = async (req, res) => {
    try {
        const session = await service.redeemHandoff(req.body.code, req.websiteAuthConfig, req.cookies[cookieName]);
        if (!session) return res.status(401).json({ message: "This sign-in transfer expired. Return to the website and sign in again." });
        writeAdminCookie(res, session);
        return res.redirect(303, req.websiteAuthConfig.origin + "/dashboard");
    } catch {
        return res.status(503).json({ message: "Organizer sign-in is temporarily unavailable." });
    }
};
