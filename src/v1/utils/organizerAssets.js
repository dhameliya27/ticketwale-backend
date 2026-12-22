const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const Organization = require("../../../model/organizer.model");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const { decodeImage, safeDirectory, EventImageError } = require("./eventImages");
const filename = "[a-f0-9-]{36}\\.(?:jpg|jpeg|png|webp)";
const idPattern = "[a-f0-9]{24}";
const managed = new RegExp("^uploads/(?:organizers/" + idPattern + "/logo|events/" + idPattern + "/" + idPattern +
    "/(?:main|gallery))/" + filename + "$");
const normalize = (value) => typeof value === "string" ? value.replace(/^\/(?:api\/)?(?=uploads\/)/, "") : "";
const folder = (id) => "uploads/organizers/" + id + "/logo";
exports.prepareLogo = async (file) => {
    if (!file)
        return null;
    try {
        return await decodeImage(file);
    } catch {
        throw new EventImageError("Upload a valid JPG, JPEG, PNG, or WebP logo.");
    }
};
exports.writeLogo = async (id, image) => {
    if (!/^[a-f0-9]{24}$/.test(String(id)))
        throw new Error("Invalid organizer asset scope.");
    const prefix = folder(id);
    const directory = await safeDirectory(prefix.split("/").slice(1), true);
    const name = randomUUID() + "." + image.extension;
    const target = path.join(directory, name);
    const handle = await fs.open(target, "wx");
    try {
        await handle.writeFile(image.data);
    } catch (error) {
        await handle.close();
        await fs.unlink(target);
        throw error;
    }
    await handle.close();
    return prefix + "/" + name;
};
exports.logoPath = (id, reference) => {
    const value = normalize(reference);
    return new RegExp("^" + folder(id) + "/" + filename + "$").test(value) ? value : null;
};
exports.eventImagePath = (id, eventId, reference) => {
    const value = normalize(reference);
    const pattern = "^uploads/events/" + id + "/" + eventId + "/(?:main|gallery)/" + filename + "$";
    return new RegExp(pattern).test(value) ? value : null;
};
exports.isShared = async (reference, excluded = {}) => {
    const cleaned = reference.replace(/[.*+?^${}()|[]\]/g, "\$&");
    const alias = new RegExp("^(?:https?://[^/?#]+/|/)?(?:api/)?" + cleaned + "(?:[?#].*)?$", "i");
    const checks = await Promise.all([
        Organization.exists({ _id: { $nin: excluded.organizations ?? [] }, logo: alias }).maxTimeMS(5000),
        Event.exists({ _id: { $nin: excluded.events ?? [] }, $or: [{ main_image: alias }, { g_images: alias }] }).maxTimeMS(5000),
        Zone.exists({ _id: { $nin: excluded.zones ?? [] }, $or: [{ main_image: alias }, { g_images: alias }] }).maxTimeMS(5000),
    ]);
    return checks.some(Boolean);
};
async function localFile(reference) {
    if (!managed.test(reference))
        throw new Error("Invalid managed organizer asset.");
    const pieces = reference.split("/");
    const name = pieces.pop();
    const directory = await safeDirectory(pieces.slice(1), false);
    const target = path.join(directory, name);
    if (!(await fs.lstat(target)).isFile() || path.relative(target, await fs.realpath(target)))
        throw new Error("Unsafe organizer asset.");
    return target;
}
exports.assetExists = async (reference) => {
    try {
        return Boolean(await localFile(reference));
    } catch (error) {
        if (error.code === "ENOENT")
            return false;
        throw error;
    }
};
exports.removeAsset = async (reference) => {
    try {
        if (!await exports.isShared(reference))
            await fs.unlink(await localFile(reference));
    } catch (error) {
        if (error.code !== "ENOENT")
            throw error;
    }
};
