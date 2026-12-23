const Auth = require("../../model/auth.model");
const errorMessage = require("../../common/errorMessage");
const commonFunc = require("../../common/commonFunction");
const validationSchema = require("../../src/validation/auth");
const bcrypt = require("bcrypt");
const { _, omit } = require("lodash");
const CryptoJS = require("crypto-js");
const { encrypt } = require("../../common/commonFunction");
const jwt = require("jsonwebtoken");


const userToken = async (userId, tokensArray, hashIds) => {
    try {
        const tokenGenerater = await encrypt(userId);

        const generateToken = await jwt.sign({ data: tokenGenerater }, process.env.USER_AUTH_TOKEN);
        const hash = CryptoJS.SHA256(userId).toString();
        tokensArray.push({ token: generateToken, hashId: hash })

        const tokenGeneret = await Auth.updateOne(
            { authId: userId },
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
            const existingUser = await Auth.findOne({
                $or: [
                    { email: body.email },
                    { phone: body.phone }
                ]
            });
            if (existingUser) {
                obj = {
                    success: false,
                    status: 400,
                    message: "Please Check Email and Phone Number exitst.",
                }
                return obj;
            } else {
                const authId = await commonFunc.uniqueNumber('auth');
                const insertUser = new Auth({
                    authId: authId,
                    role: "organizer",
                    ...body,
                });
                const saveData = await insertUser.save();

                obj = {
                    success: true,
                    status: 201,
                    message: "Registration is successfully",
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
            const { email, password } = body;
            const checkEmail = await Auth.findOne({ email: email, role: { $ne: "website_staff" } });
            if (checkEmail == null) {
                obj = {
                    success: false,
                    status: errorMessage.LOGIN_ISSUE[0],
                    message: errorMessage.LOGIN_ISSUE[1],
                }
                return obj;
            } else {

                const checkPass = await bcrypt.compare(password, checkEmail.password);
                if (checkPass == true) {
                    const newToken = await userToken(checkEmail.authId, checkEmail.tokens);
                    if (body?.fcmToken) {
                        await Auth.findByIdAndUpdate(checkEmail._id, { fcmToken: body?.fcmToken }, { new: true })
                    }
                    const findLoginUser = await Auth.findById(checkEmail._id).select(" -password -tokens ").lean()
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

    getAuth: async (auth) => {
        let obj = {};
        try {
            const id = auth._id
            const showData = await Auth.findById({ _id: id })

            if (showData == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const newRes = omit(showData.toObject(), ["password", "tokens"])
                obj = {
                    success: true,
                    status: 200,
                    message: "Auth Details Fetched",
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

    updateAuth: async (params, body, auth) => {
        let obj = {};
        try {
            const findUser = await Auth.findOne({ _id: params.id, role: { $ne: "website_staff" } })
            if (findUser == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const userUpdate = await Auth.findByIdAndUpdate(
                    { _id: findUser._id },
                    { $set: { ...body, updated_by: auth._id } },
                    { new: true }
                );
                const findNewUser = await Auth.findOne({ _id: params.id, role: { $ne: "website_staff" } }).select(" -password -tokens ").lean()
                obj = {
                    success: true,
                    status: 200,
                    message: "Auth User Updated Successfully",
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

    changePassword: async (body, auth) => {
        let obj = {};
        try {
            const findUser = await Auth.findById({ _id: auth._id })
            const password = body.old_password

            if (findUser == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const checkPass = await bcrypt.compare(password, findUser.password);
                if (checkPass == false) {
                    obj = {
                        success: false,
                        status: 400,
                        message: errorMessage.CHECK_PASSWORD,
                    }
                    return obj;
                }
                const newPassword = await bcrypt.hash(body.new_password, 10);
                await Auth.findByIdAndUpdate(
                    { _id: findUser._id },
                    { $set: { password: newPassword, tokens: [], is_first: true } },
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
            console.log("::::::error::::", error);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    getAllUser: async (query, auth) => {
        let obj = {};
        try {
            if ([null, undefined, "undefined", "null"].includes(auth?.role) || auth?.role !== "SAP") {
                obj = {
                    success: false,
                    status: 409,
                    message: "You don't have access",
                }
                return obj;
            }
            const { search, page = 1, limit = 10 } = query;
            let filter = { role: "organizer" }
            if (search) {
                filter.name = { $regex: search, $options: "i" };
            }
            const pageNumber = parseInt(page, 10);
            let limitNumber = parseInt(limit, 10);
            limitNumber = limitNumber <= 100 ? limitNumber : 100;
            const totalUsers = await Auth.countDocuments(filter);

            const users = await Auth.aggregate([
                { $match: filter },
                {
                    $lookup: {
                        from: "organizations",
                        localField: "organization_id",
                        foreignField: "_id",
                        as: "organization"
                    }
                },
                { $unwind: { path: "$organization", preserveNullAndEmptyArrays: true } },
                {
                    $project: {
                        _id: 0,
                        auth: {
                            $mergeObjects: [
                                "$$ROOT",
                                { organization: "$organization" }
                            ]
                        }
                    }
                },
                { $replaceRoot: { newRoot: "$auth" } },
                // Remove sensitive fields
                {
                    $unset: [
                        "organization_id",
                        "organization.contact_email",
                        "password",
                        "tokens",
                        "fcmToken",
                        "accessToken",
                        "refreshToken",
                        "resetPasswordToken",
                        "resetPasswordExpires",
                        "__v"
                    ]
                },
                { $skip: (pageNumber - 1) * limitNumber },
                { $limit: limitNumber }
            ]);


            // const users = await Auth.find(filter)
            //     .populate({path: "organization_id"})
            //     .select(" authId role name email phone createdAt updatedAt")
            //     .skip((pageNumber - 1) * limitNumber)
            //     .limit(limitNumber);

            obj = {
                pagination: {
                    total: totalUsers,
                    page: pageNumber,
                    limit: limitNumber,
                    totalPages: Math.ceil(totalUsers / limitNumber),
                },
                users: users,
            };
            return obj;
        } catch (error) {
            console.log("::::::error::::", error.message);

            obj = {
                success: false,
                status: 500,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    logout: async (auth, jwt, fcm) => {
        let obj = {};
        try {
            const id = auth._id
            const showData = await Auth.findById({ _id: id })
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
                await Auth.findByIdAndUpdate(
                    { _id: auth._id },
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
    },

    changeUserPassword: async (params, body, auth) => {
        let obj = {};
        try {
            const findUser = await Auth.findOne({ _id: params.id, role: { $ne: "website_staff" } })
            const password = body.new_password

            if (findUser == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const newPassword = await bcrypt.hash(password, 10);
                await Auth.findByIdAndUpdate(
                    { _id: findUser._id },
                    { $set: { password: newPassword, tokens: [], updated_by: auth._id } },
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
            console.log("::::::error::::", error);

            obj = {
                success: false,
                status: 400,
                message: "Something went wrong",
            }
            return obj;
        }
    },

    createRegister: async (body, auth) => {
        let obj = {}
        try {
            const checkOrag = await Auth.findOne({ _id: auth?.org_id || auth?._id, is_status: true })
            if (!checkOrag) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            }
            const existingUser = await Auth.findOne({
                $or: [
                    { email: body.email },
                    { phone: body.phone }
                ]
            });
            if (existingUser) {
                obj = {
                    success: false,
                    status: 400,
                    message: "User already exitst.",
                }
                return obj;
            } else {
                const authId = await commonFunc.uniqueNumber('auth');
                const insertUser = new Auth({
                    authId: authId,
                    ...body,
                    created_by: auth._id,
                    org_id: auth?.org_id || auth?._id,
                    organization_id: auth?.organization_id,
                });
                const saveData = await insertUser.save();

                obj = {
                    success: true,
                    status: 201,
                    message: "Registration is successfully",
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

    getUserAuth: async (params) => {
        let obj = {};
        try {
            const id = params.id
            const showData = await Auth.findOne({ _id: id, role: { $ne: "website_staff" } })

            if (showData == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const newRes = omit(showData.toObject(), ["password", "tokens"])
                obj = {
                    success: true,
                    status: 200,
                    message: "Auth Details Fetched",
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

    getAllUserAuth: async (query, auth) => {
        let obj = {};
        try {
            const queryObj = { role: { $ne: "website_staff" } }
            const limit = query?.limit || 10
            const page = query?.page || 1
            const skip = (page - 1) * limit;

            if (query?.role) {
                queryObj["role"] = { $in: query?.role, $ne: "website_staff" }
            }
            if (query?.is_status) {
                queryObj["is_status"] = query?.is_status
            }
            if (query?.status) {
                queryObj["status"] = { $in: query?.status }
            }
            queryObj["org_id"] = auth?.org_id || auth?._id
            let showData = await Auth.find(queryObj).skip(skip).limit(limit).lean();
            showData = _.map(showData, user => _.omit(user, ["password", "tokens"]));
            const total = await Auth.countDocuments(queryObj);

            return {
                success: true,
                status: 200,
                message: "Auth Details Fetched",
                data: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                    user: showData
                },
            };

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

    deleteUserAuth: async (params, body, auth) => {
        let obj = {};
        try {
            const id = params.id
            const showData = await Auth.findOne({ _id: id, role: { $ne: "website_staff" } })

            if (showData == null) {
                obj = {
                    success: false,
                    status: errorMessage.UNAUTHORIZED[0],
                    message: errorMessage.UNAUTHORIZED[1],
                }
                return obj;
            } else {
                const checkPass = await bcrypt.compare(body.password, auth.password);
                if (checkPass == true) {
                    await Auth.deleteOne({ _id: id, role: { $ne: "website_staff" } })
                    obj = {
                        success: true,
                        status: 200,
                        message: "Auth Delete Successfully",
                    }
                    return obj;
                } else {
                    obj = {
                        success: false,
                        status: 400,
                        message: errorMessage.CHECK_PASSWORD,
                    }
                    return obj;
                }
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


};

module.exports = userService;
