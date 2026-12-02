"use strict";

const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("unlockrole")
    .setDescription("Unlock a premium role and set the maximum number of allowed members")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addRoleOption((option) =>
      option.setName("role").setDescription("The premium role to unlock").setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName("limit")
        .setDescription("Maximum number of members allowed to hold this role")
        .setMinValue(1)
        .setRequired(true),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "configuration",
    module: "community",
    guildOnly: true,
    defaultVisibility: "private",
    cooldownSeconds: 3,
    requiredUserPermissions: [PermissionFlagsBits.ManageRoles],
    requiredBotPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
    tags: ["premium", "unlock", "roles"],
  }),
  async execute({ app, interaction, responder }) {
    await responder.defer("private");

    const role = interaction.options.getRole("role", true);
    const limit = interaction.options.getInteger("limit", true);

    // Call service to unlock role and set limit
    await app.services.roleOwnerships.unlockRole(interaction.guildId, role.id, limit);

    await responder.reply({
      content: `✅ تم إلغاء قفل الرول البريميوم <@&${role.id}> بنجاح وتحديد الحد الأقصى للمشتركين بـ **${limit}** عضو.`,
      visibility: "private",
    });
  },
};
