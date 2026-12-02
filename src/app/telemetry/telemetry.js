function createTelemetry(logger) {
  return {
    interactionStarted(kind, name) {
      logger.debug({ kind, name }, "interaction started");
    },
    interactionFinished(kind, name, durationMs, ok) {
      logger.info({ kind, name, durationMs, ok }, "interaction finished");
    },
  };
}

module.exports = { createTelemetry };
