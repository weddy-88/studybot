const { ChannelType, PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { legacyT } = require("../../utils/panel");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("setup")
  .setDescription("Initialize the TempVoice system in your guild")
  .addChannelOption((option) =>
    option
      .setName("category")
      .setDescription("Category where temporary voice channels will be created")
      .addChannelTypes(ChannelType.GuildCategory)
      .setRequired(true),
  )
  .addStringOption((option) =>
    option.setName("channel_name").setDescription("The name of the Join to Create channel"),
  );

module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      throw new PermissionError(legacyT(interaction, "errors.permission_denied"));
    }
    const category = interaction.options.getChannel("category", true);
    const creatorName = interaction.options.getString("channel_name") || "➕ Join to Create";
    const { creator } = await app.services.tempVoice.setup(interaction.guild, interaction.user, {
      category,
      creatorName,
      defaultRoomName: "{username}'s Room",
      defaultUserLimit: 0,
      defaultBitrate: 64000,
      createTextChannel: false,
    });
    await responder.reply({
      content: legacyT(interaction, "commands.setup.success", {
        category: category.name,
        channel: creator.toString(),
      }),
      visibility: "public",
    });
  },
  {
    requiredUserPermissions: [PermissionFlagsBits.Administrator],
    requiredBotPermissions: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers],
    defaultVisibility: "public",
    examples: ["/setup category:Temp Voice channel_name:➕ Join to Create"],
  },
);
