const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("hide")
  .setDescription("Hide your voice channel from the channel list");
module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  await app.services.tempVoice.updateRoom(
    interaction,
    room,
    channel,
    { hidden: true },
    "TEMPVC_HIDE",
  );
  await responder.reply({
    content: legacyT(interaction, "commands.hide.success"),
    visibility: "private",
  });
});
