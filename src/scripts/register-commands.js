const path = require("node:path");
const { REST, Routes } = require("discord.js");
const { loadEnv } = require("../app/env/env");
const { InteractionRegistry } = require("../interactions/registry");
const { discoverModules } = require("../utils/module-discovery");

async function registerCommands() {
  const env = loadEnv();
  const registry = new InteractionRegistry();
  for (const featureModule of await discoverModules(path.join(__dirname, "../modules"))) {
    registry.register(featureModule);
  }
  const route = env.DISCORD_TEST_GUILD_ID
    ? Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DISCORD_TEST_GUILD_ID)
    : Routes.applicationCommands(env.DISCORD_CLIENT_ID);
  const result = await new REST({ version: "10" })
    .setToken(env.DISCORD_TOKEN)
    .put(route, { body: registry.commandDefinitions() });
  console.log(
    `Registered ${Array.isArray(result) ? result.length : registry.commandDefinitions().length} application commands.`,
  );
}

registerCommands().catch((error) => {
  console.error("Command registration failed", error);
  process.exitCode = 1;
});
