const verification = require("../services/publicVerification.services");
const store = require("../utils/websiteVerificationStore");
const { createUserSession, userIdentity, publicCookieName } = require("../services/publicAuth.services");
const { writeUserCookie } = require("./publicAuth.controller");

function requestContext(req, role, flow) {
    return {
        token: req.cookies[store.cookieName(role, flow)],
        address: req.socket.remoteAddress ?? "unknown",
        provider: req.websiteDelivery,
    };
}

function updateChallengeCookie(res, role, flow, flowToken, clearChallenge) {
    const name = store.cookieName(role, flow);
    if (clearChallenge) {
        res.clearCookie(name, store.cookieOptions);
    }
    if (flowToken) {
        res.cookie(name, flowToken, { ...store.cookieOptions, maxAge: 50 * 60 * 1000 });
    }
}

exports.getState = async (req, res) => {
    try {
        const { role, flow } = req.websiteVerification;
        const outcome = await verification.getState(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.registerUser = async (req, res) => {
    try {
        const role = "user";
        const flow = "registration";
        const outcome = await verification.registerUser(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.registerOrganizer = async (req, res) => {
    try {
        const role = "organizer";
        const flow = "registration";
        const outcome = await verification.registerOrganizer(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.verifyRegistration = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const flow = "registration";
        const outcome = await verification.verifyRegistration(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.resendRegistration = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const flow = "registration";
        const outcome = await verification.resendRegistration(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.verifyRecovery = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const flow = "recovery";
        const outcome = await verification.verifyRecovery(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.resendRecovery = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const flow = "recovery";
        const outcome = await verification.resendRecovery(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const flow = "recovery";
        const outcome = await verification.forgotPassword(req.websiteVerification, requestContext(req, role, flow));
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.setPassword = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const flow = "registration";
        const { account, ...outcome } = await verification.setPassword(req.websiteVerification, requestContext(req, role, flow));
        if (outcome.success) {
            res.clearCookie(store.cookieName(role, flow), store.cookieOptions);
            if (account) {
                const session = createUserSession(account, req.cookies[publicCookieName]);
                if (!session) {
                    return res.status(503).json({ message: "Your account was created. Sign in to start a session." });
                }
                writeUserCookie(res, session);
                outcome.data = userIdentity(account);
            }
        }
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const flow = "recovery";
        const outcome = await verification.resetPassword(req.websiteVerification, requestContext(req, role, flow));
        if (outcome.success) {
            res.clearCookie(store.cookieName(role, flow), store.cookieOptions);
        }
        const { flowToken, clearChallenge, ...body } = outcome;
        updateChallengeCookie(res, role, flow, flowToken, clearChallenge);
        if (!body.success) {
            return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
        }
        return res.status(body.status).json(body);
    } catch {
        return res.status(503).json({ message: "Website verification is temporarily unavailable." });
    }
};
