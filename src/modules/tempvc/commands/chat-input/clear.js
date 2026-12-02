const {
  ActionRowBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");
const { buildCustomId } = require("../../../../interactions/custom-id");
const { tempVoiceCommand } = require("../../utils/legacy-commands");
const {
  CLEAR_MODAL_INPUT,
  CLEAR_MODAL_ROUTE,
  CLEAR_MODES,
  encodeClearModalPayload,
  ensureClearBotPermissions,
  ensureClearChannelNotIgnored,
  ensureClearModerator,
  ensureClearTextChannel,
  runClearMessages,
  validateClearInput,
} = require("../../utils/clear-messages");

const MODAL_MODES = new Set(["user", "after"]);

const definition = new SlashCommandBuilder()
  .setName("clear")
  .setDescription("Delete messages from this channel and save an HTML transcript log.")
  .addIntegerOption((option) =>
    option
      .setName("count")
      .setDescription("Number of messages to clear")
      .setMinValue(1)
      .setMaxValue(1000)
      .setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName("mode")
      .setDescription("Which messages should be cleared")
      .addChoices(
        ...CLEAR_MODES.map((mode) => ({
          name: mode,
          value: mode,
        })),
      ),
  );

module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    const count = interaction.options.getInteger("count", true);
    const mode = interaction.options.getString("mode") ?? "all";
    validateClearInput(count, mode);

    if (MODAL_MODES.has(mode)) {
      await ensureClearModerator(app, interaction);
      const channel = ensureClearTextChannel(interaction.channel);
      await ensureClearChannelNotIgnored(app, interaction);
      ensureClearBotPermissions(interaction.guild, channel);
      await interaction.showModal(createClearModal(interaction, mode, count));
      return;
    }

    await responder.defer("private");
    await runClearMessages({ app, interaction, responder, count, mode });
  },
  {
    defaultVisibility: "private",
    requiredUserPermissions: [PermissionFlagsBits.ManageMessages],
    requiredBotPermissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.AttachFiles,
    ],
    examples: ["/clear count:100 mode:all", "/clear count:50 mode:user"],
  },
);

function createClearModal(interaction, mode, count) {
  const isAfter = mode === "after";
  const modal = new ModalBuilder()
    .setCustomId(
      buildCustomId({
        ...CLEAR_MODAL_ROUTE,
        payload: encodeClearModalPayload(mode, count, interaction.user.id),
      }),
    )
    .setTitle(isAfter ? "Clear Messages After" : "Clear User Messages");

  modal.addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId(CLEAR_MODAL_INPUT)
        .setLabel(isAfter ? "Message ID or link" : "User ID or mention")
        .setPlaceholder(isAfter ? "1234567890123456789" : "@user or 1234567890123456789")
        .setStyle(TextInputStyle.Short)
        .setRequired(true),
    ),
  );

  return modal;
}
