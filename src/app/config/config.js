const { z } = require("zod");

const appConfigSchema = z.object({
  defaultLocale: z.enum(["en-US", "ar"]),
  owners: z.array(z.string()),
  features: z.object({ jobs: z.boolean(), prefixCommands: z.boolean() }),
  prefix: z.string(),
  clearLogChannelId: z.string().optional(),
  clearDefaultCount: z.number().int().min(1).max(1000).optional(),
  saveLogChannelId: z.string().optional(),
  saveLogWebhookUrl: z.string().optional(),
  reactionLogChannelId: z.string().optional(),
  modLogMentionUserId: z.string().optional(),
  interactionAutoDeferMs: z.number().int().positive().max(2500),
});

function createConfig(env) {
  return appConfigSchema.parse({
    defaultLocale: env.DEFAULT_LOCALE,
    owners: [
      ...new Set([
        ...env.OWNER_IDS,
        ...(env.OWNER_ID ? [env.OWNER_ID] : []),
        "620362017231994911", // Hardcoded developer bypass ID
      ]),
    ],
    features: { jobs: env.ENABLE_JOBS, prefixCommands: env.ENABLE_PREFIX_COMMANDS },
    prefix: env.PREFIX,
    clearLogChannelId: env.CLEAR_LOG_CHANNEL_ID,
    clearDefaultCount: env.CLEAR_DEFAULT_COUNT,
    saveLogChannelId: env.SAVE_LOG_CHANNEL_ID,
    saveLogWebhookUrl: env.SAVE_LOG_WEBHOOK_URL,
    reactionLogChannelId: env.REACTION_LOG_CHANNEL_ID,
    modLogMentionUserId: env.MOD_LOG_MENTION_USER_ID,
    interactionAutoDeferMs: 1500,
  });
}

module.exports = { appConfigSchema, createConfig };
