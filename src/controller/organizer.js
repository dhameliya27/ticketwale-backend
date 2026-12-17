const organizerService = require("../services/organizer.service");
const errorMessage = require("../../common/errorMessage");

exports.createOrganizer = async (req, res) => {
  try {
    const response = await organizerService.createOrganizer(req.body, req.auth);
    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.updateOrganizer = async (req, res) => {
  try {
    const response = await organizerService.updateOrganizer(
      req.params,
      req.body,
    );

    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getOrganizer = async (req, res) => {
  try {
    const response = await organizerService.getOrganizer(req.params, req.auth);

    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getAllOrganizers = async (req, res) => {
  try {
    const response = await organizerService.getAllOrganizers();

    return res.status(response.status).json(response);
  } catch (error) {
    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.deleteOrganizer = async (req, res) => {
  try {
    const response = await organizerService.deleteOrganizer(
      req.params.organizerId,
    );

    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.createFreeTicket = async (req, res) => {
  try {
    const response = await organizerService.createFreeTicket(
      req.body,
      req.auth,
    );

    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.manageAllTicket = async (req, res) => {
  try {
    const response = await organizerService.manageAllTicket(
      req.query,
      req.auth,
    );
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.manageAnalytics = async (req, res) => {
  try {
    const response = await organizerService.manageAnalytics(
      req.params,
      req.query,
      req.auth,
    );
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.manageAnalyticsEvent = async (req, res) => {
  try {
    const response = await organizerService.manageAnalyticsEvent(
      req.params,
      req.query,
      req.auth,
    );
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.dashboard = async (req, res) => {
  try {
    const response = await organizerService.dashboard(req.auth);
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.addTicket = async (req, res) => {
  try {
    const response = await organizerService.addTicket(req.body, req.auth);
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.getTicket = async (req, res) => {
  try {
    const response = await organizerService.getTicket(req.auth);
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.transferAdmin = async (req, res) => {
  try {
    const response = await organizerService.transferAdmin(req.body, req.auth);
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};

exports.returnTicket = async (req, res) => {
  try {
    const response = await organizerService.returnTicket(req.body, req.auth);
    if (!response) {
      return res.status(errorMessage.DATABASE[0]).json({
        message: errorMessage.DATABASE[1],
      });
    }

    return res.status(response.status).json(response);
  } catch (error) {
    console.log("::::error::::", error);

    return res.status(errorMessage.DATABASE[0]).json({
      message: errorMessage.DATABASE[1],
    });
  }
};
