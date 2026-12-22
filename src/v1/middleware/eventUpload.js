const multer = require("multer");
const { imageLimit } = require("../constants/events");
const parse = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: imageLimit + 1, files: 2, fields: 1, fieldSize: 24 * 1024, parts: 4 },
}).fields([{ name: "main", maxCount: 1 }, { name: "gallery", maxCount: 1 }]);
exports.eventUpload = (req, res, next) => {
    if (!req.is("multipart/form-data"))
        return next();
    parse(req, res, (error) => {
        const tooLarge = error?.code === "LIMIT_FILE_SIZE" ||
            Object.values(req.files ?? {}).some(([file]) => file?.size > imageLimit);
        if (error || tooLarge) {
            return res.status(tooLarge ? 413 : 400).json({
                message: tooLarge ? "Each image must be 5 MB or smaller." : "Invalid event upload.",
            });
        }
        try {
            if (Object.keys(req.body).length !== 1 || typeof req.body.event !== "string")
                throw new Error();
            req.body = JSON.parse(req.body.event);
        } catch {
            return res.status(400).json({ message: "Provide the event as a JSON form field." });
        }
        next();
    });
};
