const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("studychamp")
    .setDescription("Post the study challenge top 10 leaderboard from a CSV file")
    .addAttachmentOption((option) =>
      option.setName("file").setDescription("Study challenge CSV export").setRequired(true),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "community",
    module: "community",
    ownerOnly: true,
    guildOnly: true,
    defaultVisibility: "public",
    requiredBotPermissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.AttachFiles,
    ],
    tags: ["study", "leaderboard", "image"],
  }),
  async execute({ app, interaction, responder }) {
    const attachment = interaction.options.getAttachment("file", true);
    await app.services.studyChamp.createBoard({ interaction, responder, attachment });
  },
};
