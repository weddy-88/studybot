const { SlashCommandBuilder } = require("discord.js");
const { legacyT } = require("../../utils/panel");
const { managedRoom, tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("transfer")
  .setDescription("Transfer ownership of your channel to another user")
  .addUserOption((option) =>
    option.setName("user").setDescription("The user to transfer ownership to").setRequired(true),
  );

module.exports = tempVoiceCommand(definition, async ({ app, interaction, responder }) => {
  const { room, channel } = await managedRoom(app, interaction);
  const user = interaction.options.getUser("user", true);
  await interaction.guild.members.fetch(user.id).catch(() => null);
  await app.services.tempVoice.transfer(interaction, room, channel, user.id);
  await responder.reply({
    content: legacyT(interaction, "commands.transfer.success", { user: user.toString() }),
    visibility: "public",
  });
});
