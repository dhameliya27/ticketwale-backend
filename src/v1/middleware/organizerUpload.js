const multer = require("multer");
const { imageLimit } = require("../constants/events");
const parse = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: imageLimit + 1, files: 1, fields: 1, fieldSize: 32 * 1024, parts: 3 },
}).single("logo");
exports.organizerUpload = (req, res, next) => {
    if (!req.is("multipart/form-data"))
        return next();
    parse(req, res, (error) => {
        if (error?.code === "LIMIT_FILE_SIZE" || req.file?.size > imageLimit)
            return res.status(413).json({ message: "Organization logo must be 5 MB or smaller." });
        if (error)
            return res.status(400).json({ message: "Invalid organization logo upload." });
        try {
            if (Object.keys(req.body).length !== 1 || typeof req.body.organizer !== "string")
                throw new Error();
            req.body = JSON.parse(req.body.organizer);
            req.organizerMultipart = true;
        } catch {
            return res.status(400).json({ message: "Provide the organizer as a JSON form field." });
        }
        return next();
    });
};
