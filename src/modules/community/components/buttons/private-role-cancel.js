"use strict";
const {
  ContainerBuilder,
  MessageFlags,
  PermissionFlagsBits,
  TextDisplayBuilder,
} = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "private_role", action: "cancel" },
  defaultVisibility: "private",
  async execute({ interaction, customId, responder }) {
    if (!interaction.member?.permissions?.has(PermissionFlagsBits.ManageRoles)) {
      await responder.reply({
        content: "ليس لديك صلاحية إدارة الرولات لتنفيذ هذا الإجراء.",
        visibility: "private",
      });
      return;
    }

    const [, userId] = customId.payload.split(":");

    const container = new ContainerBuilder()
      .setAccentColor(0x7f8c8d)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `❌ تم إلغاء عملية تسجيل الرول الخاص (Private Role) للعضو <@${userId}> بنجاح.`,
        ),
      );

    await responder.deferUpdate();
    await responder.update({
      components: [container],
      files: [],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
