require("dotenv").config({});
require("./database/connection");
require("./helpers/firebase");
const express = require("express");
const cors = require("cors")
const cookiesParser = require("cookie-parser");
const http = require("http");
const path = require("path");

const app = express();
const port = process.env.PORT || 8000;

require("./src/v1/routes").mount(app);

require("./utils/cron");
// const { scheduleEventReminders } = require("./src/services/reminder-scheduler");
// scheduleEventReminders();

app.use(express.urlencoded({extended: false}));
app.use(cookiesParser());
app.use("/api/webhook/razorpay", express.raw({ type: "application/json", limit: "100kb", inflate: false }));
app.use(express.json());
app.use(cors());
app.use("/api/uploads", express.static(path.resolve("uploads")));


app.get("/health", (req, res) => {
  res.status(200).json({
    status: "UP",
    message: "API is running",
    timestamp: new Date().toISOString()
  });
});

app.get("/api/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === "ticketwale") {
    console.log("✅ Webhook verified");
    return res.status(200).send(challenge);
  }

  console.warn("Webhook verification failed");
  return res.sendStatus(403);
});

app.post("/api/webhook", async (req, res) => {
  try {
    const body = req.body;
    console.log("webhook POST received:", JSON.stringify(body, null, 2));

    // if (body.object && body.entry) {
    //   for (const entry of body.entry) {
    //     const changes = entry.changes || [];
    //     for (const change of changes) {
    //       const value = change.value;

    //       if (value?.statuses) {
    //         for (const statusEntry of value.statuses) {
    //           const messageId = statusEntry.id;
    //           const status = statusEntry.status;
    //           const recipient = statusEntry.recipient_id;
    //           const timestamp = new Date(Number(statusEntry.timestamp) * 1000);

    //           console.log(
    //             ` Status: ${status} for ${recipient} (msg ID: ${messageId})`
    //           );

    //           const updateData = {
    //             status: status !== "failed" ? "sent" : "failed",
    //             whatsappStatus: status,
    //             whatsappStatusDate: timestamp,
    //           };

    //           if (status === "delivered") updateData.deliveredTime = timestamp;

    //           const campaignUpdated = await CampaignLogModel.findOneAndUpdate(
    //             { messageId },
    //             updateData,
    //             { new: true }
    //           );

    //           if (campaignUpdated) {
    //             await Message.findByIdAndUpdate(
    //               { messageId },
    //               {
    //                 status,
    //               },
    //               {
    //                 new: true,
    //               }
    //             );
    //           } else {
    //             const messageUpdated = await Message.findOneAndUpdate(
    //               { messageId },
    //               {
    //                 status,
    //               },
    //               { new: true }
    //             );

    //             if (messageUpdated) {
    //               try {
    //                 const wadaddyNamespace = getWadaddyNamespace();

    //                 // Decide which room to emit to:
    //                 // - If message has admin_id, emit to that admin room
    //                 // - else if it has 'from' or 'to' fields that map to users, use those

    //                 // const adminRoom = messageUpdated.admin_id?.toString();
    //                 // if (adminRoom) {
    //                 wadaddyNamespace
    //                   .to("all-users")
    //                   .emit("message:status_update", {
    //                     messageId: messageUpdated.messageId,
    //                     status,
    //                     timestamp,
    //                   });
    //                 // }
    //               } catch (emitErr) {
    //                 console.error("Emit error:", emitErr.message);
    //               }
    //             } else {
    //               console.warn(
    //                 "⚠️ No message found in CampaignLog or MessageModel for:",
    //                 messageId
    //               );
    //             }
    //           }
    //         }
    //       }

    //       if (value?.messages) {
    //         let type;
    //         let text;

    //         const message = value.messages[0];
    //         if (message.type === "button") {
    //           text = message.button.text;
    //         } else {
    //           text = message.text?.body;
    //         }

    //         const from = message.from;
    //         type = message.type;
    //         const wabaId = entry.id;

    //         // const adminData = await User.findOne({ wabaId });

    //         await Contact.findOneAndUpdate(
    //           { phoneNumber: from },
    //           {
    //             lastMessageTime: new Date(),
    //             lastIncomingMessageTime: new Date(),
    //             newMessage: true,
    //           },
    //           { new: true }
    //         );

    //         await Message.create({
    //           from,
    //           to: config?.registeredNumber,
    //           messageId: message.id,
    //           text,
    //           type,
    //           timestamp: new Date(Number(message.timestamp) * 1000),
    //           direction: "inbound",
    //           wabaId,
    //           phoneNumberId: value.metadata?.phone_number_id,
    //         });

    //         // const io = getIO();
    //         // io.emit("new-message", {
    //         //   from,
    //         //   to: config?.registeredNumber,
    //         //   messageId: message.id,
    //         //   text,
    //         //   type,
    //         //   timestamp: new Date(Number(message.timestamp) * 1000),
    //         //   direction: "inbound",
    //         // });
    //         const wadaddyNamespace = getWadaddyNamespace();
    //         wadaddyNamespace.to("all-users").emit("new-message", {
    //           from,
    //           to: config?.registeredNumber,
    //           messageId: message.id,
    //           text,
    //           type,
    //           timestamp: new Date(Number(message.timestamp) * 1000),
    //           direction: "inbound",
    //         });

    //         if (text?.trim().toLowerCase() === "stop") {
    //           // Match contact based on number and optionally use wabaId
    //           const contact = await Contact.findOneAndUpdate(
    //             { phoneNumber: from },
    //             {
    //               isSubscribed: false,
    //             },
    //             { new: true }
    //           );

    //           if (contact) {
    //             console.log(`📴 ${from} unsubscribed`);
    //           } else {
    //             console.warn(`⚠️ No contact found for phone: ${from}`);
    //           }
    //         }
    //       }
    //     }
    //   }
    // }

    res.sendStatus(200);
  } catch (error) {
    console.error("Webhook error:", error.message);
    res.status(500);
  }
});

//socket
const server = http.createServer(app);
const { initSocket } = require("./socket");
initSocket(server);

const routers = require("./src/routes/index");
app.use('/api', routers);

server.listen(port, () => {
  console.log(`Server Running At PORT : ${port}`);
});

const { recoverBookings } = require("./src/services/bookingPayments.services");
let recoveringBookings = false;
const bookingRecovery = setInterval(async () => {
  if (recoveringBookings) return;
  recoveringBookings = true;
  try {
    await recoverBookings();
  } catch {
    console.error("Could not run booking recovery");
  } finally {
    recoveringBookings = false;
  }
}, 30_000);
bookingRecovery.unref();
