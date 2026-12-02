const {
  ApplicationIntegrationType,
  InteractionContextType,
  PermissionFlagsBits,
  SlashCommandBuilder,
} = require("discord.js");
const { sendSaveUsageLog } = require("../../utils/moderation-logs");
const { saveChannelTranscript } = require("../../utils/save-transcript");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("save")
  .setDescription("Save recent messages from this channel and DM you the transcript.")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .setContexts(InteractionContextType.Guild)
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
  .addIntegerOption((option) =>
    option
      .setName("count")
      .setDescription("Number of messages to save")
      .setMinValue(1)
      .setMaxValue(5000)
      .setRequired(false),
  );

module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    try {
      await responder.defer("private");
    } catch (error) {
      app.logger.warn(
        { error, interactionId: interaction.id },
        "defer failed in save slash command",
      );
    }

    const count = interaction.options.getInteger("count") ?? 5000;
    const result = await saveChannelTranscript({
      app,
      channel: interaction.channel,
      count,
      guild: interaction.guild,
      user: interaction.user,
    });
    sendSaveUsageLog({
      app,
      channel: interaction.channel,
      guild: interaction.guild,
      requestedCount: count,
      result,
      source: "/save",
      user: interaction.user,
    }).catch((error) => app.logger.warn({ error }, "failed to send save usage log"));

    if (result.needsAppsCapture) {
      try {
        await responder.reply({
          content:
            "في الـ DMs لازم تختار أول رسالة من Right Click > Apps > Save Transcript. بعد كده /save هيصدر الرسائل اللي اتجمعت.",
          visibility: "private",
        });
      } catch (error) {
        app.logger.error({ error }, "Failed to send save transcript apps capture instructions");
      }
      return;
    }

    try {
      await responder.reply({
        content: `تم حفظ وإرسال ${result.savedCount} رسالة من الخاص.`,
        visibility: "private",
      });
    } catch (error) {
      app.logger.error({ error }, "Failed to send save transcript success message");
    }
  },
  {
    defaultVisibility: "private",
    guildOnly: true,
    requiredUserPermissions: [PermissionFlagsBits.Administrator],
    examples: ["/save", "/save count:100"],
  },
);
