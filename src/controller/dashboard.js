const dashboardService = require("../services/dashboard");
const errorMessage = require("../../common/errorMessage");


exports.get = async (req, res) => {
    try {
        const getUser = await dashboardService.get(req.user, res);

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