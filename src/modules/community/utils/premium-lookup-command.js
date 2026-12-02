const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../interactions/contracts");
const { buildLookupPayload } = require("../services/ownership-card.service");

function createPremiumLookupCommand(name = "premium") {
  return {
    kind: "chat-input",
    definition: new SlashCommandBuilder()
      .setName(name)
      .setDescription("Look up the owner and metadata for a premium/private role")
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
      .addRoleOption((option) =>
        option.setName("role").setDescription("Role to inspect").setRequired(true),
      )
      .toJSON(),
    metadata: commandMetadata({
      category: "information",
      module: "community",
      guildOnly: true,
      defaultVisibility: "private",
      cooldownSeconds: 3,
      requiredUserPermissions: [PermissionFlagsBits.ManageRoles],
      requiredBotPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      tags: ["premium", "private", "roles"],
    }),
    async execute({ app, interaction, responder }) {
      const role = interaction.options.getRole("role", true);
      await interaction.guild.members.fetch().catch(() => null);
      const members = [...role.members.values()];
      const record = await app.services.roleOwnerships.roleOwnership(interaction.guildId, role.id);
      const user = record ? await app.services.roleOwnerships.resolveUser(record.userId) : null;
      const payload = await buildLookupPayload(record, user, interaction.guild, role, members);
      await responder.reply({
        ...payload,
        visibility: "private",
      });
    },
  };
}

module.exports = { createPremiumLookupCommand };
