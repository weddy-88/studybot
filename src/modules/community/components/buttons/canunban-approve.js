const { buildCanUnbanPayload } = require("../../services/unban-card.service");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "canunban", action: "approve" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.scheduledUnbans;
    service.assertCanUseActions(interaction.member);

    const result = await service.approveCanUnbanRequest(customId.payload, interaction.user.id);

    if (result.alreadyDone) {
      await interaction.reply({ content: "هذا الطلب اتقرر بالفعل.", flags: 64 });
      return;
    }

    const state = result.isComplete ? "approved" : "pending";
    const user = await service.resolveUser(result.record.userId);
    const guild = await service.resolveGuild(result.record.guildId);
    const payload = await buildCanUnbanPayload(result.record, user, guild, state, {
      approvalCount: result.approvalCount,
      approverIds: result.record.approvals ?? [],
      disabled: result.isComplete,
    });

    await responder.deferUpdate();
    await responder.update(payload);

    if (!result.isComplete) {
      await interaction.followUp({
        content: `✅ تم تسجيل موافقتك. **${result.approvalCount}/3** موافقات`,
        flags: 64,
      });
    }
  },
};
