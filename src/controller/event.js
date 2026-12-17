const eventService = require("../services/event.service");
const errorMessage = require("../../common/errorMessage");

exports.createEvent = async (req, res) => {
  try {

    const response = await eventService.createEvent(req.body, req.auth);

    return res.status(response.status).json(response);

  } catch (error) {
    console.log("::::error>>>>", error)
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

exports.updateEvent = async (req, res) => {
  try {

    const response = await eventService.updateEvent(
      req.params,
      req.body,
      req.auth
    );

    return res.status(response.status).json(response);

  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.deleteEvent = async (req, res) => {
  try {

    const response = await eventService.deleteEvent(
      req.params,
      req.body,
      req.auth
    );

    return res.status(response.status).json(response);

  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.publicEvent = async (req, res) => {
  try {

    const response = await eventService.publicEvent(req.query, req.auth);

    return res.status(response.status).json(response);

  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.publicGetEventById = async (req, res) => {
  try {

    const response = await eventService.publicGetEventById(req.params, req.auth);

    return res.status(response.status).json(response);

  } catch (error) {
    console.log(":::getEventById:::", error)
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.assignEvent = async (req, res) => {
  try {
    const response = await eventService.assignEvent(req.params, req.body, req.auth);
    return res.status(response.status).json(response);
  } catch (error) {
    console.log(":::getEventById:::", error)
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.deleteAssignEvent = async (req, res) => {
  try {
    const response = await eventService.deleteAssignEvent(req.params, req.auth);
    return res.status(response.status).json(response);
  } catch (error) {
    console.log(":::getEventById:::", error)
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getAssignEvent = async (req, res) => {
  try {
    const response = await eventService.getAssignEvent(req.query, req.auth);
    return res.status(response.status).json(response);
  } catch (error) {
    console.log(":::getEventById:::", error)
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};