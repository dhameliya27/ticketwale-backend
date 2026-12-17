const redis = require("../config/redis");
const bookHelper = require("../helpers/booking.helper");


const redisHelper = {
    set: async (key, value, expire = null) => {
        try {
            const data =
                typeof value === "object" ? JSON.stringify(value) : value;

            if (expire) {
                await redis.set(key, data, {
                    EX: expire,
                });
            } else {
                await redis.set(key, data);
            }

            return true;
        } catch (error) {
            console.error("Redis SET Error:", error);
            return false;
        }
    },
    update: async (key, value, expire = null) => {
        try {
            const data =
                typeof value === "object" ? JSON.stringify(value) : value;

            const exists = await redis.exists(key);

            if (!exists) {
                return false;
            }

            if (expire) {
                await redis.set(key, data, {
                    EX: expire,
                });
            } else {
                await redis.set(key, data);
            }

            return true;
        } catch (error) {
            console.error("Redis UPDATE Error:", error);
            return false;
        }
    },
    get: async (key) => {
        try {
            const value = await redis.get(key);

            if (!value) {
                return null;
            }

            try {
                return JSON.parse(value);
            } catch {
                return value;
            }
        } catch (error) {
            console.error("Redis GET Error:", error);
            return null;
        }
    },
    delete: async (key) => {
        try {
            return await redis.del(key);
        } catch (error) {
            console.error("Redis DELETE Error:", error);
            return 0;
        }
    },
    exists: async (key) => {
        try {
            return Boolean(await redis.exists(key));
        } catch (error) {
            console.error("Redis EXISTS Error:", error);
            return false;
        }
    },
    expire: async (key, seconds) => {
        try {
            return await redis.expire(key, seconds);
        } catch (error) {
            console.error("Redis EXPIRE Error:", error);
            return false;
        }
    },
    ttl: async (key) => {
        try {
            return await redis.ttl(key);
        } catch (error) {
            console.error("Redis TTL Error:", error);
            return -1;
        }
    },
    increment: async (key, expire = null) => {
        try {
            const count = await redis.incr(key);

            if (count === 1 && expire) {
                await redis.expire(key, expire);
            }

            return count;
        } catch (error) {
            console.error("Redis INCR Error:", error);
            return null;
        }
    },
};

exports.redisExpire = async () => {
    try {
        await redis.connect();
        await redis.subscribe(
            "__keyevent@0__:expired",
            async (key) => {
                console.log("Expired:", key);
                if (key.startsWith("BOOK")) {
                    const [code,eventId, userId] = key.split(":");
                    await bookHelper.bookingExpire(code, eventId, userId);
                }
            }
        );
    } catch (error) {

    }
}

module.exports = redisHelper;