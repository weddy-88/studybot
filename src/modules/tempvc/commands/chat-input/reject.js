const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("reject")
  .setDescription("Reject a user or role and prevent them from joining")
  .addMentionableOption((option) =>
    option.setName("target").setDescription("The user or role to reject").setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const target = interaction.options.getMentionable("target", true);
  await app.services.tempVoice.permitMentionable(interaction, room, channel, target, false);
  await responder.reply({
    content: legacyT(interaction, "commands.reject.success", { target: target.toString() }),
    visibility: "private",
  });
});
