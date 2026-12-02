"use strict";
const { PermissionFlagsBits } = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "private_role", action: "confirm" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    if (!interaction.member?.permissions?.has(PermissionFlagsBits.ManageRoles)) {
      await responder.reply({
        content: "ليس لديك صلاحية إدارة الرولات لتنفيذ هذا الإجراء.",
        visibility: "private",
      });
      return;
    }

    const [roleId, userId] = customId.payload.split(":");
    const role =
      interaction.guild.roles.cache.get(roleId) ??
      (await interaction.guild.roles.fetch(roleId).catch(() => null));

    if (!role) {
      await responder.reply({
        content: "الرول المحدد غير موجود في السيرفر حالياً.",
        visibility: "private",
      });
      return;
    }

    await responder.deferUpdate();

    const result = await app.services.roleOwnerships.setOwnership({
      actorId: interaction.user.id,
      guild: interaction.guild,
      role,
      type: "PRIVATE",
      userId,
      bypassBoosterCheck: true,
    });

    if (result.conflict) {
      const user = await app.services.roleOwnerships.resolveUser(userId);
      const { buildOwnershipConflictPayload } = require("../../services/ownership-card.service");
      const payload = await buildOwnershipConflictPayload(
        result.oldRole,
        result.newRole,
        user,
        interaction.guild,
        "PRIVATE",
      );
      await responder.update({
        ...payload,
      });
      return;
    }

    const payload = await app.services.roleOwnerships.buildOwnershipPayloadFor(
      result,
      interaction.guild,
      role,
    );

    await responder.update({
      ...payload,
    });
  },
};
