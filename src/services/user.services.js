const User = require("../../model/user.model");
const errorMessage = require("../../common/errorMessage");
const commonFunc = require("../../common/commonFunction");
const validationSchema = require("../validation/user");
const bcrypt = require("bcrypt");
const {
    pick
} = require("lodash");
const CryptoJS = require("crypto-js");
const { encrypt } = require("../../common/commonFunction");
const jwt = require("jsonwebtoken");
const rozarpayHelper = require("../../helpers/razorpay");
const axios = require("axios");
const crypto = require("crypto");
const Setting = require("../../model/setting");
const { allowsLegacyPhoneLogin } = require("../v1/utils/websiteIdentity");


const userToken = async (userId, tokensArray, hashIds) => {
    try {
        const tokenGenerater = await encrypt(userId);

        const generateToken = await jwt.sign({ data: tokenGenerater }, process.env.USER_AUTH_TOKEN);
        const hash = CryptoJS.SHA256(userId).toString();
        tokensArray.push({ token: generateToken, hashId: hash })

        const tokenGeneret = await User.updateOne(
            { userId: userId },
            { $set: { tokens: tokensArray } },
            { new: true }
        );
        return `${generateToken}!${hash}`;

    } catch (error) {
        console.log("::::error::::", error);

    }
};

const userService = {
    register: async (body) => {
        let obj = {}
        try {
            const { error } = validationSchema.registerSchema.validate(body);
            if (error) {
                obj = {
                    success: false,
                    status: 400,
                    message: error.message,
                }
                return obj;
            }
            const checkEmail = await User.findOne({ email: body.email });
            if (checkEmail == null) {
                const userId = await commonFunc.uniqueNumber('user');
                const insertUser = new User({
                    userId: userId,
                    ...body,
                });
                const saveData = await insertUser.save();


                obj = {
                    success: true,
                    status: 201,
                    message: "Registration is successfully",
                }
                return obj;
            } else {
                obj = {
                    success: false,
                    status: 400,
                    message: "Email already exitst.",
                }
                return obj;
            }

        } catch (error) {
            console.log("::::::error 1::::", error.stack);
            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    login: async (body) => {
        let obj = {};
        try {
            const { error } = validationSchema.loginValidationSchema.validate(body);
            if (error) {
                obj = {
                    success: false,
                    status: 400,
                    message: error.message,
                }
                return obj;
            }

            const { phone, otp, name, fcmToken } = body;
            let checkPhone = await User.findOne({ phone: phone });
            if (!await allowsLegacyPhoneLogin(checkPhone, phone)) {
                return {
                    success: false,
                    status: errorMessage.LOGIN_ISSUE[0],
                    message: errorMessage.LOGIN_ISSUE[1],
                };
            }
            if (checkPhone == null) {
                body["userId"] = await commonFunc.uniqueNumber('user');
                checkPhone = await User.create(body)
            }

            const dbOtp = "000000"
            const sett = await Setting.findById("6a6c5501bc1b80a6d8f4ef21")
            if (sett?.is_otp == true) {
                const newToken = await userToken(checkPhone.userId, checkPhone.tokens, checkPhone.hash);
                const fcm = checkPhone?.fcmToken || []
                fcm.push(...fcmToken)
                const findLoginUser = await User.findById(checkPhone._id).select(" -_id -password -tokens ").lean()
                const currentTime = new Date();
                const expiryTime = new Date(findLoginUser.otpExpire);
                if (currentTime <= expiryTime) {
                    if (findLoginUser.otp == otp) {
                        await User.findByIdAndUpdate(checkPhone._id,
                            {
                                name: name,
                                $addToSet: {
                                    fcmToken: {
                                        $each: fcm
                                    }
                                }
                            },
                            {
                                new: true,
                            }
                        );
                        delete findLoginUser.otp
                        findLoginUser["token"] = newToken;
                        obj = {
                            success: true,
                            status: 200,
                            message: "Login successfully",
                            data: await encrypt(JSON.stringify(findLoginUser))
                        }
                        return obj;
                    } else {
                        obj = {
                            success: false,
                            status: 400,
                            message: "Wrong OTP",
                        }
                        return obj;
                    }
                } else {
                    obj = {
                        success: false,
                        status: 400,
                        message: "OTP has expired",
                    }
                    return obj;
                }

            } else if (sett?.is_otp == false) {
                const newToken = await userToken(checkPhone.userId, checkPhone.tokens, checkPhone.hash);
                const fcm = checkPhone?.fcmToken || []
                fcm.push(...fcmToken)
                const findLoginUser = await User.findById(checkPhone._id).select(" -_id -password -tokens -otp ").lean()
                await User.findByIdAndUpdate(checkPhone._id,
                    {
                        name: name,
                        $addToSet: {
                            fcmToken: {
                                $each: fcm
                            }
                        }
                    },
                    {
                        new: true,
                    }
                );
                delete findLoginUser.otp
                findLoginUser["token"] = newToken;
                obj = {
                    success: true,
                    status: 200,
                    message: "Login successfully",
                    data: await encrypt(JSON.stringify(findLoginUser))
                }
                return obj;
            } else {
                obj = {
                    success: false,
                    status: errorMessage.LOGIN_ISSUE[0],
                    message: errorMessage.LOGIN_ISSUE[1],
                }
                return obj;
            }

        } catch (error) {
            console.log("::::::error::::", error);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    getUser: async (user) => {
        let obj = {};
        try {
            const id = user.userId
            const showData = await User.findOne({ userId: id })

            if (showData == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const newRes = pick(showData, ["userId", "email", "name", "phone", "role"])
                obj = {
                    success: true,
                    status: 200,
                    message: "User Details.",
                    data: newRes
                }
                return obj;
            }
        } catch (error) {
            console.log("::::::error::::", error.message);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    updateUser: async (body, user) => {
        let obj = {};
        try {
            const findUser = await User.findOne({ userId: user.userId })
            const { error } = validationSchema.updateUserSchema.validate(body);
            if (error) {
                obj = {
                    success: false,
                    status: 400,
                    message: error.message,
                }
                return obj;
            }
            if (findUser == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const userUpdate = await User.findByIdAndUpdate(
                    { _id: findUser._id },
                    { $set: { ...body, } },
                    { new: true }
                );
                const findNewUser = await User.findOne({ userId: user.userId }).select(" -_id -password -tokens -otp ").lean()
                obj = {
                    success: true,
                    status: 200,
                    message: "User Updated Successfully",
                    data: findNewUser
                }
                return obj;
            }
        } catch (error) {
            console.log("::::::error::::", error.message);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    changePassword: async (body, user) => {
        let obj = {};
        try {
            const findUser = await User.findOne({ userId: user.userId })
            const { error } = validationSchema.changePasswordValidationSchema.validate(body);
            if (error) {
                obj = {
                    success: false,
                    status: 400,
                    message: error.message,
                }
                return obj;
            }

            const password = body.password

            if (findUser == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const newPassword = await bcrypt.hash(password, 10);
                await User.findByIdAndUpdate(
                    { _id: findUser._id },
                    { $set: { password: newPassword, tokens: [] } },
                    { new: true }
                );

                obj = {
                    success: true,
                    status: 200,
                    message: "Password changes successfully",
                }
                return obj;
            }

        } catch (error) {
            console.log("::::::error::::", error.message);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    sendOtp: async (body) => {
        let obj = {};
        try {
            const { error } = validationSchema.sentOtpValidationSchema.validate(body);
            if (error) {
                obj = {
                    success: false,
                    status: 400,
                    message: error.message,
                }
                return obj;
            }
            const phone = body.phone
            const generateOTP = crypto.randomInt(100000, 1000000).toString();
            const showData = await User.findOne({ phone: phone })
            if (!showData || !await allowsLegacyPhoneLogin(showData, phone)) {
                obj = {
                    success: false,
                    status: 400,
                    message: "User Not found",
                }
                return obj;
            }

            const url = `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION}/${process.env.NEW_PHONE_ID}/messages`;

            const payload = {
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: body.phone,
                type: "template",
                template: {
                    name: "login_otp",
                    language: { code: "en" },
                    components: [
                        { type: "body", parameters: [{ type: "text", text: generateOTP }] },
                        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: generateOTP }] }
                    ]
                }
            };

            const response = await axios.post(url, payload, {
                headers: {
                    Authorization: `Bearer ${process.env.ACCESS_TOKEN}`,
                    "Content-Type": "application/json"
                }
            });
            const futureTime = Date.now() + 30 * 1000;
            await User.findOneAndUpdate({ phone: phone }, { otp: String(generateOTP), otpExpire: futureTime }, { new: true })


            obj = {
                success: true,
                status: 200,
                message: "User OTP Sent successfully."
            };
            return obj;
        } catch (error) {
            console.log("::::::error::::", error.message);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    getAllUser: async (query, user) => {
        try {
            const { search, page = 1, limit = 10 } = query;
            let filter
            if (search) {
                filter.name = { $regex: search, $options: "i" };
            }
            const pageNumber = parseInt(page, 10);
            const limitNumber = parseInt(limit, 10);
            const totalUsers = await User.countDocuments(filter);
            const users = await User.find(filter).select(" userId role name email phone createdAt updatedAt")
                .skip((pageNumber - 1) * limitNumber)
                .limit(limitNumber);

            return {
                pagination: {
                    total: totalUsers,
                    page: pageNumber,
                    limit: limitNumber,
                    totalPages: Math.ceil(totalUsers / limitNumber),
                },
                users: users,
            };
        } catch (error) {

        }
    },

    logout: async (user, jwt, fcm) => {
        let obj = {};
        try {
            const id = user.userId
            const showData = await User.findOne({ userId: id })

            if (showData == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const removeToken = showData.tokens.filter((v) => v.token != jwt)
                const removeFcm = showData.fcmToken.filter((v) => v != fcm)
                await User.findByIdAndUpdate(
                    { _id: user._id },
                    { $set: { tokens: removeToken, fcmToken: removeFcm } },
                    { new: true }
                );
                obj = {
                    success: true,
                    status: 200,
                    message: "Logout User successfully",
                }
                return obj;
            }
        } catch (error) {
            console.log("::::::error::::", error.message);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    }
};

module.exports = userService;
