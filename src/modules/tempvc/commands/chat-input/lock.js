const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("lock")
  .setDescription("Lock your voice channel to prevent new members from joining");
module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  await app.services.tempVoice.updateRoom(
    interaction,
    room,
    channel,
    { locked: true },
    "TEMPVC_LOCK",
  );
  await responder.reply({
    content: legacyT(interaction, "commands.lock.success"),
    visibility: "private",
  });
});
