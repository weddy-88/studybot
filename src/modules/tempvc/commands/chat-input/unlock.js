const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("unlock")
  .setDescription("Unlock your voice channel to allow anyone to join");
module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  await app.services.tempVoice.updateRoom(
    interaction,
    room,
    channel,
    { locked: false },
    "TEMPVC_UNLOCK",
  );
  await responder.reply({
    content: legacyT(interaction, "commands.unlock.success"),
    visibility: "private",
  });
});
