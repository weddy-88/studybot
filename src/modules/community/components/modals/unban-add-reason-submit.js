const { buildUnbanNotificationPayload } = require("../../services/unban-card.service");

module.exports = {
  kind: "modal",
  route: { module: "community", feature: "unban", action: "add_reason_submit" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    const recordId = customId.payload;
    const collection = await app.mongo.collection("scheduled_unbans");
    const record = await collection.findOne({ _id: recordId });

    if (!record) {
      await interaction.reply({
        content: "هذا السجل لم يعد موجوداً أو تم حذفه بالفعل.",
        ephemeral: true,
      });
      return;
    }

    const newReason = interaction.fields.getTextInputValue("ban_reason");

    // Acknowledge/Defer update
    await interaction.deferUpdate();

    // Update MongoDB
    await collection.updateOne(
      { _id: recordId },
      {
        $set: {
          reason: newReason,
          updated_at: new Date(),
        },
      },
    );

    // Re-fetch record and build new notification card
    const service = app.services.scheduledUnbans;
    const freshRecord = await service.record(recordId);
    const user = await service.resolveUser(freshRecord.userId);
    const banReason = await service.fetchBanReason(interaction.guild, freshRecord.userId);

    // Determine state
    const isDone = freshRecord.status === "completed" || freshRecord.status === "missing";
    const state = isDone ? freshRecord.status : "scheduled";

    const payload = await buildUnbanNotificationPayload(
      freshRecord,
      user,
      interaction.guild,
      banReason,
      state,
    );

    // Edit message using interaction.editReply
    await interaction.editReply({
      content: payload.content ?? payload.text,
      embeds: payload.embeds,
      components: payload.components,
      files: payload.files,
    });
  },
};
