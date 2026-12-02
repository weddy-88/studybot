const { z } = require("zod");

const booleanFromString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");
const enabledBooleanFromString = z
  .enum(["true", "false"])
  .default("true")
  .transform((value) => value === "true");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DISCORD_TOKEN: z.string().min(1),
  DISCORD_CLIENT_ID: z.string().regex(/^\d+$/),
  DISCORD_TEST_GUILD_ID: z.string().regex(/^\d+$/).optional(),
  DATABASE_URL: z.string().url().refine(hasMongoDatabaseName, {
    message:
      "MongoDB URLs must include a database name, for example mongodb+srv://user:pass@cluster.mongodb.net/tempvoice?retryWrites=true&w=majority",
  }),
  DEFAULT_LOCALE: z.enum(["en-US", "ar"]).default("en-US"),
  OWNER_IDS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().regex(/^\d+$/))),
  OWNER_ID: z.string().regex(/^\d+$/).optional(),
  ENABLE_JOBS: booleanFromString,
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  ENABLE_PREFIX_COMMANDS: booleanFromString,
  PREFIX: z.string().min(1).max(5).default("!"),
  CLEAR_LOG_CHANNEL_ID: z.string().regex(/^\d+$/).optional(),
  CLEAR_DEFAULT_COUNT: z.coerce.number().int().min(1).max(1000).optional(),
  SAVE_LOG_CHANNEL_ID: z.string().regex(/^\d+$/).optional(),
  SAVE_LOG_WEBHOOK_URL: z.string().url().optional(),
  REACTION_LOG_CHANNEL_ID: z.string().regex(/^\d+$/).optional(),
  MOD_LOG_MENTION_USER_ID: z.string().regex(/^\d+$/).optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  LOG_FILE_ENABLED: enabledBooleanFromString,
  LOG_FILE_DIR: z.string().min(1).default("logs/temp"),
  LOG_FILE_RETENTION_DAYS: z.coerce.number().int().min(1).default(7),
  TEMPVC_CLEANUP_INTERVAL_SECONDS: z.coerce.number().int().min(30).default(300),
  DEV_ALERT_ENABLED: booleanFromString,
  DEV_ALERT_USER_ID: z.string().regex(/^\d+$/).optional(),
  DEV_ALERT_CHANNEL_ID: z.string().regex(/^\d+$/).optional(),
  DEV_ALERT_WEBHOOK_URL: z.string().url().optional(),
  DEV_ALERT_OFFLINE_AFTER_SECONDS: z.coerce.number().int().min(60).default(180),
  RUNTIME_HEARTBEAT_INTERVAL_SECONDS: z.coerce.number().int().min(30).default(60),
  TAG_REWARD_ENABLED: booleanFromString,
  TAG_REWARD_GUILD_ID: z.string().regex(/^\d+$/).optional(),
  TAG_REWARD_ROLE_ID: z.string().regex(/^\d+$/).optional(),
  TAG_REWARD_LOG_CHANNEL_ID: z.string().regex(/^\d+$/).optional(),
  TAG_REWARD_SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(1).default(10),
});

function loadEnv(source = process.env) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${details}`);
  }
  return result.data;
}

function hasMongoDatabaseName(value) {
  if (!value.startsWith("mongodb://") && !value.startsWith("mongodb+srv://")) return true;
  const withoutQuery = value.split(/[?#]/, 1)[0];
  const pathStart = withoutQuery.indexOf("/", withoutQuery.indexOf("://") + 3);
  if (pathStart === -1) return false;
  const database = withoutQuery.slice(pathStart + 1).trim();
  return database.length > 0;
}

module.exports = { envSchema, loadEnv };
