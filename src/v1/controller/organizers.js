const service = require("../services/organizers.services");
const { DATABASE } = require("../../../common/errorMessage");

function respond(res, result) {
  return res
    .status(result.status)
    .json(result.success ? result : { message: result.message });
}

exports.createOrganizer = async (req, res) => {
  try {
    return respond(res, await service.createOrganizer(req.management.body));
  } catch {
    return res.status(DATABASE[0]).json({ message: DATABASE[1] });
  }
};

exports.getAllOrganizers = async (req, res) => {
  try {
    return respond(res, await service.getAllOrganizers(req.management.query));
  } catch {
    return res.status(DATABASE[0]).json({ message: DATABASE[1] });
  }
};

exports.getOrganizerById = async (req, res) => {
  try {
    return respond(
      res,
      await service.getOrganizerById(req.management.params.id, req.websiteUser),
    );
  } catch {
    return res.status(DATABASE[0]).json({ message: DATABASE[1] });
  }
};

exports.updateOrganizer = async (req, res) => {
  try {
    return respond(
      res,
      await service.updateOrganizer(
        req.management.params.id,
        req.management.body,
      ),
    );
  } catch {
    return res.status(DATABASE[0]).json({ message: DATABASE[1] });
  }
};

exports.updateOrganizerStatus = async (req, res) => {
  try {
    return respond(
      res,
      await service.updateOrganizerStatus(
        req.management.params.id,
        req.management.body,
      ),
    );
  } catch {
    return res.status(DATABASE[0]).json({ message: DATABASE[1] });
  }
};
