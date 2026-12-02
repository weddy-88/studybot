const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("show")
  .setDescription("Show your voice channel on the channel list");
module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  await app.services.tempVoice.updateRoom(
    interaction,
    room,
    channel,
    { hidden: false },
    "TEMPVC_SHOW",
  );
  await responder.reply({
    content: legacyT(interaction, "commands.show.success"),
    visibility: "private",
  });
});
