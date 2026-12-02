const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");
const { ROLE_OWNERSHIP_TYPES } = require("../../services/role-ownership.service");

const TYPE_CHOICES = [
  { name: "premium role", value: ROLE_OWNERSHIP_TYPES.PREMIUM },
  { name: "private role", value: ROLE_OWNERSHIP_TYPES.PRIVATE },
];

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("set")
    .setDescription("Register the owner of a premium/private custom role")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addUserOption((option) =>
      option.setName("user").setDescription("Owner user").setRequired(true),
    )
    .addRoleOption((option) =>
      option.setName("role").setDescription("Custom role to register").setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("type")
        .setDescription("Role type")
        .setRequired(true)
        .addChoices(...TYPE_CHOICES),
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
    tags: ["premium", "private", "roles"],
  }),
  async execute({ app, interaction, responder }) {
    const targetUser = interaction.options.getUser("user", false) ?? interaction.options.getMember("user")?.user;
    if (!targetUser) throw new DomainRuleError("يجب تحديد العضو.");
    const userId = targetUser.id;

    const rawRole = interaction.options.getRole("role", false);
    if (!rawRole) throw new DomainRuleError("يجب تحديد الرول.");
    const role =
      interaction.guild.roles.cache.get(rawRole.id) ??
      (await interaction.guild.roles.fetch(rawRole.id).catch(() => rawRole));

    const type = interaction.options.getString("type", false);
    if (!type) throw new DomainRuleError("يجب اختيار نوع الرول (premium role أو private role).");

    const result = await app.services.roleOwnerships.setOwnership({
      actorId: interaction.user.id,
      guild: interaction.guild,
      role,
      type,
      userId,
    });

    if (result?.needsBoosterConfirmation) {
      const {
        buildPrivateRoleBoosterConfirmationPayload,
      } = require("../../services/ownership-card.service");
      const payload = buildPrivateRoleBoosterConfirmationPayload({
        guild: interaction.guild,
        role,
        targetUser,
      });
      await responder.reply({
        ...payload,
        visibility: "private",
      });
      return;
    }

    if (result?.conflict) {
      const user = await app.services.roleOwnerships.resolveUser(userId);
      const { buildOwnershipConflictPayload } = require("../../services/ownership-card.service");
      const payload = await buildOwnershipConflictPayload(
        result.oldRole,
        result.newRole,
        user,
        interaction.guild,
        type,
      );
      await responder.reply({
        ...payload,
        visibility: "private",
      });
      return;
    }

    const payload = await app.services.roleOwnerships.buildOwnershipPayloadFor(
      result,
      interaction.guild,
      role,
    );

    await responder.reply({
      ...payload,
      visibility: "private",
    });
  },
};
