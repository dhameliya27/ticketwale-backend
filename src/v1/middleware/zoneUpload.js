const multer = require("multer");
const { imageLimit } = require("../constants/events");

const parse = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: imageLimit + 1, files: 7, fields: 1, fieldSize: 48 * 1024, parts: 9 },
}).fields([{ name: "main", maxCount: 1 }, { name: "gallery", maxCount: 6 }]);

exports.zoneUpload = (req, res, next) => {
    if (!req.is("multipart/form-data")) {
        return next();
    }
    parse(req, res, (error) => {
        const oversized = error?.code === "LIMIT_FILE_SIZE" ||
            Object.values(req.files ?? {}).flat().some(file => file.size > imageLimit);
        if (error || oversized) {
            return res.status(oversized ? 413 : 400).json({
                message: oversized ? "Each image must be 5 MB or smaller." : "Invalid Zone upload.",
            });
        }
        try {
            if (Object.keys(req.body).length !== 1 || typeof req.body.zone !== "string") {
                throw new Error();
            }
            req.body = JSON.parse(req.body.zone);
        } catch {
            return res.status(400).json({ message: "Provide the Zone as a JSON form field." });
        }
        next();
    });
};

