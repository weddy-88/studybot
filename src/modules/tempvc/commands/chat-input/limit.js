const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("limit")
  .setDescription("Set a user limit for your voice channel")
  .addIntegerOption((option) =>
    option
      .setName("limit")
      .setDescription("Number of users (0 to remove limit, max 99)")
      .setMinValue(0)
      .setMaxValue(99)
      .setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const limit = interaction.options.getInteger("limit", true);
  await app.services.tempVoice.updateRoom(
    interaction,
    room,
    channel,
    { userLimit: limit },
    "TEMPVC_LIMIT",
  );
  await responder.reply({
    content: legacyT(
      interaction,
      limit === 0 ? "commands.limit.success_removed" : "commands.limit.success",
      {
        limit,
      },
    ),
    visibility: "private",
  });
});
