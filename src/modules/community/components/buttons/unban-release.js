module.exports = {
  kind: "button",
  route: { module: "community", feature: "unban", action: "release" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.scheduledUnbans;
    service.assertCanUseActions(interaction.member);

    const record = await service.record(customId.payload);
    if (!record) {
      await interaction.reply({ content: "طلب فك البان غير موجود.", flags: 64 });
      return;
    }

    const isPastDue = record.dueAt.getTime() <= Date.now();

    if (isPastDue) {
      // Past due date → 1 approval is enough
      const result = await service.complete(customId.payload, interaction.user.id);
      const state = result.alreadyUnbanned ? "missing" : "completed";
      const payload = await service.buildUnbanPayload(result.record, state, { disabled: true });
      await responder.deferUpdate();
      await responder.update(payload);
    } else {
      // Before due date → accumulate 3 approvals for early release
      const result = await service.addEarlyApproval(customId.payload, interaction.user.id);

      if (result.isComplete) {
        const state = result.alreadyUnbanned ? "missing" : "completed";
        const payload = await service.buildUnbanPayload(result.record, state, { disabled: true });
        await responder.deferUpdate();
        await responder.update(payload);
      } else {
        // Show updated approval count in the message
        const payload = await service.buildUnbanPayload(result.record, "scheduled");
        await responder.deferUpdate();
        await responder.update(payload);
        await interaction.followUp({
          content: `✅ تم تسجيل موافقتك المبكرة. **${result.approvalCount}/3** موافقات للفك المبكر`,
          flags: 64,
        });
      }
    }
  },
};
