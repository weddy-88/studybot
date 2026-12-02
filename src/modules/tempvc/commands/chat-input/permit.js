const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("permit")
  .setDescription("Permit a user or role to join your channel")
  .addMentionableOption((option) =>
    option.setName("target").setDescription("The user or role to permit").setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const target = interaction.options.getMentionable("target", true);
  await app.services.tempVoice.permitMentionable(interaction, room, channel, target, true);
  await responder.reply({
    content: legacyT(interaction, "commands.permit.success", { target: target.toString() }),
    visibility: "private",
  });
});
