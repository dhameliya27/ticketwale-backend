const authService = require("../services/auth.services");
const errorMessage = require("../../common/errorMessage");


exports.register = async (req, res) => {
    try {
        const registerUser = await authService.register(req.body);
        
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
        console.log("::::::error 11::::",error.message)
        res.status(errorMessage.DATABASE[0]).json({
            message: error
        });
    }
};

exports.login = async (req, res) => {
    try {
        const loginUser = await authService.login(req.body, res);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.getAuth = async (req, res) => {
    try {
        const getUser = await authService.getAuth(req.auth);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.updateAuth = async (req, res) => {
    try {
        const updateUserData = await authService.updateAuth(req.params, req.body, req.auth);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.changePassword = async (req, res) => {
    try {
        const chnageUserPass = await authService.changePassword(req.body, req.auth);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.logout = async(req, res) => {
    try {
        console.log(":::req.query.fcm:::",req.query.fcm)
        const getUser = await authService.logout(req.auth, req?.headers?.jwt, req.query.fcm);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.sendOtp = async (req, res) => {
    try {
        const getUser = await authService.logout(req.user, req?.headers?.jwt);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.getAllUser = async (req, res) => {
    try {
        const getUser = await authService.getAllUser(req.query, req.auth);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.createSubUser = async (req, res) => {
    try {
        const registerSubUser = await authService.createRegister(req.body, req.auth);
        
        if (!registerSubUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (registerSubUser.success === false) {
            return res.status(registerSubUser.status).json({
                message: registerSubUser.message
            });
        }

        return res.status(201).json(registerSubUser);

    } catch (error) {
        console.log("::::::error 11::::",error.message)
        res.status(errorMessage.DATABASE[0]).json({
            message: error
        });
    }
};

exports.changeUserPassword = async (req, res) => {
    try {
        const chnageUserPass = await authService.changeUserPassword(req.params, req.body, req.auth);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.getSubUser = async (req, res) => {
    try {
        const getUser = await authService.getUserAuth(req.params);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.getAllSubUser = async (req, res) => {
    try {
        const getUser = await authService.getAllUserAuth(req.query, req.auth);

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
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};

exports.deleteSubUser = async (req, res) => {
    try {
        const deleteUser = await authService.deleteUserAuth(req.params, req.body, req.auth);

        if (!deleteUser) {
            return res.status(errorMessage.DATABASE[0]).json({
                message: errorMessage.DATABASE[1]
            });
        }

        if (deleteUser.success === false) {
            return res.status(deleteUser.status).json({
                message: deleteUser.message
            });
        }

        return res.status(200).json(deleteUser);
    } catch (error) {
        console.log("::::::error::::",error)
        res.status(errorMessage.DATABASE[0]).json({
            message: errorMessage.DATABASE[1]
        });
    }
};