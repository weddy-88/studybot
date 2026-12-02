module.exports = {
  kind: "button",
  route: { module: "community", feature: "unban", action: "add_reason" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    const service = app.services.scheduledUnbans;
    service.assertCanUseActions(interaction.member);

    const record = await service.record(customId.payload);
    if (!record) {
      await interaction.reply({ content: "طلب فك البان غير موجود.", ephemeral: true });
      return;
    }

    await interaction.showModal(service.addReasonModal(record.id));
  },
};
