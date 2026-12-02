const { UNBAN_EXTENSION_DAYS_INPUT_ID } = require("../../services/scheduled-unban.service");

module.exports = {
  kind: "modal",
  route: { module: "community", feature: "unban", action: "extend" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.scheduledUnbans;
    service.assertCanUseActions(interaction.member);

    const days = interaction.fields.getTextInputValue(UNBAN_EXTENSION_DAYS_INPUT_ID);
    const result = await service.extend(customId.payload, days, interaction.user.id);
    const dueUnix = Math.floor(result.record.dueAt.getTime() / 1000);

    await responder.reply({
      content: `تم تزويد مدة البان \`${result.extraDays} يوم\`. المعاد الجديد: <t:${dueUnix}:F>`,
      visibility: "private",
    });
  },
};
