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

function parseAdminOrigin(origin) {
  if (!originPattern.test(origin)) return null;

  const url = new URL(origin);
  return url.username || url.password || url.port === "0" ? null : url.origin;
}

function configuredIds(env) {
  return (env.TICKETWALE_SUPER_ADMIN_AUTH_IDS || "")
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);
}

exports.getAuthConfig = (env = process.env) => {
  let origin = null;
  try {
    origin = parseAdminOrigin((env.TICKETWALE_ADMIN_ORIGIN || "").trim());
  } catch {
    // Use the same-origin default if the configured origin is malformed.
  }

  return {
    origin,
    superAdminIds: new Set(configuredIds(env).filter((id) => objectIdPattern.test(id))),
  };
};

// Local test and provisioning scripts still verify their database targets.
exports.getConfig = (env = process.env) => {
  if (env.NODE_ENV !== "development") {
    return null;
  }

  const databaseUrl = env.DB_URL || "";
  const authConfig = exports.getAuthConfig(env);
  if (!databasePattern.test(databaseUrl) || !authConfig.origin ||
      configuredIds(env).some((id) => !objectIdPattern.test(id))) return null;

  try {
    const database = new MongoClient(databaseUrl);
    return {
      ...authConfig,
      databaseName: database.options.dbName,
      databaseTarget: databaseTarget(database),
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
