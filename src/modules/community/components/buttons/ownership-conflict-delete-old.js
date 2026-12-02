const { ContainerBuilder, TextDisplayBuilder } = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "ownership_conflict", action: "delete_old" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.roleOwnerships;
    // Admin only
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const [oldRoleId, newRoleId] = customId.payload.split(":");
    const record = await service.deleteOldConflictRole(
      oldRoleId,
      newRoleId,
      interaction.user.id,
      interaction.guild,
    );

    const container = new ContainerBuilder()
      .setAccentColor(0x57f287)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `✅ تم بنجاح حذف الرول القديم وتثبيت وتسجيل ملكية الرول الجديد للعضو <@${record.userId}>.`,
        ),
      );

    await responder.deferUpdate();
    await responder.update({
      components: [container],
      files: [],
    });
  },
};
