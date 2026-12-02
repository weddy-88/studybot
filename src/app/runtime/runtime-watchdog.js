const os = require("node:os");

const RUNTIME_STATE_KEY = "bot-main";
const CLEAN_SHUTDOWN_REASONS = new Set(["SIGINT", "SIGTERM"]);

class RuntimeWatchdog {
  constructor({
    prisma,
    env,
    logger,
    devAlerts,
    now = () => new Date(),
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
  }) {
    this.prisma = prisma;
    this.env = env;
    this.logger = logger;
    this.devAlerts = devAlerts;
    this.now = now;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.interval = null;
    this.instanceId = `${os.hostname()}:${process.pid}:${Date.now().toString(36)}`;
    this.currentState = null;
  }

  get intervalMs() {
    return this.env.RUNTIME_HEARTBEAT_INTERVAL_SECONDS * 1000;
  }

  get offlineAlertMs() {
    return this.env.DEV_ALERT_OFFLINE_AFTER_SECONDS * 1000;
  }

  async start() {
    const now = this.now();
    const previous = await this.readState();
    await this.alertIfRecoveredFromUnexpectedDowntime(previous, now);
    await this.writeState(this.runningState(now));

    this.interval = this.setIntervalFn(() => {
      this.recordHeartbeat().catch((error) => {
        this.logger.warn({ error }, "runtime heartbeat update failed");
      });
    }, this.intervalMs);
    this.interval.unref?.();
  }

  async recordHeartbeat() {
    const now = this.now();
    await this.writeState({
      ...(this.currentState ?? this.runningState(now)),
      status: "running",
      lastSeenAt: now.toISOString(),
      cleanShutdown: false,
    });
  }

  async stop(reason) {
    if (this.interval) {
      this.clearIntervalFn(this.interval);
      this.interval = null;
    }

    const now = this.now();
    await this.writeState({
      ...(this.currentState ?? this.runningState(now)),
      status: "stopped",
      stoppedAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
      stopReason: reason,
      cleanShutdown: CLEAN_SHUTDOWN_REASONS.has(reason),
    });
  }

  async alertIfRecoveredFromUnexpectedDowntime(previous, now) {
    if (!previous || cleanShutdown(previous)) return;

    const lastSeenAt = parseDate(previous.lastSeenAt ?? previous.stoppedAt);
    if (!lastSeenAt) return;

    const downtimeMs = now.getTime() - lastSeenAt.getTime();
    if (downtimeMs < this.offlineAlertMs) return;

    try {
      await this.devAlerts.notifyUnexpectedDowntime({
        downtimeMs,
        lastSeenAt: lastSeenAt.toISOString(),
        previousStatus: previous.status,
        stopReason: previous.stopReason,
        thresholdSeconds: this.env.DEV_ALERT_OFFLINE_AFTER_SECONDS,
        instanceId: previous.instanceId,
      });
    } catch (error) {
      this.logger.warn({ error }, "unexpected downtime alert failed");
    }
  }

  runningState(now) {
    const state = {
      status: "running",
      instanceId: this.instanceId,
      pid: process.pid,
      host: os.hostname(),
      startedAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
      cleanShutdown: false,
    };
    if (process.env.RAILWAY_SERVICE_NAME) state.railwayService = process.env.RAILWAY_SERVICE_NAME;
    if (process.env.RAILWAY_DEPLOYMENT_ID)
      state.railwayDeployment = process.env.RAILWAY_DEPLOYMENT_ID;
    return state;
  }

  async readState() {
    const record = await this.prisma.runtimeState.findUnique({
      where: { key: RUNTIME_STATE_KEY },
    });
    return normalizeState(record?.payload);
  }

  async writeState(payload) {
    this.currentState = payload;
    await this.prisma.runtimeState.upsert({
      where: { key: RUNTIME_STATE_KEY },
      create: { key: RUNTIME_STATE_KEY, payload },
      update: { payload },
    });
  }
}

function cleanShutdown(state) {
  return state.status === "stopped" && state.cleanShutdown === true;
}

function normalizeState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

module.exports = { RuntimeWatchdog };
