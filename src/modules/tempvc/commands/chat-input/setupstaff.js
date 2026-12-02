const {
  ActionRowBuilder,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { BOT_EMOJIS, SELECT_MENUS, legacyT } = require("../../utils/panel");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("setupstaff")
  .setDescription("Configure privileged owners and staff roles");
module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    const service = app.services.tempVoice;
    if (!service.isConfiguredBotOwner(interaction.user.id)) {
      throw new PermissionError(legacyT(interaction, "errors.permission_denied"));
    }
    const row = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(SELECT_MENUS.STAFF_SETUP)
        .setPlaceholder(legacyT(interaction, "commands.setupstaff.placeholder"))
        .addOptions(
          new StringSelectMenuOptionBuilder()
            .setLabel(legacyT(interaction, "commands.setupstaff.owners_label"))
            .setDescription(legacyT(interaction, "commands.setupstaff.owners_desc"))
            .setValue("owners")
            .setEmoji(BOT_EMOJIS.claim),
          new StringSelectMenuOptionBuilder()
            .setLabel(legacyT(interaction, "commands.setupstaff.staff_roles_label"))
            .setDescription(legacyT(interaction, "commands.setupstaff.staff_roles_desc"))
            .setValue("staffRoles")
            .setEmoji(BOT_EMOJIS.privacy),
        ),
    );
    await responder.reply({
      content: legacyT(interaction, "commands.setupstaff.content"),
      components: [row],
      visibility: "private",
    });
  },
  { defaultVisibility: "private", examples: ["/setupstaff"] },
);
