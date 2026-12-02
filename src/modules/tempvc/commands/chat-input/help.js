const { SlashCommandBuilder } = require("discord.js");
const { buildHelpPayload, resolveHelpDeveloper } = require("../../utils/help-card");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("help")
  .setDescription("Display interactive guide and information for TempVoice room management");
module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    const developer = await resolveHelpDeveloper(app, interaction.client);
    const payload = await buildHelpPayload({
      client: interaction.client,
      developer,
      page: "overview",
    });
    await responder.reply({ ...payload, visibility: "private" });
  },
  { defaultVisibility: "private", examples: ["/help"] },
);
