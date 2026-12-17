const amqp = require("amqplib");

let connection;
let channel;

const EXCHANGE = "ticketwale.exchange";

const QUEUES = {
  BOOKING: "booking.create",
  BOOKING_RETRY: "booking.retry",
  BOOKING_DLQ: "booking.dlq",
};

const connectRabbitMQ = async () => {
  try {
    connection = await amqp.connect(
      process.env.RABBITMQ_URL || "amqp://localhost:5672"
    );

    connection.on("error", (err) => {
      console.error("RabbitMQ connection error:", err);
    });

    connection.on("close", () => {
      console.error("RabbitMQ connection closed");
    });

    channel = await connection.createChannel();

    await channel.assertExchange(EXCHANGE, "direct", {
      durable: true,
    });

    // Main booking queue
    await channel.assertQueue(QUEUES.BOOKING, {
      durable: true,
    });

    await channel.bindQueue(
      QUEUES.BOOKING,
      EXCHANGE,
      "booking.create"
    );

    // Retry queue
    await channel.assertQueue(QUEUES.BOOKING_RETRY, {
      durable: true,
    });

    // Dead-letter queue
    await channel.assertQueue(QUEUES.BOOKING_DLQ, {
      durable: true,
    });

    await channel.bindQueue(
      QUEUES.BOOKING_DLQ,
      EXCHANGE,
      "booking.dlq"
    );

    console.log("RabbitMQ connected");

    return channel;
  } catch (error) {
    console.error("RabbitMQ connection failed:", error);
    throw error;
  }
};

const getChannel = () => {
  if (!channel) {
    throw new Error("RabbitMQ channel not initialized");
  }

  return channel;
};

module.exports = {
  connectRabbitMQ,
  getChannel,
  EXCHANGE,
  QUEUES,
};