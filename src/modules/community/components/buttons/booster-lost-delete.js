module.exports = {
  kind: "button",
  route: { module: "community", feature: "booster_lost", action: "delete" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.roleOwnerships;
    service.assertCanManage(interaction.member);

    const result = await service.voteDeleteBoosterLostRole(customId.payload, interaction.user.id);

    await responder.deferUpdate();

    if (result.deleted) {
      await interaction.followUp({
        content: `🗑️ تم تأكيد مسح الرول وحذفه من السيرفر بنجاح بواسطة الإدارة.`,
        flags: 64,
      });
    } else {
      await interaction.followUp({
        content: `✅ تم تسجيل موافقتك على مسح الرول. **${result.approvalCount}/2** موافقات`,
        flags: 64,
      });
    }
  },
};
