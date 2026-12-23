const nodemailer = require("nodemailer");
function mailSettings(env) {
    const service = env.SERVICE?.trim();
    const host = env.HOST?.trim();
    const user = env.FROM_MAIL?.trim();
    if ((!service && !host) || !user || !env.USER_PASS)
        return null;
    return {
        ...(service ? { service } : { host, port: 587, secure: false }),
        requireTLS: true,
        auth: { user, pass: env.USER_PASS },
        connectionTimeout: 7000,
        greetingTimeout: 7000,
        socketTimeout: 7000,
        disableFileAccess: true,
        disableUrlAccess: true,
    };
}
exports.availableChannels = (env = process.env) => mailSettings(env) ? ["email"] : [];
exports.sendWorkspaceNotification = async (message, env = process.env) => {
    const settings = mailSettings(env);
    if (!settings) throw new Error("Email delivery is unavailable.");
    await sendMail(settings, message);
};
async function sendMail(settings, { email, subject, text }) {
    const transporter = nodemailer.createTransport(settings);
    try {
        const sent = await transporter.sendMail({ from: settings.auth.user, to: email, subject, text });
        if (!sent.accepted?.length)
            throw new Error("Email was rejected.");
    }
    finally {
        transporter.close();
    }
}
exports.deliverOtp = async ({ channel, destination, code }, env = process.env) => {
    const settings = mailSettings(env);
    if (channel !== "email" || !settings)
        throw new Error("Email delivery is unavailable.");
    await sendMail(settings, {
        email: destination,
        subject: "Your Ticketwale verification code",
        text: `Your Ticketwale verification code is ${code}. It expires in 10 minutes. If you did not request it, ignore this message.`,
    });
};
exports.sendOrganizerActivation = async ({ email, name }, env = process.env) => {
    const settings = mailSettings(env);
    if (!settings)
        return { status: "unconfigured" };
    try {
        await sendMail(settings, {
            email,
            subject: "Your Ticketwale Organizer Account is Active",
            text: `Hello ${name},\n\nYour Ticketwale organizer account has been approved and activated. Sign in with your verified email address and password. You can also use the mobile number linked to your account if it is unique.\n\nWelcome to Ticketwale.`,
        });
        return { status: "sent" };
    } catch {
        return { status: "failed" };
    }
};
exports.sendBookingConfirmation = async ({ email, reference, eventName }, env = process.env) => {
    const settings = mailSettings(env);
    if (!settings || !email) return { status: "unconfigured" };
    try {
        await sendMail(settings, {
            email,
            subject: "Your Ticketwale booking is confirmed",
            text: `Your booking ${reference} for ${eventName} is confirmed. Sign in to Ticketwale to find your booking and tickets.`,
        });
        return { status: "sent" };
    } catch {
        return { status: "failed" };
    }
};
