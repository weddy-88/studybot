const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");
const { STAFF_PROFILES, buildStaffCardPayload } = require("../../services/staff-card.service");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("staff")
    .setDescription("Generate a premium staff board image and HTML file")
    .addStringOption((option) =>
      option
        .setName("mode")
        .setDescription("Staff mode to render")
        .setRequired(true)
        .addChoices(
          ...STAFF_PROFILES.map((profile) => ({ name: profile.label, value: profile.value })),
        ),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "information",
    module: "community",
    guildOnly: true,
    defaultVisibility: "public",
    cooldownSeconds: 10,
    requiredBotPermissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.AttachFiles,
    ],
    tags: ["staff", "roles", "image", "html"],
  }),
  async execute({ app, interaction, responder }) {
    const mode = interaction.options.getString("mode", true);
    const roleConfig = await app.services.communityStaffRoles?.config(interaction.guildId);
    const rosterConfig = await app.services.communityStaffRoles?.rosterConfig(interaction.guildId);
    const payload = await buildStaffCardPayload(interaction.guild, mode, roleConfig, rosterConfig);
    await responder.reply({ ...payload, visibility: "public" });
  },
};
