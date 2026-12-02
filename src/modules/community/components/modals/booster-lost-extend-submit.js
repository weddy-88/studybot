module.exports = {
  kind: "modal",
  route: { module: "community", feature: "booster_lost", action: "extend_submit" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.roleOwnerships;
    service.assertCanManage(interaction.member);

    const days = interaction.fields.getTextInputValue("days");
    const reason = interaction.fields.getTextInputValue("reason");

    const updated = await service.extendBoosterLostRole(
      customId.payload,
      days,
      reason,
      interaction.user.id,
    );
    const dueUnix = Math.floor(updated.dueAt.getTime() / 1000);

    await responder.reply({
      content: `✅ تم تزويد مدة الرول بنجاح لـ \`${days} يوم\` حتى: <t:${dueUnix}:F>`,
      visibility: "private",
    });
  },
};
