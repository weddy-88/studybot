const { PermissionFlagsBits } = require("discord.js");
const { commandMetadata } = require("../../../interactions/contracts");
const { buildStatsCardPayload } = require("../services/stats-card.service");

module.exports = {
  kind: "prefix",
  name: "server",
  description: "Generate a concise server overview image.",
  metadata: commandMetadata({
    category: "information",
    module: "community",
    guildOnly: true,
    cooldownSeconds: 10,
    requiredBotPermissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.AttachFiles,
    ],
    defaultVisibility: "public",
    tags: ["server", "stats", "image"],
  }),
  async execute({ app, message }) {
    const payload = await buildStatsCardPayload(message.guild, message.client, {
      auditLogs: app.services.auditLogs,
    });
    return payload;
  },
};
