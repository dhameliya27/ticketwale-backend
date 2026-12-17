const multer = require("multer");

const uploadController = {
    upload: async (req, res) => {
        try {
            if (!req.files || req.files.length === 0) {
                return res.status(400).json({
                    status: false,
                    message: "No files uploaded",
                });
            }

            const files = req.files.map((file) => ({
                originalName: file.originalname,
                filename: file.filename,
                path: file.path.replace(/\\/g, "/"),
                mimetype: file.mimetype,
                size: file.size,
            }));

            return res.status(200).json({
                status: true,
                message: "Files uploaded successfully",
                count: files.length,
                data: files,
            });
        } catch (error) {
            return res.status(500).json({
                status: false,
                message: error.message || "Internal Server Error",
            });
        }
    },

    uploadError: (err, req, res) => {
        if (err instanceof multer.MulterError) {
            switch (err.code) {
                case "LIMIT_FILE_SIZE":
                    return res.status(400).json({
                        status: false,
                        message: "Each file must be less than 5 MB.",
                    });

                case "LIMIT_FILE_COUNT":
                    return res.status(400).json({
                        status: false,
                        message: "Maximum 5 files are allowed.",
                    });

                case "LIMIT_UNEXPECTED_FILE":
                    return res.status(400).json({
                        status: false,
                        message: "Unexpected file field.",
                    });

                default:
                    return res.status(400).json({
                        status: false,
                        message: err.message,
                    });
            }
        }

        return res.status(400).json({
            status: false,
            message: err.message || "File upload failed.",
        });
    },
};

module.exports = uploadController;