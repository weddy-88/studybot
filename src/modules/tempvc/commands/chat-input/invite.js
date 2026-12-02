const { SlashCommandBuilder } = require("discord.js");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("invite")
  .setDescription("Invite a user to join your private room")
  .addUserOption((option) =>
    option.setName("user").setDescription("User to invite").setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const user = interaction.options.getUser("user", true);
  await interaction.guild.members.fetch(user.id).catch(() => null);
  const result = await app.services.tempVoice.invite(interaction, room, channel, user.id);
  await responder.reply({
    content: app.services.tempVoice.inviteFeedback(interaction, user, result),
    visibility: "private",
  });
});
