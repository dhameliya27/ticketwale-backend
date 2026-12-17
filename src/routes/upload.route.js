const router = require("express").Router();
const {verifyUser} = require("../../middleware/admin.auth");
const {createUploader} = require("../../middleware/multer");
const uploadController = require("../controller/upload");

router.post(
    "/file/:folder",
    verifyUser,
    (req, res, next) => {
        const upload = createUploader(req.params.folder);

        upload.array("files", 5)(req, res, function (err) {
            if (err) {
                return uploadController.uploadError(err, req, res);
            }

            next();
        });
    },
    uploadController.upload
);

module.exports = router;
