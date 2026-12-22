const bcrypt = require("bcrypt");
const { Types } = require("mongoose");
const Auth = require("../../../model/auth.model");
const User = require("../../../model/user.model");
const Organization = require("../../../model/organizer.model");
const { uniqueNumber } = require("../../../common/commonFunction");
const { queryTimeout, ensureIdentityIndexes } = require("../utils/management");
const identity = require("../utils/websiteIdentity");
const { identifierQuery, isVerifiedIdentifier } = require("../utils/websiteIdentifier");
const store = require("../utils/websiteVerificationStore");
const delivery = require("../utils/websiteDelivery");
const { revokePrincipal } = require("../middleware/session");
const { withOrganizerWrite, writeConcern } = require("../utils/organizerOperations");
const { isActiveAccount, ORGANIZER_STATUS } = require("../constants/organizerStatus");
const { WEBSITE_ROLES, LEGACY_AUTH_ROLES } = require("../constants/roles");
const registration = "registration";
const recovery = "recovery";
const maxAttempts = 5;
const collation = { locale: "en", strength: 2 };
const identityIndexes = new WeakMap();
const recoveryMessage = "If the account is eligible, we requested a code to its registered email address.";
const verificationRequired = () => ({ success: false, status: 409, message: "Complete verification first.", code: "OTP_VERIFICATION_REQUIRED" });
const unavailable = () => ({ success: false, status: 503, message: "Verification delivery is currently unavailable.", code: "OTP_DELIVERY_UNAVAILABLE" });
const expired = () => ({ success: false, status: 410, message: "The verification code has expired. Request a new code.", code: "OTP_EXPIRED" });
const throttled = () => ({ success: false, status: 429, message: "Too many verification requests. Try again later.", code: "OTP_RATE_LIMITED" });
const duplicate = () => ({ success: false, status: 409, message: "We couldn't complete this sign-up. Try signing in or resetting your password.", code: "REGISTRATION_UNAVAILABLE" });

function canDeliverEmail(provider) {
    return Boolean(store.secret() && provider.availableChannels().includes("email"));
}

async function send(challenge, code, provider) {
    try {
        await provider.deliverOtp({ channel: challenge.channel, destination: challenge.destination, code });
        return true;
    } catch {
        await store.collection().updateOne({ _id: challenge._id, nonce: challenge.nonce }, { $unset: { codeHash: "" } });
        return false;
    }
}

function sendRecovery(challenge, code, provider) {
    // Known and unknown recovery requests return before the provider response.
    if (challenge.binding) {
        setImmediate(() => { void sendCurrentRecovery(challenge, code, provider).catch(() => { }); });
    }
}

async function sendCurrentRecovery(challenge, code, provider) {
    const current = await currentRecoveryAccount(challenge);
    if (!current || !matchesCredential(current.credential, challenge.binding.stamp)) {
        return;
    }
    if (await store.rateLimit("recovery-delivery", challenge.destination, 5)) {
        await send(challenge, code, provider);
    }
}
const linkedOrganizer = (account) => account?.organization_id
    ? Organization.exists({ _id: account.organization_id, authId: account._id }).maxTimeMS(queryTimeout)
    : null;

async function registeredContact({ email, phone }, accountId, organizationId) {
    const accountQuery = {
        $or: [{ email }, identifierQuery(phone)],
        ...(accountId && { _id: { $ne: accountId } }),
    };
    const matches = await Promise.all([
        User.exists(accountQuery).collation(collation).maxTimeMS(queryTimeout),
        Auth.exists(accountQuery).collation(collation).maxTimeMS(queryTimeout),
        Organization.exists({ $or: [{ contact_email: email }, { contact_phone: identifierQuery(phone).phone }],
            ...(organizationId && { _id: { $ne: organizationId } }) }).collation(collation).maxTimeMS(queryTimeout),
        identity.identities().findOne({ ...accountQuery, state: "creating" }, { projection: { _id: 1 }, maxTimeMS: queryTimeout }),
    ]);
    return matches.some(Boolean);
}

async function verifiedAccount(email) {
    const [customers, owners] = await Promise.all([
        User.find({ email }).select("role +websiteOrganizationId").collation(collation).limit(2).maxTimeMS(queryTimeout).lean(),
        Auth.find({ email }).select("role org_id organization_id is_status status").collation(collation).limit(2).maxTimeMS(queryTimeout).lean(),
    ]);
    if (customers.length + owners.length !== 1) {
        return null;
    }
    if (customers.length) {
        const [customer] = customers;
        return customer.role === WEBSITE_ROLES.USER && !customer.websiteOrganizationId ? { role: WEBSITE_ROLES.USER } : null;
    }
    const [owner] = owners;
    if (owner.role !== LEGACY_AUTH_ROLES.ORGANIZER || owner.org_id || !await linkedOrganizer(owner)) {
        return null;
    }
    const status = owner.status === ORGANIZER_STATUS.PENDING_APPROVAL ? ORGANIZER_STATUS.PENDING_APPROVAL
        : isActiveAccount(owner) ? ORGANIZER_STATUS.ACTIVE : ORGANIZER_STATUS.DISABLED;
    return { role: WEBSITE_ROLES.ORGANIZER, status };
}

async function canSend(flow, address, destination) {
    const bucket = flow === recovery ? "recovery-identifier" : "registration-email";
    return await store.rateLimit("send-address", address, 30) && await store.rateLimit(bucket, destination, 5);
}

async function createChallenge(role, flow, { form, destination, identifier, binding }, context) {
    const { provider = delivery, address, token } = context;
    if (!await canSend(flow, address, identifier ?? destination)) {
        return throttled();
    }
    const previous = await store.find(token, role, flow);
    if (previous && previous.phase !== "finishing") {
        await store.collection().deleteOne({ _id: previous._id, phase: { $nin: ["finishing", "completed"] } });
    }
    const flowToken = store.newToken();
    const head = { _id: store.digest(flowToken), role, flow, form, identifier, binding, verified: {} };
    const { code, next } = store.nextOtp(head, destination);
    const challenge = { ...head, ...next };
    await store.collection().insertOne(challenge);
    if (flow === recovery) {
        sendRecovery(challenge, code, provider);
        return {
            success: true,
            status: 200,
            message: recoveryMessage,
            data: store.challengeView(challenge),
            flowToken
        };
    }
    if (!await send(challenge, code, provider)) {
        return { ...unavailable(), flowToken };
    }
    return {
        success: true,
        status: 200,
        message: "Verification code requested.",
        data: store.challengeView(challenge),
        flowToken
    };
}

exports.getState = async ({ role, flow }, { token, provider = delivery }) => {
    try {
        const channels = canDeliverEmail(provider) ? ["email"] : [];
        const challenge = channels.length ? await store.find(token, role, flow) : null;
        return {
            success: true,
            status: 200,
            message: "Verification state fetched.",
            data: {
                channels,
                ...(flow === registration && { requiredChannel: "email" }),
                challenge: challenge && challenge.phase !== "completed" ? store.challengeView(challenge) : null,
            }
        };
    } catch {
        return { success: false, status: 503, message: "Could not load verification state." };
    }
};

async function startRegistration(form, role, context) {
    try {
        const { provider = delivery } = context;
        if (!canDeliverEmail(provider)) {
            return unavailable();
        }
        await store.ensureIndexes();
        const { channel, ...contact } = form;
        const previous = await store.find(context.token, role, registration);
        if (previous?.form && ["otp", "password", "finishing"].includes(previous.phase) &&
            Object.keys(contact).every(key => previous.form[key] === contact[key]) &&
            (previous.phase !== "otp" || (previous.codeHash && previous.codeExpiresAt > new Date()))) {
            return {
                success: true,
                status: 200,
                message: "Continue your registration.",
                data: { ...store.challengeView(previous), resumed: true }
            };
        }
        if (!await store.rateLimit("registration-address", context.address, 30)) {
            return throttled();
        }
        return await createChallenge(role, registration, { form: contact, destination: form.email }, context);
    } catch {
        return { success: false, status: 503, message: "Could not start registration verification." };
    }
}

exports.registerUser = async (form, context) => {
    return startRegistration(form, WEBSITE_ROLES.USER, context);
};

exports.registerOrganizer = async (form, context) => {
    return startRegistration(form, WEBSITE_ROLES.ORGANIZER, context);
};

async function recoveryIdentity(role, identifier) {
    const Model = identity.accountModel(role);
    const query = identifierQuery(identifier);
    const matched = await Model.find({ ...identity.accountScope(role), ...query })
        .collation(collation).select("email phone password is_status status organization_id").limit(2).maxTimeMS(queryTimeout).lean();
    if (matched.length !== 1) {
        return null;
    }
    const [account] = matched;
    if (query.phone && await Model.exists({ ...query, _id: { $ne: account._id } }).maxTimeMS(queryTimeout)) {
        return null;
    }
    const proof = await identity.readIdentity(account._id, role);
    if (role === "organizer" && !await linkedOrganizer(account)) {
        return null;
    }
    const destination = identity.normalizeEmail(account.email);
    if (!isVerifiedIdentifier(proof, account, identifier)) {
        return null;
    }
    const credential = role === "organizer" && !isActiveAccount(account) ? proof.pendingPasswordHash : account.password;
    if (typeof credential !== "string" && !(role === WEBSITE_ROLES.USER && credential == null)) {
        return null;
    }
    return { account, proof, destination, credential: credential ?? null };
}
const credentialStamp = (credential) => store.digest(JSON.stringify(credential));
const matchesCredential = (credential, stamp) => credentialStamp(credential) === stamp ||
    (typeof credential === "string" && store.digest(credential) === stamp);

async function currentRecoveryAccount({ role, binding, identifier, destination }) {
    const current = await recoveryIdentity(role, identifier ?? destination);
    if (!current || !current.account._id.equals(binding.id) || current.destination !== destination ||
        String(current.account.organization_id ?? null) !== String(binding.organizationId)) {
        return null;
    }
    return current;
}

exports.forgotPassword = async ({ role, email, phone }, context) => {
    try {
        const { provider = delivery } = context;
        if (!canDeliverEmail(provider)) {
            return unavailable();
        }
        await store.ensureIndexes();
        if (!await store.rateLimit("recovery-address", context.address, 30)) {
            return throttled();
        }
        const identifier = email || phone;
        const match = await recoveryIdentity(role, identifier);
        const binding = match && { id: match.account._id, organizationId: match.account.organization_id ?? null,
            stamp: credentialStamp(match.credential) };
        return await createChallenge(role, recovery, {
            identifier, destination: match?.destination ?? "unavailable@example.invalid", binding,
        }, context);
    } catch {
        return { success: false, status: 503, message: "Could not start password recovery." };
    }
};

async function verifyOtp({ role, code }, flow, { token, provider = delivery }) {
    try {
        if (!canDeliverEmail(provider)) {
            return unavailable();
        }
        const challenge = await store.find(token, role, flow);
        if (!challenge || challenge.codeExpiresAt <= new Date()) {
            return expired();
        }
        if (challenge.phase !== "otp") {
            return { success: false, status: 409, message: "This code was already used.", code: "OTP_USED" };
        }
        if (challenge.attempts >= maxAttempts) {
            return { success: false, status: 429, message: "Too many attempts. Request a new code.", code: "OTP_ATTEMPTS_EXCEEDED" };
        }
        const filter = { _id: challenge._id, phase: "otp", nonce: challenge.nonce,
            codeExpiresAt: { $gt: new Date() }, attempts: { $lt: maxAttempts } };
        const claimed = await store.collection().findOneAndUpdate(filter, { $inc: { attempts: 1 } }, { returnDocument: "after", includeResultMetadata: false });
        if (!claimed) {
            return { success: false, status: 409, message: "The code has changed. Use the most recent code.", code: "OTP_CHANGED" };
        }
        if (!store.matchesCode(claimed, code) || (flow === recovery && !claimed.binding)) {
            if (claimed.attempts >= maxAttempts) {
                return { success: false, status: 429, message: "Too many attempts. Request a new code.", code: "OTP_ATTEMPTS_EXCEEDED" };
            }
            return { success: false, status: 400, message: "The verification code is incorrect.", code: "OTP_INCORRECT" };
        }
        const now = new Date();
        if (flow === registration) {
            const existing = await verifiedAccount(claimed.destination);
            if (existing || await registeredContact(claimed.form)) {
                const completed = await store.collection().updateOne({ _id: claimed._id, phase: "otp", nonce: claimed.nonce,
                    codeExpiresAt: { $gt: new Date() } }, { $set: { phase: "completed", expiresAt: new Date(Date.now() + 60000) },
                    $unset: { codeHash: "", form: "", destination: "", issued: "" } });
                if (!completed.matchedCount) {
                    return { success: false, status: 409, message: "The code changed or was already used.", code: "OTP_CHANGED" };
                }
                if (!existing) {
                    return { ...duplicate(), clearChallenge: true };
                }
                return { success: true, status: 200, message: "Email verified.", data: { step: "account", account: existing }, clearChallenge: true };
            }
        }
        const verified = await store.collection().findOneAndUpdate({ _id: claimed._id, phase: "otp", nonce: claimed.nonce, codeExpiresAt: { $gt: new Date() } }, { $set: { "verified.email": now, phase: "password", expiresAt: new Date(now.getTime() + 10 * 60 * 1000) },
            $unset: { codeHash: "" } }, { returnDocument: "after", includeResultMetadata: false });
        if (!verified) {
            return { success: false, status: 409, message: "The code changed or was already used.", code: "OTP_CHANGED" };
        }
        return {
            success: true,
            status: 200,
            message: "Email verified.",
            data: store.challengeView(verified)
        };
    } catch {
        return { success: false, status: 503, message: "Could not verify the code." };
    }
}

exports.verifyRegistration = async (input, context) => {
    return verifyOtp(input, registration, context);
};

exports.verifyRecovery = async (input, context) => {
    return verifyOtp(input, recovery, context);
};

async function resendOtp({ role }, flow, { token, provider = delivery, address }) {
    try {
        if (!canDeliverEmail(provider)) {
            return unavailable();
        }
        const current = await store.find(token, role, flow);
        if (!current || !["otp", "password"].includes(current.phase)) {
            return expired();
        }
        if (current.phase === "password") {
            return { success: false, status: 409, message: "This email is already verified.", code: "OTP_USED" };
        }
        if (current.issued.length >= 10) {
            return throttled();
        }
        if (current.resendAt > new Date()) {
            return { success: false, status: 429, message: "Wait before requesting another code.", code: "OTP_RESEND_COOLDOWN" };
        }
        if (!await canSend(flow, address, current.identifier ?? current.destination)) {
            return throttled();
        }
        const { code, next } = store.nextOtp(current, current.destination);
        const challenge = await store.collection().findOneAndUpdate({ _id: current._id, phase: "otp", nonce: current.nonce, resendAt: { $lte: new Date() } }, { $set: next }, { returnDocument: "after", includeResultMetadata: false });
        if (!challenge) {
            return { success: false, status: 409, message: "The verification state changed. Try again.", code: "OTP_CHANGED" };
        }
        if (flow === recovery) {
            sendRecovery(challenge, code, provider);
            return {
                success: true,
                status: 200,
                message: recoveryMessage,
                data: store.challengeView(challenge)
            };
        }
        if (!await send(challenge, code, provider)) {
            return unavailable();
        }
        return {
            success: true,
            status: 200,
            message: "Verification code requested.",
            data: store.challengeView(challenge)
        };
    } catch {
        return { success: false, status: 503, message: "Could not resend the verification code." };
    }
}

exports.resendRegistration = async (input, context) => {
    return resendOtp(input, registration, context);
};

exports.resendRecovery = async (input, context) => {
    return resendOtp(input, recovery, context);
};

function ensureRegistrationIndexes() {
    const db = Auth.db.db;
    if (!identityIndexes.has(db)) {
        const ready = identity.identities().createIndexes([
            { key: { role: 1, email: 1 }, unique: true, name: "v1_website_registration_email", partialFilterExpression: { email: { $type: "string" } } },
            { key: { role: 1, phone: 1 }, unique: true, name: "v1_website_registration_phone", partialFilterExpression: { phone: { $type: "string" } } },
            { key: { registrationContacts: 1 }, unique: true, name: "v1_website_registration_contacts_in_progress",
                partialFilterExpression: { state: "creating", registrationContacts: { $exists: true } } },
        ]).catch((error) => {
            identityIndexes.delete(db);
            throw error;
        });
        identityIndexes.set(db, ready);
    }
    return identityIndexes.get(db);
}

async function startFinishing(challenge, password) {
    if (challenge.phase === "finishing") {
        return await bcrypt.compare(password, challenge.finalPasswordHash) ? challenge : null;
    }
    if (challenge.phase !== "password") {
        return null;
    }
    const finalPasswordHash = await bcrypt.hash(password, 10);
    return store.collection().findOneAndUpdate({ _id: challenge._id, phase: "password", expiresAt: { $gt: new Date() } }, { $set: { phase: "finishing", finalPasswordHash, accountId: new Types.ObjectId(),
            ...(challenge.role === "organizer" && challenge.flow === registration && { organizationId: new Types.ObjectId() }),
            expiresAt: new Date(Date.now() + 20 * 60 * 1000) } }, { returnDocument: "after", includeResultMetadata: false, writeConcern });
}

async function finishChallenge(challenge) {
    return store.collection().updateOne({ _id: challenge._id, phase: "finishing" }, { $set: { phase: "completed", expiresAt: new Date(Date.now() + 60 * 1000) },
        $unset: { finalPasswordHash: "", form: "", binding: "", identifier: "", destination: "", verified: "", issued: "" } }, { writeConcern });
}

async function saveRegistration(challenge, password) {
    const { accountId, organizationId, role, form, verified, finalPasswordHash } = challenge;
    const Model = identity.accountModel(role);
    const { name, email, phone, description } = form;
    await ensureRegistrationIndexes();
    if (role === "organizer") {
        await ensureIdentityIndexes(Auth, { websiteManagedOrganizer: true });
    }
    if (await registeredContact(form, accountId, organizationId)) {
        return null;
    }
    const proof = { _id: accountId, role, email, phone, state: "creating", registeredAt: new Date(),
        emailVerifiedAt: verified.email, registrationContacts: ["email:" + email, "phone:" + phone],
        ...(role === "organizer" && { pendingPasswordHash: finalPasswordHash }) };
    await identity.identities().updateOne({ _id: accountId }, { $setOnInsert: proof }, { upsert: true, writeConcern });
    if (await registeredContact(form, accountId, organizationId)) {
        return null;
    }
    let account = await Model.findById(accountId).select("name email phone password role status organization_id").maxTimeMS(queryTimeout).lean();
    if (!account) {
        // The account IDs are reserved by the consumed verification, so retry
        // can only repair these exact records and never overwrite an existing identity.
        if (role === "organizer") {
            await Auth.create({ _id: accountId, authId: await uniqueNumber("auth"), role, name, email, phone,
                password: store.newToken(), status: "pending_approval", is_status: false,
                organization_id: organizationId, websiteManagedOrganizer: true });
        }
        else {
            await Model.create({ _id: accountId, userId: await uniqueNumber("user"), role, name, email, phone, password });
        }
        account = await Model.findById(accountId).select("name email phone password role status organization_id").maxTimeMS(queryTimeout).lean();
    }
    if (account?.role !== role || account.email !== email || account.phone !== phone) {
        return null;
    }
    if (role === "organizer") {
        if (String(account.organization_id) !== String(organizationId)) {
            return null;
        }
        await Organization.updateOne({ _id: organizationId, authId: accountId }, {
            $setOnInsert: { orgId: await uniqueNumber("org"), name, description, contact_person: name,
                contact_email: email, contact_phone: phone },
        }, { upsert: true, runValidators: true, writeConcern });
    }
    await identity.identities().updateOne({ _id: accountId, role, email, phone, state: "creating" }, { $set: { state: "ready" }, $unset: { registrationContacts: "" } }, { writeConcern });
    return account;
}

exports.setPassword = async ({ role, password }, { token }) => {
    try {
        const challenge = await store.find(token, role, registration);
        if (!challenge?.verified?.email) {
            return verificationRequired();
        }
        const finishing = await startFinishing(challenge, password);
        if (!finishing) {
            return verificationRequired();
        }
        const account = await saveRegistration(finishing, password);
        if (!account) {
            return duplicate();
        }
        const done = await finishChallenge(finishing);
        if (!done.matchedCount) {
            return verificationRequired();
        }
        return role === "organizer"
            ? {
                success: true,
                status: 201,
                message: "Organizer registration received.",
                data: { status: "pending_approval" }
            }
            : { success: true, status: 201, message: "Registration complete.", data: null, account };
    } catch (error) {
        if (error.code === 11000) {
            return duplicate();
        }
        return { success: false, status: 503, message: "Registration could not finish. Retry the password step." };
    }
};

async function applyPasswordReset(challenge) {
    const { role, binding, finalPasswordHash } = challenge;
    const resolved = await currentRecoveryAccount(challenge);
    if (!resolved) {
        return verificationRequired();
    }
    const { account, proof, credential } = resolved;
    const Model = identity.accountModel(role);
    const scope = { _id: binding.id, ...identity.accountScope(role),
        ...(role === "organizer" && { organization_id: binding.organizationId }) };
    const inactiveOrganizer = role === "organizer" && !isActiveAccount(account);
    if (credential !== finalPasswordHash) {
        if (!matchesCredential(credential, binding.stamp)) {
            return verificationRequired();
        }
        const updated = inactiveOrganizer
            ? await identity.identities().updateOne({ _id: binding.id, role, state: "ready", email: proof.email,
                phone: proof.phone, emailVerifiedAt: proof.emailVerifiedAt, pendingPasswordHash: credential }, { $set: { pendingPasswordHash: finalPasswordHash } }, { writeConcern })
            : await Model.updateOne({ ...scope, password: credential, email: account.email, phone: account.phone,
                ...(role === "organizer" && { is_status: account.is_status, status: account.status ?? null }) }, { $set: { password: finalPasswordHash } }, { writeConcern });
        if (!updated.matchedCount) {
            return verificationRequired();
        }
    }
    revokePrincipal(role === "user" ? "user:" + String(binding.id) : String(binding.id));
    if (!(await finishChallenge(challenge)).matchedCount) {
        return verificationRequired();
    }
    return { success: true, status: 200, message: "Password updated. Sign in with your new password.", data: null };
}

exports.resetPassword = async ({ role, password }, { token }) => {
    try {
        const challenge = await store.find(token, role, recovery);
        if (!challenge?.binding || !challenge.verified?.email) {
            return verificationRequired();
        }
        const finishing = await startFinishing(challenge, password);
        if (!finishing) {
            return verificationRequired();
        }
        if (role === "organizer" && finishing.binding.organizationId) {
            return await withOrganizerWrite(finishing.binding.organizationId, () => applyPasswordReset(finishing));
        }
        return await applyPasswordReset(finishing);
    } catch {
        return { success: false, status: 503, message: "Password update could not finish. Retry the password step." };
    }
};
