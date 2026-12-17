const eventService = require("../../services/user/event");
const errorMessage = require("../../../common/errorMessage");

exports.home = async (req, res) => {
  try {

    const response = await eventService.home(req.query);

    return res.status(response.status).json(response);

  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};
exports.getAllEvents = async (req, res) => {
  try {

    const response = await eventService.getAllEvents(req.query, req.auth);

    return res.status(response.status).json(response);

  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getEventById = async (req, res) => {
  try {

    const response = await eventService.getEventById(
      req.params,
      req.auth
    );

    return res.status(response.status).json(response);

  } catch (error) {
    console.log(":::getEventById:::", error)
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};