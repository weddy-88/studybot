const { startApplication } = require("./app/bootstrap/start");
const { alertWasSent, sendEmergencyStartupFailureAlert } = require("./app/alerts/dev-alerts");

let runtime = null;
let fatalInProgress = false;

async function main() {
  runtime = await startApplication();
  const shutdown = async (signal) => {
    try {
      await runtime.app.services.devAlerts.notifyShutdown(signal);
      await runtime.stop(signal);
      process.exitCode = 0;
    } catch (error) {
      console.error("Graceful shutdown failed", error);
      process.exitCode = 1;
    }
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("uncaughtException", (error) => handleFatal(error, "uncaughtException"));
  process.once("unhandledRejection", (reason) => handleFatal(reason, "unhandledRejection"));
}

main().catch((error) => {
  console.error("Application startup failed", error);
  if (!alertWasSent(error)) {
    sendEmergencyStartupFailureAlert(error).finally(() => {
      process.exitCode = 1;
    });
    return;
  }
  process.exitCode = 1;
});

async function handleFatal(reason, origin) {
  if (fatalInProgress) return;
  fatalInProgress = true;
  const error = reason instanceof Error ? reason : new Error(String(reason));
  console.error("Fatal application error", error);
  try {
    await runtime?.app?.services?.devAlerts?.notifyFatal(error, origin);
  } catch (alertError) {
    console.error("Fatal alert failed", alertError);
  }
  try {
    await runtime?.stop(origin);
  } catch (stopError) {
    console.error("Fatal shutdown failed", stopError);
  }
  process.exit(1);
}
