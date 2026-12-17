const userService = require("../services/user.services");
const errorMessage = require("../../common/errorMessage");


exports.register = async (req, res) => {
    try {
        const registerUser = await userService.register(req.body);

        if (!registerUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (registerUser.success === false) {
            return res.status(registerUser.status).json({
                message: registerUser.message
            });
        }

        return res.status(201).json(registerUser);

    } catch (error) {
        console.log("::::::error 11::::", error.message)
        res.status(errorMessage.DATABASE[0]).json({
            message: error
        });
    }
};

exports.login = async (req, res) => {
    try {
        const loginUser = await userService.login(req.body, res);

        if (!loginUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (loginUser.success === false) {
            return res.status(loginUser.status).json({
                message: loginUser.message
            });
        }

        return res.status(201).json(loginUser);
    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.getUser = async (req, res) => {
    try {
        const getUser = await userService.getUser(req.user, res);

        if (!getUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (getUser.success === false) {
            return res.status(getUser.status).json({
                message: getUser.message
            });
        }

        return res.status(200).json(getUser);
    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.updateUser = async (req, res) => {
    try {
        const updateUserData = await userService.updateUser(req.body, req.user);

        if (!updateUserData) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (updateUserData.success === false) {
            return res.status(updateUserData.status).json({
                message: updateUserData.message
            });
        }

        return res.status(200).json(updateUserData);
    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.changePassword = async (req, res) => {
    try {
        const chnageUserPass = await userService.changePassword(req, res);

        if (!chnageUserPass) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (chnageUserPass.success === false) {
            return res.status(chnageUserPass.status).json({
                message: chnageUserPass.message
            });
        }

        return res.status(200).json(chnageUserPass);
    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.logout = async (req, res) => {
    try {
        const getUser = await userService.logout(req.user, req?.headers?.jwt, req.query.fcm);

        if (!getUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (getUser.success === false) {
            return res.status(getUser.status).json({
                message: getUser.message
            });
        }

        return res.status(200).json(getUser);
    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.sendOtp = async (req, res) => {
    try {
        const sentUser = await userService.sendOtp(req.body);

        if (!sentUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (sentUser.success === false) {
            return res.status(sentUser.status).json({
                message: sentUser.message
            });
        }

        return res.status(200).json(sentUser);
    } catch (error) {
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.getAllUser = async (req, res) => {
    try {
        const getUser = await userService.getAllUser(req.query, req.user);

        if (!getUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (getUser.success === false) {
            return res.status(getUser.status).json({
                message: getUser.message
            });
        }

        return res.status(200).json(getUser);
    } catch (error) {
        console.log("::::::error::::", error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.updateFcmToken = async (req, res) => {
    try {
        const { fcmToken } = req.body;
        const userId = req.user._id;

        if (!fcmToken) {
            return res.status(400).json({
                success: false,
                message: 'fcmToken is required',
            });
        }

        const User = require('../../model/user.model');
        const user = await User.findByIdAndUpdate(
            userId,
            {
                fcmToken,
                fcmTokenUpdatedAt: new Date(),
            },
            { new: true }
        );

        return res.status(200).json({
            success: true,
            message: 'FCM token updated successfully',
            body: {
                userId: user._id,
                fcmTokenUpdatedAt: user.fcmTokenUpdatedAt,
            },
        });
    } catch (error) {
        console.error('Error updating FCM token:', error);
        return res.status(500).json({
            success: false,
            message: "Something went wrong",
        });
    }
};