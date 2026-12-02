const path = require("node:path");
const { Events } = require("discord.js");
const { PrismaClient } = require("@prisma/client");
const { createConfig } = require("../config/config");
const { createAppContext } = require("../container/container");
const { loadEnv } = require("../env/env");
const { createLogger } = require("../logger/logger");
const { RuntimeWatchdog } = require("../runtime/runtime-watchdog");
const { createTelemetry } = require("../telemetry/telemetry");
const { createDiscordClient } = require("../../client/create-client");
const { registerEvents } = require("../../client/register-events");
const { InteractionRegistry } = require("../../interactions/registry");
const { createDisabledJobRuntime, createJobRuntime } = require("../../jobs/job-runtime");
const { LocalizationService } = require("../../locales/localization");
const { discoverModules } = require("../../utils/module-discovery");

async function startApplication() {
  const env = loadEnv();
  const logger = createLogger(env);
  const config = createConfig(env);
  const prisma = new PrismaClient();
  const client = createDiscordClient(config);
  const registry = new InteractionRegistry();
  const localization = new LocalizationService(config.defaultLocale);
  const jobs = config.features.jobs
    ? createJobRuntime(env.REDIS_URL, logger.child({ subsystem: "jobs" }))
    : createDisabledJobRuntime(logger.child({ subsystem: "jobs" }));
  const telemetry = createTelemetry(logger.child({ subsystem: "telemetry" }));
  const app = createAppContext({
    client,
    config,
    env,
    jobs,
    localization,
    logger,
    prisma,
    registry,
    telemetry,
  });
  const runtimeWatchdog = new RuntimeWatchdog({
    prisma,
    env,
    logger: logger.child({ subsystem: "runtime-watchdog" }),
    devAlerts: app.services.devAlerts,
  });
  const startedModules = [];

  try {
    await prisma.$connect();
    const modulesRoot = path.join(__dirname, "../../modules");
    for (const featureModule of await discoverModules(modulesRoot))
      registry.register(featureModule);
    registerEvents(registry, app);
    for (const featureModule of registry.modules) {
      await featureModule.onStart?.(app);
      startedModules.push(featureModule);
    }
    if (jobs.enabled) {
      await jobs.scheduleMaintenance().catch((error) => {
        logger.warn({ error: error.message }, "could not schedule maintenance jobs (Redis might be offline)");
      });
    }
    await client.login(env.DISCORD_TOKEN);
    await waitForClientReady(client);
    await runtimeWatchdog.start().catch((error) => {
      logger.warn({ error }, "runtime watchdog start failed");
    });
    await app.services.devAlerts.notifyStartup();
  } catch (error) {
    await app.services.devAlerts.notifyStartupFailure(error);
    await closeResources({ app, client, jobs, prisma, modules: startedModules, logger });
    throw error;
  }

  let stopping = false;
  return {
    app,
    async stop(reason) {
      if (stopping) return;
      stopping = true;
      logger.info({ reason }, "graceful shutdown started");
      await runtimeWatchdog.stop(reason).catch((error) => {
        logger.warn({ error }, "runtime watchdog stop failed");
      });
      await closeResources({ app, client, jobs, prisma, modules: registry.modules, logger });
      logger.info("graceful shutdown finished");
    },
  };
}

async function closeResources({ app, client, jobs, prisma, modules, logger }) {
  const results = await Promise.allSettled([
    ...[...modules].reverse().map((featureModule) => featureModule.onStop?.(app)),
    client.destroy(),
    jobs.close(),
    app.mongo?.close(),
    prisma.$disconnect(),
  ]);
  for (const result of results) {
    if (result.status === "rejected")
      logger.error({ error: result.reason }, "resource cleanup failed");
  }
}

async function waitForClientReady(client) {
  if (client.isReady()) return;
  await new Promise((resolve) => client.once(Events.ClientReady, resolve));
}

module.exports = { startApplication };
