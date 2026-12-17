const router = require("express").Router();
const {verifyUser} = require("../../middleware/admin.auth");
const {apiAuth} = require("../../middleware/apivalidate");
const zoneValidation = require("../validation/zone");
const validate = require("../../middleware/validate");
const zoneController = require("../controller/zone");

router.post("/create", verifyUser, validate(zoneValidation.createZoneSchema), zoneController.createZone);
router.put("/update/:id", verifyUser, validate(zoneValidation.updateZoneSchema), zoneController.updateZone);
router.get("/getAll/:id",verifyUser, zoneController.getAllZone);
router.get("/getOne/:id",verifyUser, zoneController.getZoneById);
router.delete("/delete/:id"  ,verifyUser, validate(zoneValidation.deleteZoneValidationSchema), zoneController.deleteZone);

module.exports = router;
