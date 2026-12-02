module.exports = {
  kind: "modal",
  route: { module: "community", feature: "canunban", action: "reject" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.scheduledUnbans;
    service.assertCanUseActions(interaction.member);

    const reason = interaction.fields.getTextInputValue("reject_reason");
    const result = await service.rejectCanUnbanRequest(
      customId.payload,
      interaction.user.id,
      reason,
    );

    // Edit the stored canunban notification message to show "rejected" state
    await service
      .editStoredCanUnbanNotification(result.record, "rejected", { rejectionReason: reason })
      .catch(() => null);

    await responder.reply({
      content: `✅ تم تسجيل رفض الطلب بسبب: **${reason.slice(0, 200)}**`,
      visibility: "private",
    });
  },
};
