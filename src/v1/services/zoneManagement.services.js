const { randomUUID } = require("node:crypto");
const { open, unlink } = require("node:fs/promises");
const path = require("node:path");
const bcrypt = require("bcrypt");
const { Types } = require("mongoose");
const Auth = require("../../../model/auth.model");
const Event = require("../../../model/event.model");
const Zone = require("../../../model/zone.model");
const Booking = require("../../../model/booking.model");
const Ticket = require("../../../model/ticket.model");
const Allocation = require("../../../model/addticket");
const AllocationHistory = require("../../../model/addtickethistory");
const Category = require("../models/ticketCategory");
const { uniqueNumber, toSlug } = require("../../../common/commonFunction");
const { DATABASE } = require("../../../common/errorMessage");
const { EVENT_STATUS, legacyTicketType } = require("../constants/events");
const { queryTimeout } = require("../utils/management");
const { scope } = require("../utils/workspace");
const { decodeImage, safeDirectory } = require("../utils/eventImages");
const { withOrganizerWrite, writeConcern } = require("../utils/organizerOperations");

const invalid = DATABASE[1];
const imageName = /^[a-f0-9-]{36}\.(?:jpg|jpeg|png|webp)$/;
const counters = ["soldSeats", "holdQuantity", "availableSeats", "totalCapacity"];
const zero = value => value == null || value === 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const noStockChanges = category => zero(category.soldQuantity) && zero(category.holdQuantity) &&
    category.availableQuantity === category.totalQuantity;
const managedDraft = category => category.v1DraftOnly === true && category.isActive !== true &&
    category.isEnabled !== true && noStockChanges(category);

async function findEvent(eventId, selection) {
    return Event.findOne({ _id: eventId, ...(selection && { organizer: selection }) })
        .select("organizer name status booking_start booking_end start_date end_date")
        .maxTimeMS(queryTimeout).lean();
}

function readZone(event, zoneId) {
    return Zone.collection.findOne({ _id: new Types.ObjectId(zoneId), eventId: event._id, orgId: event.organizer },
        { maxTimeMS: queryTimeout });
}

function snapshot(zone) {
    const filter = { _id: zone._id, eventId: zone.eventId, orgId: zone.orgId };
    for (const field of [...counters, "ticketCategories", "updatedAt", "v1Inventory"]) {
        filter[field] = Object.hasOwn(zone, field) ? zone[field] : { $exists: false };
    }
    return filter;
}

exports.configurationInfo = (zone) => {
    return {
        id: String(zone._id), reference: zone.zoneId ?? null, zoneName: zone.zoneName, description: zone.description ?? "",
        totalCapacity: zone.totalCapacity ?? null, status: zone.status ?? null, soldSeats: zone.soldSeats ?? null,
        revision: zone.updatedAt ?? null,
        holdQuantity: zone.holdQuantity ?? null, availableSeats: zone.availableSeats ?? null, price: zone.price ?? null,
        main_image: zone.main_image ?? null, g_images: zone.g_images ?? [],
        canEditCapacity: zone.v1Inventory?.managed === true,
        neverOpened: zone.v1Inventory?.neverOpened === true, syncPending: Boolean(zone.v1Inventory?.pending),
        ticketCategories: (zone.ticketCategories ?? []).map(category => ({
            id: String(category._id), masterCategoryId: category.masterCategoryId ? String(category.masterCategoryId) : null,
            type: category.type ?? null, name: category.name, description: category.description ?? "",
            price: category.price, personsPerTicket: category.personsPerTicket ?? null,
            totalQuantity: category.totalQuantity ?? null, soldQuantity: category.soldQuantity ?? null,
            holdQuantity: category.holdQuantity ?? null, availableQuantity: category.availableQuantity ?? null,
            bookingStart: category.bookingStart ?? null, bookingEnd: category.bookingEnd ?? null,
            isActive: category.isActive === true, isEnabled: category.isEnabled === true,
            isSeasonPass: category.isSeasonPass === true, seasonPass: category.isSeasonPass && category.seasonPass ? {
                enabled: category.seasonPass.enabled ?? Boolean(category.seasonPass.validFrom && category.seasonPass.validUntil),
                validFrom: category.seasonPass.validFrom ?? null, validUntil: category.seasonPass.validUntil ?? null,
            } : null,
            canRemove: managedDraft(category), identityLocked: category.v1DraftOnly !== true,
        })),
    };
};

async function dependencies(zone, categoryId) {
    const view = categoryId ? { zone: zone._id, $or: [
        { "zoneCategory.id": categoryId }, { "zoneCategory.id": String(categoryId) },
        { "zoneCategory.zoneCateId": categoryId }, { "zoneCategory.zoneCateId": String(categoryId) },
        { "zoneCategory.0": { $exists: false } },
    ] } : { zone: zone._id };
    const [bookings, tickets, quotas, quotaHistory] = await Promise.all([
        Booking.countDocuments(view).maxTimeMS(queryTimeout),
        Ticket.countDocuments({ zoneId: zone._id, ...(categoryId && { zoneCateId: categoryId }) }).maxTimeMS(queryTimeout),
        Allocation.countDocuments({ zoneId: zone._id }).maxTimeMS(queryTimeout),
        AllocationHistory.countDocuments({ zoneId: zone._id }).maxTimeMS(queryTimeout),
    ]);
    return { bookings, tickets, quotas, quotaHistory };
}

function zoneDirectory(event, zoneId, slot) {
    return ["events", String(event.organizer), String(event._id), "zones", String(zoneId), slot];
}

async function writeZoneImages(event, zoneId, files, written) {
    for (const [slot, images] of Object.entries(files ?? {})) {
        for (const image of images) {
            let decoded;
            try {
                decoded = await decodeImage(image, null, slot);
            } catch {
                throw new ZoneInputError("Upload a valid JPG, JPEG, PNG, or WebP image up to 5 MB.");
            }
            const parts = zoneDirectory(event, zoneId, slot);
            const directory = await safeDirectory(parts, true);
            const name = randomUUID() + "." + decoded.extension;
            const handle = await open(path.join(directory, name), "wx");
            written[slot].push(["uploads", ...parts, name].join("/"));
            try {
                await handle.writeFile(decoded.data);
            } finally {
                await handle.close();
            }
        }
    }
}

async function cleanZoneImages(event, zoneId, main, galleries) {
    for (const [slot, references] of [["main", [main]], ["gallery", galleries]]) {
        const parts = zoneDirectory(event, zoneId, slot);
        const prefix = ["uploads", ...parts, ""].join("/");
        for (const reference of references) {
            if (typeof reference !== "string" || !reference.startsWith(prefix)) continue;
            const name = reference.slice(prefix.length);
            if (!imageName.test(name)) continue;
            try {
                const directory = await safeDirectory(parts, false);
                await unlink(path.join(directory, name));
            } catch (error) {
                if (error.code !== "ENOENT") console.error("Could not remove a Zone image.");
            }
        }
    }
}

class ZoneInputError extends Error {}
class ZoneConflict extends Error {}

async function configureCategories(input, existing, event, status, operationId, reserved) {
    const names = new Set();
    const seen = new Set();
    const previous = new Map(existing.map(category => [String(category._id), category]));
    const categories = [];
    for (const config of input) {
        const name = config.name.toLowerCase();
        if (names.has(name)) throw new ZoneInputError("Ticket names must be unique within a Zone.");
        names.add(name);
        const old = config.id ? previous.get(config.id) : undefined;
        if (config.id && (!old || seen.has(config.id))) throw new ZoneInputError("Invalid or repeated ticket category ID.");
        if (config.id) seen.add(config.id);

        const previousMaster = old?.masterCategoryId ? String(old.masterCategoryId) : undefined;
        const masterId = config.masterCategoryId ?? previousMaster;
        let master;
        if (!old || masterId !== previousMaster) {
            if (!masterId) throw new ZoneInputError("Choose an active Ticket Category Master.");
            master = await Category.findOneAndUpdate({ _id: masterId, isActive: true }, {
                $addToSet: { pendingWrites: operationId }, $inc: { __v: 1 },
            }, { new: true, writeConcern }).maxTimeMS(queryTimeout).lean();
            if (!master) throw new ZoneInputError("Choose an active Ticket Category Master.");
            reserved.add(masterId);
        }
        const type = master ? legacyTicketType(master.code) : old?.type;
        if (config.type && config.type !== type) throw new ZoneInputError("Ticket type must match its master category.");
        const isSeasonPass = type ? type === "SEASON_PASS" : old?.isSeasonPass === true;
        if (config.isSeasonPass !== undefined && config.isSeasonPass !== isSeasonPass) {
            throw new ZoneInputError("Season Pass must match the ticket type.");
        }

        // Legacy null dates do not open sales. Only new configurations default to the Event window.
        const bookingStart = config.bookingStart ?? old?.bookingStart ?? (!old ? event.booking_start : null);
        const bookingEnd = config.bookingEnd ?? old?.bookingEnd ?? (!old ? event.booking_end : null);
        const isActive = status === "ACTIVE" && config.isActive;
        const isEnabled = status === "ACTIVE" && config.isEnabled;
        if ((bookingStart && bookingEnd && bookingStart >= bookingEnd) ||
            (isActive && isEnabled && (!bookingStart || !bookingEnd)) ||
            (config.bookingStart && bookingStart < event.booking_start) ||
            (config.bookingEnd && bookingEnd > event.booking_end)) {
            throw new ZoneInputError("Ticket booking dates must be ordered and within the Event booking window.");
        }

        let seasonPass;
        if (isSeasonPass) {
            const selected = config.seasonPass ?? old?.seasonPass;
            const validFrom = selected?.validFrom;
            const validUntil = selected?.validUntil;
            const enabled = selected?.enabled ?? Boolean(validFrom && validUntil);
            if ((enabled && (!validFrom || !validUntil || validFrom >= validUntil || validUntil > event.end_date)) ||
                (isActive && isEnabled && !enabled)) {
                throw new ZoneInputError("Enable the Season Pass and enter ordered validity dates ending by the Event end.");
            }
            seasonPass = { enabled, validFrom: validFrom ?? null, validUntil: validUntil ?? null };
            if (old?.seasonPass && Object.hasOwn(old.seasonPass, "maxEntries")) {
                seasonPass.maxEntries = old.seasonPass.maxEntries;
            }
        } else if (config.seasonPass?.enabled) {
            throw new ZoneInputError("Season Pass details require a Season Pass category.");
        }

        const delta = old ? config.totalQuantity - old.totalQuantity : config.totalQuantity;
        if (old && (!count(old.totalQuantity) || (delta && (!count(old.availableQuantity) ||
            !count(old.soldQuantity ?? 0) || !count(old.holdQuantity ?? 0) ||
            old.availableQuantity + (old.soldQuantity ?? 0) + (old.holdQuantity ?? 0) !== old.totalQuantity ||
            old.availableQuantity + delta < 0 || config.totalQuantity < (old.soldQuantity ?? 0) + (old.holdQuantity ?? 0))))) {
            throw new ZoneConflict("The change would reduce committed stock or the stored inventory cannot be reconciled safely.");
        }
        if (old && delta < 0 && !managedDraft(old)) {
            throw new ZoneConflict("Ticket stock cannot be reduced once offered while legacy bookings are active.");
        }
        if (old && !managedDraft(old)) {
            const changedSeason = isSeasonPass && (
                Number(seasonPass.validFrom) !== Number(old.seasonPass?.validFrom ?? null) ||
                Number(seasonPass.validUntil) !== Number(old.seasonPass?.validUntil ?? null) ||
                seasonPass.enabled !== (old.seasonPass?.enabled ?? Boolean(old.seasonPass?.validFrom && old.seasonPass?.validUntil))
            );
            if (config.name !== old.name || config.personsPerTicket !== old.personsPerTicket ||
                masterId !== previousMaster || changedSeason) {
                throw new ZoneConflict("Ticket identity and Season Pass terms are protected once offered. Disable this option and add a replacement.");
            }
        }

        const data = { ...old, _id: old?._id ?? new Types.ObjectId(), name: config.name, description: config.description,
            price: config.price, personsPerTicket: config.personsPerTicket, totalQuantity: config.totalQuantity,
            bookingStart, bookingEnd, isActive, isEnabled, isSeasonPass };
        if (type) data.type = type;
        if (masterId) data.masterCategoryId = new Types.ObjectId(masterId);
        if (isSeasonPass) data.seasonPass = seasonPass;
        if (!old) {
            data.soldQuantity = 0;
            data.holdQuantity = 0;
            data.availableQuantity = config.totalQuantity;
        } else if (delta) {
            data.availableQuantity = old.availableQuantity + delta;
        }
        data.v1DraftOnly = (!old || old.v1DraftOnly === true) && !(isActive && isEnabled);
        categories.push(data);
    }
    return categories;
}

async function releaseMasters(reserved, operationId) {
    if (!reserved.size) return;
    try {
        await Category.updateMany({ _id: { $in: [...reserved] } }, { $pull: { pendingWrites: operationId } }, { writeConcern })
            .maxTimeMS(queryTimeout);
    } catch {
        console.error("Could not release a Ticket Category Master write reservation.");
    }
}

// The Zone stores pending work before the Event update. An Event-side operation ID makes retries idempotent.
async function syncEventInventory(zone) {
    const operation = zone.v1Inventory?.pending;
    if (!operation) return;
    const marker = "v1ZoneDeltas." + zone._id;
    const event = { _id: zone.eventId, organizer: zone.orgId };
    const updated = await Event.collection.updateOne({ ...event, [marker]: { $ne: operation.id } }, {
        $inc: { total_zone: operation.zones, total_capacity: operation.capacity },
        $set: { [marker]: operation.id },
    }, { writeConcern, maxTimeMS: queryTimeout });
    if (!updated.matchedCount && !await Event.exists({ ...event, [marker]: operation.id }).maxTimeMS(queryTimeout)) {
        throw new Error("Zone Event inventory could not be synchronized.");
    }
    const pending = { _id: zone._id, eventId: zone.eventId, orgId: zone.orgId, "v1Inventory.pending.id": operation.id };
    if (!operation.remove) {
        await Zone.collection.updateOne(pending, { $unset: { "v1Inventory.pending": "" } }, { writeConcern });
    }
}

exports.createZone = async (eventId, organizationId, body, files, actor, principalId) => {
    try {
        const access = scope(actor, organizationId);
        if (access.success === false) return access;
        const event = await findEvent(eventId, access.organizationId);
        if (!event) return { success: false, status: 404, message: "Event not found." };
        return await withOrganizerWrite(event.organizer, async () => {
            const id = new Types.ObjectId();
            const reserved = new Set();
            const written = { main: [], gallery: [] };
            let writeAttempted = false;
            let writeConfirmed = false;
            try {
                const duplicate = await Zone.collection.findOne({ eventId: event._id, orgId: event.organizer,
                    zoneName: body.zoneName }, { collation: { locale: "en", strength: 2 }, maxTimeMS: queryTimeout });
                if (duplicate) {
                    if (!duplicate.v1Inventory?.pending?.remove) await syncEventInventory(duplicate);
                    return { success: false, status: 409, message: "A Zone already uses that name. Refresh the Zone list." };
                }

                const status = body.status ?? "DRAFT";
                const categories = await configureCategories(body.ticketCategories, [], event, status, id, reserved);
                const capacity = categories.reduce((total, category) => total + category.totalQuantity, 0);
                if (!count(capacity) || !capacity || (body.totalCapacity !== undefined && body.totalCapacity !== capacity)) {
                    return { success: false, status: 400, message: "Categorized Zone capacity must equal the total number of tickets." };
                }

                await writeZoneImages(event, id, files, written);
                const zone = new Zone({
                    _id: id, zoneId: await uniqueNumber("zone"), eventId: event._id, orgId: event.organizer,
                    zoneName: body.zoneName, slug: toSlug(body.zoneName), description: body.description, status,
                    main_image: written.main[0], g_images: written.gallery, ticketCategories: categories,
                    totalCapacity: capacity, availableSeats: capacity, soldSeats: 0, holdQuantity: 0,
                    v1Inventory: { managed: true, neverOpened: categories.every(managedDraft),
                        pending: { id: new Types.ObjectId(), zones: 1, capacity } },
                    created_by: principalId,
                });
                await zone.validate();
                writeAttempted = true;
                await zone.save({ w: "majority", j: true });
                writeConfirmed = true;
                await syncEventInventory(zone);
                const saved = await readZone(event, id);
                return { success: true, status: 201, message: "Zone created.", data: exports.configurationInfo(saved) };
            } finally {
                if (!writeAttempted) await cleanZoneImages(event, id, written.main[0], written.gallery);
                if (!writeAttempted || writeConfirmed) await releaseMasters(reserved, id);
            }
        });
    } catch (error) {
        if (error instanceof ZoneInputError) return { success: false, status: 400, message: error.message };
        if (error instanceof ZoneConflict) return { success: false, status: 409, message: error.message };
        return { success: false, status: 503, message: "Could not finish saving the Zone. Refresh the Zone list before retrying." };
    }
};

exports.updateZone = async (eventId, zoneId, organizationId, body, files, actor, principalId) => {
    try {
        const access = scope(actor, organizationId);
        if (access.success === false) return access;
        const event = await findEvent(eventId, access.organizationId);
        if (!event) return { success: false, status: 404, message: "Event not found." };
        return await withOrganizerWrite(event.organizer, async () => {
            let zone = await readZone(event, zoneId);
            if (!zone) return { success: false, status: 404, message: "Zone not found." };
            if (zone.v1Inventory?.pending?.remove) {
                return { success: false, status: 409, message: "Deletion is pending. Retry the confirmed deletion." };
            }
            await syncEventInventory(zone);
            zone = await readZone(event, zoneId);
            if (Object.hasOwn(body, "revision") && Number(body.revision) !== Number(zone.updatedAt ?? null)) {
                return { success: false, status: 409, message: "This Zone changed. Reopen it to load the latest data." };
            }
            const operationId = new Types.ObjectId();
            const reserved = new Set();
            const written = { main: [], gallery: [] };
            let writeAttempted = false;
            let writeConfirmed = false;
            try {
                if (body.zoneName && body.zoneName !== zone.zoneName && await Zone.exists({
                    _id: { $ne: zone._id }, orgId: zone.orgId, eventId: zone.eventId, zoneName: body.zoneName,
                }).collation({ locale: "en", strength: 2 }).maxTimeMS(queryTimeout)) {
                    return { success: false, status: 409, message: "A Zone already uses that name." };
                }
                const status = body.status ?? zone.status?.toUpperCase();
                const previous = zone.ticketCategories ?? [];
                let categories = previous;
                if (body.ticketCategories) {
                    if (!previous.length && !zone.v1Inventory?.managed && body.ticketCategories.length) {
                        return { success: false, status: 409, message: "A legacy flat-price Zone cannot be converted to categorized inventory here." };
                    }
                    for (const row of previous) {
                        if (body.ticketCategories.some(item => item.id === String(row._id))) continue;
                        const related = await dependencies(zone, row._id);
                        if (!managedDraft(row) || event.status === EVENT_STATUS.PUBLISHED || Object.values(related).some(Boolean)) {
                            return { success: false, status: 409, message: "This ticket category may have booking or inventory history. Disable it instead." };
                        }
                    }
                    categories = await configureCategories(body.ticketCategories, previous, event, status, operationId, reserved);
                } else if (body.status && status !== "ACTIVE") {
                    categories = previous.map(category => ({ ...category, isActive: false, isEnabled: false }));
                }

                const previousSum = previous.reduce((sum, category) => sum + category.totalQuantity, 0);
                const sum = categories.reduce((total, category) => total + category.totalQuantity, 0);
                const changedQuantity = categories !== previous &&
                    (categories.length !== previous.length || categories.some(category => {
                        const old = previous.find(item => String(item._id) === String(category._id));
                        return !old || old.totalQuantity !== category.totalQuantity;
                    }));
                if (changedQuantity && (!zone.v1Inventory?.managed || !count(sum) || sum < 1 ||
                    previousSum !== zone.totalCapacity || !count(zone.availableSeats) ||
                    zone.availableSeats > zone.totalCapacity || !count(zone.availableSeats + sum - previousSum) ||
                    sum < (zone.soldSeats ?? 0) + (zone.holdQuantity ?? 0))) {
                    return { success: false, status: 409, message: "Existing Zone capacity does not support a safe stock change." };
                }
                const capacity = changedQuantity ? sum : zone.totalCapacity;
                if (body.totalCapacity !== undefined && body.totalCapacity !== capacity) {
                    return { success: false, status: 400, message: "Capacity must match the Zone's ticket quantities." };
                }

                const existingGallery = zone.g_images ?? [];
                const gallery = body.keepGallery ?? existingGallery;
                if (gallery.some(image => !existingGallery.includes(image)) ||
                    ((body.keepGallery || files?.gallery?.length) && gallery.length + (files?.gallery?.length ?? 0) > 12) ||
                    (body.removeMain && files?.main?.length)) {
                    throw new ZoneInputError("Choose existing gallery images and upload up to 12 total. Either replace or remove the main image.");
                }
                await writeZoneImages(event, zone._id, files, written);

                const delta = changedQuantity ? sum - previousSum : 0;
                const metadata = { ...zone.v1Inventory,
                    ...(zone.v1Inventory?.managed && { neverOpened: zone.v1Inventory.neverOpened && categories.every(managedDraft) }),
                    ...(delta && { pending: { id: operationId, zones: 0, capacity: delta } }),
                };
                const data = {
                    ...(body.zoneName !== undefined && { zoneName: body.zoneName, slug: toSlug(body.zoneName) }),
                    ...(body.description !== undefined && { description: body.description }),
                    ...(body.status !== undefined && { status }),
                    ...(categories !== previous && { ticketCategories: categories }),
                    ...(changedQuantity && { totalCapacity: capacity, availableSeats: zone.availableSeats + delta }),
                    ...(zone.v1Inventory && { v1Inventory: metadata }),
                    ...(written.main.length || body.removeMain ? { main_image: written.main[0] ?? null } : {}),
                    ...(body.keepGallery || written.gallery.length ? { g_images: [...gallery, ...written.gallery] } : {}),
                    updated_by: new Types.ObjectId(principalId), updatedAt: new Date(),
                };
                writeAttempted = true;
                const result = await Zone.collection.updateOne(snapshot(zone), { $set: data }, { writeConcern, maxTimeMS: queryTimeout });
                if (!result.matchedCount) {
                    writeAttempted = false;
                    return { success: false, status: 409, message: "Zone inventory changed while saving. Refresh and try again." };
                }
                writeConfirmed = true;
                if (delta) await syncEventInventory({ ...zone, v1Inventory: metadata });
                await cleanZoneImages(event, zone._id, "main_image" in data ? zone.main_image : null,
                    existingGallery.filter(image => !gallery.includes(image)));
                return { success: true, status: 200, message: "Zone updated.", data: exports.configurationInfo(await readZone(event, zoneId)) };
            } finally {
                if (!writeAttempted) await cleanZoneImages(event, zone._id, written.main[0], written.gallery);
                if (!writeAttempted || writeConfirmed) await releaseMasters(reserved, operationId);
            }
        });
    } catch (error) {
        if (error instanceof ZoneInputError) return { success: false, status: 400, message: error.message };
        if (error instanceof ZoneConflict) return { success: false, status: 409, message: error.message };
        return { success: false, status: 503, message: "Could not finish saving the Zone. Refresh before retrying." };
    }
};

exports.previewZoneDeletion = async (eventId, zoneId, organizationId, actor) => {
    try {
        const access = scope(actor, organizationId);
        if (access.success === false) return access;
        const event = await findEvent(eventId, access.organizationId);
        const zone = event && await readZone(event, zoneId);
        if (!zone) return { success: false, status: 404, message: "Zone or Event not found." };
        const related = await dependencies(zone);
        const canDelete = event.status === EVENT_STATUS.DRAFT && zone.v1Inventory?.neverOpened === true &&
            zone.status === "DRAFT" && zone.ticketCategories.every(managedDraft) &&
            zero(zone.soldSeats) && zero(zone.holdQuantity) && Object.values(related).every(zero);
        return { success: true, status: 200, message: "Zone deletion preview fetched.", data: {
            zoneName: zone.zoneName, eventName: event.name, categoryCount: zone.ticketCategories?.length ?? 0,
            availableSeats: zone.availableSeats ?? null, totalCapacity: zone.totalCapacity ?? null,
            soldSeats: zone.soldSeats ?? null, holdQuantity: zone.holdQuantity ?? null, related, canDelete,
        } };
    } catch {
        return { success: false, status: DATABASE[0], message: invalid };
    }
};

exports.deleteZone = async (eventId, zoneId, organizationId, password, actor, principalId) => {
    try {
        const access = scope(actor, organizationId);
        if (access.success === false) return access;
        const event = await findEvent(eventId, access.organizationId);
        if (!event) return { success: false, status: 404, message: "Event not found." };
        const account = await Auth.findById(principalId).select("password").maxTimeMS(queryTimeout).lean();
        if (!account?.password || !await bcrypt.compare(password, account.password)) {
            return { success: false, status: 403, message: "Current password is incorrect." };
        }
        return await withOrganizerWrite(event.organizer, async () => {
            const currentEvent = await findEvent(eventId, event.organizer);
            let zone = await readZone(event, zoneId);
            if (!zone) return { success: false, status: 404, message: "Zone not found." };
            if (!zone.v1Inventory?.pending?.remove) {
                await syncEventInventory(zone);
                zone = await readZone(event, zoneId);
            }
            if (currentEvent?.status !== EVENT_STATUS.DRAFT || zone.status !== "DRAFT" ||
                zone.v1Inventory?.neverOpened !== true || !zone.ticketCategories.every(managedDraft) ||
                !zero(zone.soldSeats) || !zero(zone.holdQuantity) || Object.values(await dependencies(zone)).some(Boolean)) {
                return { success: false, status: 409, message: "Only unpublished, unused website drafts can be deleted. Disable this Zone instead." };
            }
            if (!zone.v1Inventory.pending?.remove) {
                const operation = { id: new Types.ObjectId(), capacity: -zone.totalCapacity, zones: -1, remove: true };
                const result = await Zone.collection.updateOne(snapshot(zone),
                    { $set: { "v1Inventory.pending": operation } }, { writeConcern });
                if (!result.matchedCount) return { success: false, status: 409, message: "Zone inventory changed. Refresh and try again." };
                zone = await readZone(event, zoneId);
            }
            if (Object.values(await dependencies(zone)).some(Boolean)) {
                return { success: false, status: 409, message: "Related records now prevent deletion." };
            }
            await syncEventInventory(zone);
            const deleted = await Zone.collection.deleteOne(snapshot(zone), { writeConcern });
            if (!deleted.deletedCount) return { success: false, status: 409, message: "Zone inventory changed. Refresh and try again." };
            await cleanZoneImages(event, zone._id, zone.main_image, zone.g_images ?? []);
            return { success: true, status: 200, message: "Zone deleted.", data: { id: zoneId } };
        });
    } catch {
        return { success: false, status: 503, message: "Could not finish deleting the Zone. Refresh and retry the confirmed deletion." };
    }
};

