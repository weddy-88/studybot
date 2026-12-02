const { SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");
const { buildStatsCardPayload } = require("../../services/stats-card.service");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("stats")
    .setDescription("Generate a premium server stats image")
    .toJSON(),
  metadata: commandMetadata({
    category: "information",
    module: "community",
    guildOnly: true,
    defaultVisibility: "public",
    cooldownSeconds: 10,
    tags: ["server", "stats", "image"],
  }),
  async execute({ app, interaction, responder }) {
    const payload = await buildStatsCardPayload(interaction.guild, interaction.client, {
      auditLogs: app.services.auditLogs,
    });
    await responder.reply({
      ...payload,
      visibility: "public",
    });
  },
};
