const { commandMetadata } = require("../../../interactions/contracts");
const { sendSaveUsageLog } = require("../utils/moderation-logs");
const { normalizeSaveCount, saveChannelTranscript } = require("../utils/save-transcript");

module.exports = {
  kind: "prefix",
  name: "save",
  description: "Save the last 500 channel messages and DM the transcript.",
  allowBare: true,
  metadata: commandMetadata({
    category: "moderation",
    module: "tempvc",
    guildOnly: false,
    cooldownSeconds: 5,
    defaultVisibility: "private",
    tags: ["moderation", "transcript"],
  }),
  async execute({ app, message, args }) {
    const requestedCount = args[0] ? normalizeSaveCount(args[0]) : 500;
    const result = await saveChannelTranscript({
      app,
      channel: message.channel,
      count: requestedCount,
      guild: message.guild,
      user: message.author,
    });
    sendSaveUsageLog({
      app,
      channel: message.channel,
      guild: message.guild,
      requestedCount,
      result,
      source: "save",
      user: message.author,
    }).catch((error) => app.logger.warn({ error }, "failed to send save usage log"));
    if (result.needsAppsCapture) {
      return "في الـ DMs لازم تختار أول رسالة من Right Click > Apps > Save Transcript. بعد كده save هيصدر الرسائل اللي اتجمعت.";
    }
    return `تم إرسال ترانسكريبت آخر ${result.savedCount} رسالة في الخاص.`;
  },
};
