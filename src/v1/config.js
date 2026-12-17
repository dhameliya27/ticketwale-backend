const {
  mongo: { MongoClient },
} = require("mongoose");

const databasePattern = /^mongodb(?:\+srv)?:\/\/[^/]+\/[^/?#]+(?:\?|$)/;
const originPattern = /^https?:\/\/[^/?#\\\s]+\/?$/i;
const objectIdPattern = /^[a-f0-9]{24}$/;

function databaseTarget(client) {
  const { dbName, srvHost, hosts } = client.options;
  return JSON.stringify([
    dbName,
    srvHost ? [srvHost] : hosts.map(String).sort(),
  ]);
}

exports.getConfig = (env = process.env) => {
  if (env.NODE_ENV !== "development") {
    return null;
  }

  const databaseUrl = env.DB_URL || "";
  const origin = (env.TICKETWALE_ADMIN_ORIGIN || "").trim();
  const ids = (env.TICKETWALE_SUPER_ADMIN_AUTH_IDS || "")
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);

  if (
    !databasePattern.test(databaseUrl) ||
    !originPattern.test(origin) ||
    ids.some((id) => !objectIdPattern.test(id))
  ) {
    return null;
  }

  try {
    const originUrl = new URL(origin);
    if (originUrl.username || originUrl.password || originUrl.port === "0") {
      return null;
    }

    const database = new MongoClient(databaseUrl);
    return {
      origin: originUrl.origin,
      databaseName: database.options.dbName,
      databaseTarget: databaseTarget(database),
      superAdminIds: new Set(ids),
    };
  } catch {
    return null;
  }
};

exports.isConfiguredDatabase = (connection, config) => {
  return (
    connection.readyState === 1 &&
    connection.name === config.databaseName &&
    databaseTarget(connection.getClient()) === config.databaseTarget
  );
};
