const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");
const { legacyT } = require("../../../tempvc/utils/panel");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("change")
    .setDescription("Change bot preferences")
    .addStringOption((option) =>
      option
        .setName("language")
        .setDescription("Set your preferred language for the bot")
        .addChoices({ name: "English", value: "en" }, { name: "العربية (Arabic)", value: "ar" })
        .setRequired(true),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "preferences",
    module: "community",
    guildOnly: true,
    requiredUserPermissions: [PermissionFlagsBits.ManageGuild],
    defaultVisibility: "private",
    tags: ["language", "tempvoice"],
  }),
  async execute({ app, interaction, responder }) {
    const selectedLang = interaction.options.getString("language", true);
    const locale = selectedLang === "ar" ? "ar" : "en-US";
    await app.services.guildSettings.update(interaction.guildId, {
      locale,
    });
    await app.services.tempVoice?.refreshAllPanels?.();
    await responder.reply({
      content: legacyT(locale, "commands.change.success", {
        lang: selectedLang === "ar" ? "العربية" : "English",
      }),
      visibility: "private",
    });
  },
};
