const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const { imageLimit } = require("../constants/events");
const root = path.resolve("uploads");
const formats = {
    jpeg: { mime: "image/jpeg", extensions: ["jpg", "jpeg"], matches: (bytes) => bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) },
    png: { mime: "image/png", extensions: ["png"], matches: (bytes) => bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) },
    webp: { mime: "image/webp", extensions: ["webp"], matches: (bytes) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
};
const ratios = { main: [4, 5], gallery: [16, 9] };
const imageName = /^[a-f0-9-]{36}\.(?:jpg|jpeg|png|webp)$/;
const objectId = /^[a-f0-9]{24}$/;
exports.EventImageError = class EventImageError extends Error {
};
exports.decodeImage = async (image, ratio, slot) => {
    if (image.size > imageLimit)
        throw new Error();
    const declared = Object.values(formats).find(({ mime }) => mime === image.mimetype);
    if (!declared?.matches(image.buffer))
        throw new Error();
    const decoder = sharp(image.buffer, { limitInputPixels: 40000000, failOn: "warning" });
    const metadata = await decoder.metadata();
    const format = formats[metadata.format];
    if (!format || format.mime !== image.mimetype || (metadata.pages ?? 1) !== 1)
        throw new Error();
    const dimensions = metadata.autoOrient;
    if (ratio && dimensions.width * ratio[1] !== dimensions.height * ratio[0])
        throw new exports.EventImageError((slot === "main" ? "Main" : "Gallery") +
            " image must have a " + ratio.join(":") + " aspect ratio.");
    const data = await decoder.autoOrient().toFormat(metadata.format).toBuffer();
    const original = path.extname(image.originalname).slice(1).toLowerCase();
    return { data, extension: format.extensions.includes(original) ? original : format.extensions[0] };
};
exports.prepareImages = async (files = {}) => {
    const images = {};
    for (const [slot, ratio] of Object.entries(ratios)) {
        const image = files[slot]?.[0];
        if (!image)
            continue;
        try {
            images[slot] = await exports.decodeImage(image, ratio, slot);
        } catch (error) {
            if (error instanceof exports.EventImageError)
                throw error;
            throw new exports.EventImageError("Upload a valid JPG, JPEG, PNG, or WebP image.");
        }
    }
    return images;
};
function eventPath(organizationId, eventId, slot) {
    const ids = [String(organizationId), String(eventId)];
    if (!ids.every((id) => objectId.test(id)) || !Object.hasOwn(ratios, slot))
        throw new Error("Invalid event image path.");
    return ["uploads", "events", ...ids, slot].join("/");
}
exports.safeDirectory = async (segments, create) => {
    let directory = root;
    for (const segment of ["", ...segments]) {
        directory = path.join(directory, segment);
        if (create)
            await fs.mkdir(directory).catch((error) => { if (error.code !== "EEXIST")
                throw error; });
        if (!(await fs.lstat(directory)).isDirectory() || path.relative(directory, await fs.realpath(directory)))
            throw new Error("Unsafe event upload directory.");
    }
    return directory;
};
exports.writeImages = async (organizationId, eventId, images, written) => {
    for (const [slot, image] of Object.entries(images)) {
        const prefix = eventPath(organizationId, eventId, slot);
        const directory = await exports.safeDirectory(prefix.split("/").slice(1), true);
        const name = randomUUID() + "." + image.extension;
        const handle = await fs.open(path.join(directory, name), "wx");
        written[slot] = prefix + "/" + name;
        try {
            await handle.writeFile(image.data);
        }
        finally {
            await handle.close();
        }
    }
};
exports.removeImages = async (organizationId, eventId, images) => {
    for (const [slot, reference] of Object.entries(images)) {
        if (typeof reference !== "string")
            continue;
        const prefix = eventPath(organizationId, eventId, slot) + "/";
        const name = reference.slice(prefix.length);
        if (!reference.startsWith(prefix) || !imageName.test(name))
            continue;
        try {
            const directory = await exports.safeDirectory(prefix.split("/").slice(1, -1), false);
            await fs.unlink(path.join(directory, name));
        } catch (error) {
            if (error.code !== "ENOENT")
                console.error("Could not remove an event image.");
        }
    }
};
