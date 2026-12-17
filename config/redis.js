const { createClient } = require("redis");
require("dotenv").config({})

const redis = createClient({
    socket: {
        host: process.env.REDIS_HOST,
        port: 6379
    },
    password: process.env.REDIS_PASS
});

redis.on("error", (err) => {
    console.error("Redis Error:", err);
});

(async () => {
    await redis.connect();
    console.log("Redis Connected");
})();

module.exports = redis;