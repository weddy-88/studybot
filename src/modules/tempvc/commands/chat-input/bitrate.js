const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("bitrate")
  .setDescription("Change the voice bitrate of your channel")
  .addIntegerOption((option) =>
    option.setName("value").setDescription("Bitrate in kbps (e.g. 64, 96, 128)").setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const requestedKbps = interaction.options.getInteger("value", true);
  const updated = await app.services.tempVoice.updateRoom(
    interaction,
    room,
    channel,
    { bitrate: requestedKbps * 1000 },
    "TEMPVC_BITRATE",
  );
  await responder.reply({
    content: legacyT(interaction, "commands.bitrate.success", {
      value: Math.round(updated.bitrate / 1000),
    }),
    visibility: "private",
  });
});
