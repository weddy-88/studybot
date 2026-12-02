const ALERT_COOLDOWN_MS = 15_000;
const ALERT_TIMEOUT_MS = 4_500;
const MAX_FIELD_VALUE_LENGTH = 900;
const MAX_DESCRIPTION_LENGTH = 1_500;
const WEBHOOK_TOKEN_PATTERN = /(\/api\/webhooks\/\d+\/)[^/\s]+/g;

const COLORS = Object.freeze({
  info: 0x57f287,
  warn: 0xfee75c,
  error: 0xed4245,
});

class DevAlertService {
  constructor({ client, env, logger }) {
    this.client = client;
    this.env = env;
    this.logger = logger;
    this.lastAlerts = new Map();
  }

  get enabled() {
    return Boolean(this.env.DEV_ALERT_ENABLED);
  }

  async notifyStartup() {
    return this.send({
      key: "startup",
      level: "info",
      title: "Bot restarted",
      description: "The bot is online again after a startup or restart.",
      fields: runtimeFields(),
      mentionDeveloper: false,
      throttle: false,
    });
  }

  async notifyShutdown(reason) {
    return this.send({
      key: `shutdown:${reason}`,
      level: "warn",
      title: "Bot shutting down",
      description: `The process received ${reason}. Railway or the host may be stopping/restarting it.`,
      fields: runtimeFields(),
      mentionDeveloper: true,
      throttle: false,
    });
  }

  async notifyFatal(error, origin = "runtime") {
    return this.send({
      key: `fatal:${origin}`,
      level: "error",
      title: "Bot fatal error",
      description:
        "A fatal runtime error was captured. The process will stop so the host can restart it.",
      fields: [{ name: "Origin", value: origin }, ...errorFields(error), ...runtimeFields()],
      mentionDeveloper: true,
      throttle: false,
    });
  }

  async notifyStartupFailure(error) {
    const sent = await this.send({
      key: "startup-failure",
      level: "error",
      title: "Bot startup failed",
      description: "The bot failed during startup before it could run normally.",
      fields: [...errorFields(error), ...runtimeFields()],
      mentionDeveloper: true,
      throttle: false,
    });
    markAlertSent(error);
    return sent;
  }

  async notifyUnexpectedDowntime(details = {}) {
    return this.send({
      key: `unexpected-downtime:${details.lastSeenAt || "unknown"}`,
      level: "warn",
      title: "Bot recovered after unexpected downtime",
      description: "The bot stopped updating its runtime heartbeat and has just started again.",
      fields: [
        details.lastSeenAt ? { name: "Last heartbeat", value: details.lastSeenAt } : null,
        { name: "Estimated downtime", value: formatDuration(details.downtimeMs), inline: true },
        details.previousStatus
          ? { name: "Previous status", value: details.previousStatus, inline: true }
          : null,
        details.stopReason
          ? { name: "Stop reason", value: details.stopReason, inline: true }
          : null,
        details.thresholdSeconds
          ? { name: "Alert threshold", value: `${details.thresholdSeconds}s`, inline: true }
          : null,
        details.instanceId ? { name: "Previous instance", value: details.instanceId } : null,
        ...runtimeFields(),
      ].filter(Boolean),
      mentionDeveloper: true,
      throttle: false,
    });
  }

  async notifyError(error, context = {}) {
    return this.send({
      key: `error:${context.source || "unknown"}`,
      level: "error",
      title: context.title || "Bot error",
      description: context.description || "An application error was reported.",
      fields: [...contextFields(context), ...errorFields(error), ...runtimeFields()],
      mentionDeveloper: true,
      throttle: true,
    });
  }

  async send(alert) {
    if (!this.enabled) return false;
    if (alert.throttle !== false && this.throttled(alert.key)) return false;

    const payload = this.payload(alert);
    const tasks = [];
    tasks.push(this.sendDm(payload));
    tasks.push(this.sendRoom(payload, alert.mentionDeveloper));
    const results = await withTimeout(Promise.allSettled(tasks), ALERT_TIMEOUT_MS);
    if (!results) {
      this.logger.warn({ key: alert.key }, "dev alert timed out");
      return false;
    }
    return results.some((result) => result.status === "fulfilled" && result.value === true);
  }

  throttled(key) {
    const now = Date.now();
    const previous = this.lastAlerts.get(key) ?? 0;
    if (now - previous < ALERT_COOLDOWN_MS) return true;
    this.lastAlerts.set(key, now);
    return false;
  }

  payload(alert) {
    return {
      embeds: [
        {
          title: alert.title,
          description: truncate(clean(alert.description), MAX_DESCRIPTION_LENGTH),
          color: COLORS[alert.level] ?? COLORS.warn,
          fields: alert.fields
            .filter(
              (field) => field.value !== undefined && field.value !== null && field.value !== "",
            )
            .slice(0, 12)
            .map((field) => ({
              name: truncate(clean(field.name), 256),
              value: truncate(clean(field.value), MAX_FIELD_VALUE_LENGTH),
              inline: Boolean(field.inline),
            })),
          timestamp: new Date().toISOString(),
          footer: { text: `pid:${process.pid}` },
        },
      ],
    };
  }

  async sendDm(payload) {
    if (!this.env.DEV_ALERT_USER_ID || !this.client?.isReady?.()) return false;
    try {
      const user = await this.client.users.fetch(this.env.DEV_ALERT_USER_ID);
      await user.send(payload);
      return true;
    } catch (error) {
      this.logger.warn({ error }, "could not send dev alert DM");
      return false;
    }
  }

  async sendRoom(payload, mentionDeveloper) {
    const content =
      mentionDeveloper && this.env.DEV_ALERT_USER_ID ? `<@${this.env.DEV_ALERT_USER_ID}>` : "";

    if (this.env.DEV_ALERT_CHANNEL_ID && this.client?.isReady?.()) {
      try {
        const channel =
          this.client.channels.cache.get(this.env.DEV_ALERT_CHANNEL_ID) ??
          (await this.client.channels.fetch(this.env.DEV_ALERT_CHANNEL_ID));
        if (channel?.send) {
          await channel.send({
            ...payload,
            content,
            allowedMentions: allowedMentions(this.env.DEV_ALERT_USER_ID, mentionDeveloper),
          });
          return true;
        }
      } catch (error) {
        this.logger.warn({ error }, "could not send dev alert channel message");
      }
    }

    return this.sendWebhook(payload, content, mentionDeveloper);
  }

  async sendWebhook(payload, content, mentionDeveloper) {
    if (!this.env.DEV_ALERT_WEBHOOK_URL) return false;
    try {
      const response = await fetch(this.env.DEV_ALERT_WEBHOOK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...payload,
          content,
          allowed_mentions: allowedMentions(this.env.DEV_ALERT_USER_ID, mentionDeveloper),
        }),
      });
      if (!response.ok) throw new Error(`Discord webhook returned HTTP ${response.status}`);
      return true;
    } catch (error) {
      this.logger.warn({ error }, "could not send dev alert webhook");
      return false;
    }
  }
}

async function sendEmergencyStartupFailureAlert(error, env = process.env) {
  if (alertWasSent(error) || !env.DEV_ALERT_WEBHOOK_URL) return false;
  const payload = {
    embeds: [
      {
        title: "Bot startup failed",
        description: "The bot failed before the alert service was fully initialized.",
        color: COLORS.error,
        fields: [...errorFields(error), ...runtimeFields()].slice(0, 12),
        timestamp: new Date().toISOString(),
        footer: { text: `pid:${process.pid}` },
      },
    ],
    content: env.DEV_ALERT_USER_ID ? `<@${env.DEV_ALERT_USER_ID}>` : "",
    allowed_mentions: allowedMentions(env.DEV_ALERT_USER_ID, true),
  };
  try {
    const response = await fetch(env.DEV_ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function allowedMentions(userId, enabled) {
  return enabled && userId ? { users: [userId] } : { parse: [] };
}

function contextFields(context) {
  // userId is an internal duplicate of the user field — skip it in the embed
  const SKIP_KEYS = new Set(["title", "description", "userId"]);
  // These fields are long (e.g. channel jump links) — render them full-width
  const FULL_WIDTH_KEYS = new Set(["user", "channel"]);
  return Object.entries(context)
    .filter(([key]) => !SKIP_KEYS.has(key))
    .map(([name, value]) => ({
      name,
      value: formatValue(value),
      inline: !FULL_WIDTH_KEYS.has(name),
    }));
}

function errorFields(error) {
  const normalized = normalizeError(error);
  return [
    { name: "Error", value: normalized.message },
    normalized.name ? { name: "Name", value: normalized.name, inline: true } : null,
    normalized.code ? { name: "Code", value: normalized.code, inline: true } : null,
    normalized.stack ? { name: "Stack", value: normalized.stack } : null,
  ].filter(Boolean);
}

function normalizeError(error) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      code: error.code,
      stack: error.stack?.split("\n").slice(0, 6).join("\n"),
    };
  }
  return { message: formatValue(error) };
}

function runtimeFields() {
  return [
    { name: "Node", value: process.version, inline: true },
    { name: "Environment", value: process.env.NODE_ENV || "unknown", inline: true },
    process.env.RAILWAY_SERVICE_NAME
      ? { name: "Railway service", value: process.env.RAILWAY_SERVICE_NAME, inline: true }
      : null,
    process.env.RAILWAY_DEPLOYMENT_ID
      ? { name: "Railway deployment", value: process.env.RAILWAY_DEPLOYMENT_ID, inline: true }
      : null,
  ].filter(Boolean);
}

function formatValue(value) {
  if (value instanceof Error) return value.message;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function clean(value) {
  return String(value).replace(WEBHOOK_TOKEN_PATTERN, "$1[REDACTED]");
}

function truncate(value, length) {
  return value.length > length ? `${value.slice(0, length - 3)}...` : value;
}

function formatDuration(ms = 0) {
  const totalSeconds = Math.max(0, Math.round(Number(ms) / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [
    days ? `${days}d` : null,
    hours ? `${hours}h` : null,
    minutes ? `${minutes}m` : null,
    seconds || (!days && !hours && !minutes) ? `${seconds}s` : null,
  ].filter(Boolean);
  return parts.slice(0, 3).join(" ");
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), ms);
      timer.unref?.();
    }),
  ]);
}

function markAlertSent(error) {
  if (error && typeof error === "object") {
    Object.defineProperty(error, "__devAlertSent", { value: true, configurable: true });
  }
}

function alertWasSent(error) {
  return Boolean(error && typeof error === "object" && error.__devAlertSent);
}

module.exports = {
  DevAlertService,
  alertWasSent,
  sendEmergencyStartupFailureAlert,
};
