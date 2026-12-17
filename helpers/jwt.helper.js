const jwt = require("jsonwebtoken");

const jwtHelper = {
    signQRPayload: (payload, exp_date) => {
        const secret = process.env.SECRET_KEY || "ticket-secret-key";
        // return jwt.sign(payload, secret, { expiresIn: "365d" });
        return jwt.sign(
            {
                ...payload,
                exp: exp_date
            },
            secret
        );
    },

    verifyQRPayload: (token) => {
        try {
            const secret = process.env.SECRET_KEY || "ticket-secret-key";
            return jwt.verify(token, secret);
        } catch (error) {
            console.error("JWT verification error:", error.message);
            return null;
        }
    },

    generateTicketToken: () => {
        return jwt.sign(
            { timestamp: Date.now(), random: Math.random() },
            process.env.SECRET_KEY || "ticket-secret-key",
            { expiresIn: "365d" }
        );
    },
};

module.exports = jwtHelper;
