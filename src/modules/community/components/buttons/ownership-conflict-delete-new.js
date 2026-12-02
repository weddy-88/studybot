const { ContainerBuilder, TextDisplayBuilder } = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "ownership_conflict", action: "delete_new" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.roleOwnerships;
    // Admin only
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const newRoleId = customId.payload;
    await service.deleteNewConflictRole(newRoleId, interaction.guild);

    const container = new ContainerBuilder()
      .setAccentColor(0x7f8c8d) // Gray for cancel
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `❌ تم إلغاء التسجيل بنجاح وحذف الرول الجديد من السيرفر. تم الإبقاء على الرول القديم دون أي تعديل.`,
        ),
      );

    await responder.deferUpdate();
    await responder.update({
      components: [container],
      files: [],
    });
  },
};
