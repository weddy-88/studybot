const { SlashCommandBuilder } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { legacyT, renderPreview } = require("../../utils/panel");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("panel")
  .setDescription("Manage and customise the global control panel design (Bot Owner only)");
module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    await responder.defer("private");
    const service = app.services.tempVoice;
    const locale = await service.guildLocale(interaction.guildId);
    if (!(await service.isPrivilegedAdmin(interaction))) {
      throw new PermissionError(legacyT(locale, "commands.panel.preview_not_owner"));
    }
    const { embed, rows, files } = await renderPreview(locale, await service.globalPanel());
    await responder.reply({
      content: `${legacyT(locale, "commands.panel.preview_main_title")}\n${legacyT(
        locale,
        "commands.panel.preview_main_desc",
      )}`,
      embeds: [embed],
      components: rows,
      files,
      visibility: "private",
    });
  },
  { defaultVisibility: "private", examples: ["/panel"] },
);
