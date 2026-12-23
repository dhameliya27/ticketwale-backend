require("dotenv").config();
const jwt = require("jsonwebtoken");
const Auth = require("../model/auth.model");
const {
    encrypt,
    decrypt
} = require("../common/commonFunction");

exports.verifyUser = async (req, res, next) => {
    try {

        const Token = req.headers.jwt        
        if (!Token) {
            return res.status(403).json({
                message: "FORBIDEN",
                status: 403
            })
        }

        try {
            const decoded = jwt.verify(Token, process.env.USER_AUTH_TOKEN);
            const decryptUid = await decrypt(decoded.data);
            const data = await Auth.findOne({ authId: decryptUid, role: { $ne: "website_staff" }, tokens: { $elemMatch: { token: Token } } });
            
            if (data) {
                const decryptToken = data.tokens.filter((v) => v.token == Token)[0]["token"];       
                req.auth = data;
                if (Token == decryptToken) {
                    next();
                } else {
                    return res.status(401).json({
                        message: "UNAUTHORIZED",
                        status: 401
                    })
                }

            } else {
                return res.status(404).json({
                    message: "DATA NOT FOUND!",
                    status: 404
                })
            }
        } catch (jwtError) {
            // JWT verification failed (malformed token, invalid signature, expired, etc.)
            console.log("JWT Error:", jwtError.message);
            return res.status(401).json({
                message: "UNAUTHORIZED",
                status: 401
            })
        }

    } catch (error) {

        console.log("ERROR::", error);
        return res.status(500).json({
            message: "SOMETHING WENT WRONG",
            status: 500
        })

    }
}
