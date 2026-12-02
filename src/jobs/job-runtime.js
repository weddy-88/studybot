const { Queue, Worker } = require("bullmq");

const JOB_NAMES = Object.freeze({
  cleanup: "maintenance-cleanup",
  reminder: "send-reminder",
  auditSync: "sync-audit-events",
});

function createDisabledJobRuntime(logger) {
  return {
    enabled: false,
    enqueue(name) {
      logger.debug({ name }, "job ignored because jobs are disabled");
      return Promise.resolve();
    },
    scheduleMaintenance: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
}

function createJobRuntime(redisUrl, logger) {
  const parsed = new URL(redisUrl);
  const connection = {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    ...(parsed.username ? { username: decodeURIComponent(parsed.username) } : {}),
    ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
    ...(parsed.protocol === "rediss:" ? { tls: {} } : {}),
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  };
  const queue = new Queue("discord-handler", {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: 500,
      removeOnFail: 1000,
    },
  });
  queue.on("error", (error) => {
    logger.warn({ error: error.message }, "BullMQ queue connection warning");
  });
  const worker = new Worker(
    "discord-handler",
    async (job) => {
      switch (job.name) {
        case JOB_NAMES.cleanup:
          logger.info("maintenance cleanup example processed");
          break;
        case JOB_NAMES.reminder:
          logger.info({ reminder: job.data }, "reminder example processed");
          break;
        case JOB_NAMES.auditSync:
          logger.info({ auditEvent: job.data }, "audit sync example processed");
          break;
        default:
          throw new Error(`Unknown job: ${job.name}`);
      }
      await job.updateProgress(100);
    },
    { connection },
  );
  worker.on("failed", (job, error) => {
    logger.error({ error, jobId: job?.id, jobName: job?.name }, "job failed");
  });
  worker.on("error", (error) => {
    logger.warn({ error: error.message }, "BullMQ worker connection warning");
  });

  return {
    enabled: true,
    async enqueue(name, payload, options) {
      await queue.add(name, payload, options);
    },
    async scheduleMaintenance() {
      await queue.upsertJobScheduler(
        "daily-maintenance",
        { pattern: "0 3 * * *" },
        { name: JOB_NAMES.cleanup, data: {} },
      );
    },
    async close() {
      await worker.close();
      await queue.close();
    },
  };
}

module.exports = { JOB_NAMES, createDisabledJobRuntime, createJobRuntime };
