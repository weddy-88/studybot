const path = require("node:path");
const { loadEnv } = require("../app/env/env");
const { createConfig } = require("../app/config/config");
const { startApplication } = require("../app/bootstrap/start");
const { InteractionRegistry } = require("../interactions/registry");
const { discoverModules } = require("../utils/module-discovery");

async function startupCheck() {
  if (typeof startApplication !== "function") {
    throw new Error("The JavaScript startup module does not export startApplication");
  }
  const env = loadEnv({
    NODE_ENV: "test",
    DISCORD_TOKEN: "startup-check-token",
    DISCORD_CLIENT_ID: "100000000000000001",
    DATABASE_URL: "postgresql://user:pass@localhost:5432/startup_check",
  });
  createConfig(env);
  const registry = new InteractionRegistry();
  for (const featureModule of await discoverModules(path.join(__dirname, "../modules"))) {
    registry.register(featureModule);
  }
  if (registry.modules.length === 0 || registry.commandDefinitions().length === 0) {
    throw new Error("Startup check found no modules or application commands");
  }
  console.log(
    `Startup check passed: ${registry.modules.length} module(s), ${registry.commandDefinitions().length} application command(s).`,
  );
}

startupCheck().catch((error) => {
  console.error("Startup check failed", error);
  process.exitCode = 1;
});
