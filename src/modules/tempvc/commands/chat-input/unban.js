const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("unban")
  .setDescription("Unban a user from joining your voice channel")
  .addUserOption((option) =>
    option.setName("user").setDescription("The user to unban").setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const user = interaction.options.getUser("user", true);
  await interaction.guild.members.fetch(user.id).catch(() => null);
  await app.services.tempVoice.ban(interaction, room, channel, user.id, false);
  await responder.reply({
    content: legacyT(interaction, "commands.unban.success", { user: user.toString() }),
    visibility: "private",
  });
});
