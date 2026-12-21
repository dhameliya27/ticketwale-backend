const verification = require("../services/publicVerification.services");
const store = require("../utils/websiteVerificationStore");

function requestContext(req, role, flow) {
    return {
        token: req.cookies[store.cookieName(role, flow)],
        address: req.socket.remoteAddress ?? "unknown",
        provider: req.websiteDelivery,
    };
}

function send(res, outcome, role, flow) {
    const { flowToken, clearChallenge, ...body } = outcome;
    if (clearChallenge) res.clearCookie(store.cookieName(role, flow), store.cookieOptions);
    if (flowToken) {
        res.cookie(store.cookieName(role, flow), flowToken, { ...store.cookieOptions, maxAge: 50 * 60 * 1000 });
    }
    if (!body.success) return res.status(body.status).json({ message: body.message, ...(body.code && { code: body.code }) });
    return res.status(body.status).json(body);
}

function errorResponse(res) {
    return res.status(503).json({ message: "Website verification is temporarily unavailable." });
}

exports.getState = async (req, res) => {
    try {
        const { role, flow } = req.websiteVerification;
        return send(res, await verification.getState(req.websiteVerification, requestContext(req, role, flow)), role, flow);
    } catch {
        return errorResponse(res);
    }
};

function register(role) {
    return async (req, res) => {
        try {
            return send(res, await verification.register(req.websiteVerification, role,
                requestContext(req, role, "registration")), role, "registration");
        } catch {
            return errorResponse(res);
        }
    };
}

exports.registerUser = register("user");
exports.registerOrganizer = register("organizer");

function challengeStep(method, flow) {
    return async (req, res) => {
        try {
            const { role } = req.websiteVerification;
            return send(res, await verification[method](req.websiteVerification, flow, requestContext(req, role, flow)), role, flow);
        } catch {
            return errorResponse(res);
        }
    };
}

exports.verifyRegistration = challengeStep("verifyOtp", "registration");
exports.resendRegistration = challengeStep("resend", "registration");
exports.verifyRecovery = challengeStep("verifyOtp", "recovery");
exports.resendRecovery = challengeStep("resend", "recovery");

exports.forgotPassword = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        return send(res, await verification.forgotPassword(req.websiteVerification,
            requestContext(req, role, "recovery")), role, "recovery");
    } catch {
        return errorResponse(res);
    }
};

exports.setPassword = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const result = await verification.setPassword(req.websiteVerification, requestContext(req, role, "registration"));
        if (!result.success) return send(res, result, role, "registration");
        res.clearCookie(store.cookieName(role, "registration"), store.cookieOptions);
        const { account, ...outcome } = result;
        if (account) {
            const { createUserSession, userIdentity, publicCookieName } = require("../services/publicAuth.services");
            const { writeUserCookie } = require("./publicAuth");
            const session = createUserSession(account, req.cookies[publicCookieName]);
            if (!session) return res.status(503).json({ message: "Your account was created. Sign in to start a session." });
            writeUserCookie(res, session);
            outcome.data = userIdentity(account);
        }
        return send(res, outcome, role, "registration");
    } catch {
        return errorResponse(res);
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { role } = req.websiteVerification;
        const result = await verification.resetPassword(req.websiteVerification, requestContext(req, role, "recovery"));
        if (result.success) res.clearCookie(store.cookieName(role, "recovery"), store.cookieOptions);
        return send(res, result, role, "recovery");
    } catch {
        return errorResponse(res);
    }
};
