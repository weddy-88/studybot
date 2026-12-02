const { ContainerBuilder, TextDisplayBuilder } = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "ownership_conflict", action: "transfer" },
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
      false,
    );

    const container = new ContainerBuilder()
      .setAccentColor(0x5865f2) // Blue for transfer
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `✅ تم بنجاح نقل الملكية وتسجيل الرول الجديد للعضو <@${record.userId}> (دون حذف الرول القديم من الديسكورد).`,
        ),
      );

    await responder.deferUpdate();
    await responder.update({
      components: [container],
      files: [],
    });
  },
};
