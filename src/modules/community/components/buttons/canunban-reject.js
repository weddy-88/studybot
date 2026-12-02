module.exports = {
  kind: "button",
  route: { module: "community", feature: "canunban", action: "reject" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    const service = app.services.scheduledUnbans;
    service.assertCanUseActions(interaction.member);

    // Show a modal to collect the rejection reason
    const modal = service.canUnbanRejectModal(customId.payload);
    await interaction.showModal(modal);
  },
};
