const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("claim")
  .setDescription("Claim ownership of this voice channel if the owner has left");
module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  await app.services.tempVoice.claim(interaction);
  await responder.reply({
    content: legacyT(interaction, "commands.claim.success"),
    visibility: "public",
  });
});
