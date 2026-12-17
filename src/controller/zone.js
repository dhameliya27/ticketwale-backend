const zoneService = require("../services/zone.service");
const errorMessage = require("../../common/errorMessage");

exports.createZone = async (req, res) => {
  try {

    const response = await zoneService.createZone(req.body, req.auth);

    return res.status(response.status).json(response);

  } catch (error) {
    console.log("::::error>>>>",error)
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getAllZone = async (req, res) => {
  try {

    const response = await zoneService.getAllZone(req.params, req.query,  req.auth);

    return res.status(response.status).json(response);

  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getZoneById = async (req, res) => {
  try {

    const response = await zoneService.getZoneById(
      req.params,
      req.auth
    );

    return res.status(response.status).json(response);

  } catch (error) {
      console.log(":::getZoneById:::",error)
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.updateZone = async (req, res) => {
  try {

    const response = await zoneService.updateZone(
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

exports.deleteZone = async (req, res) => {
  try {

    const response = await zoneService.deleteZone(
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