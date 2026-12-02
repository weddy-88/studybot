const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("rename")
  .setDescription("Rename your temporary voice channel")
  .addStringOption((option) =>
    option.setName("name").setDescription("New name for your voice channel").setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const name = interaction.options.getString("name", true);
  await app.services.tempVoice.updateRoom(interaction, room, channel, { name }, "TEMPVC_RENAME");
  await responder.reply({
    content: legacyT(interaction, "commands.rename.success", { name }),
    visibility: "private",
  });
});
