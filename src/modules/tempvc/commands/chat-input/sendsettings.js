const { ChannelType, SlashCommandBuilder } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { legacyT } = require("../../utils/panel");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("sendsettings")
  .setDescription("Send the main control panel to a selected channel.")
  .addChannelOption((option) =>
    option
      .setName("channel")
      .setDescription("Select the channel where the main panel will be sent.")
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setRequired(true),
  );

module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    const service = app.services.tempVoice;
    if (!(await service.isPrivilegedAdmin(interaction))) {
      throw new PermissionError("❌ This command is available to owners only.");
    }
    const target = interaction.options.getChannel("channel", true);
    const channel =
      interaction.guild.channels.cache.get(target.id) ??
      (await interaction.guild.channels.fetch(target.id));
    if (!channel?.isTextBased())
      throw new PermissionError(legacyT(interaction, "commands.sendsettings.invalid_channel"));
    await service.sendMasterPanel(channel, interaction.user.id);
    await responder.reply({
      content: legacyT(interaction, "commands.sendsettings.success", {
        channel: channel.toString(),
      }),
      visibility: "private",
    });
  },
  { defaultVisibility: "private", examples: ["/sendsettings channel:#settings"] },
);
