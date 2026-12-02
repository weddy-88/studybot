const { buildUnbanNotificationPayload } = require("../../services/unban-card.service");

module.exports = {
  kind: "modal",
  route: { module: "community", feature: "setunban_pending", action: "submit" },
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

    const durationText = interaction.fields.getTextInputValue("duration_input");

    // Require parsing logic from message-create event
    const messageCreateModule = require("../../events/message-create");
    const parsed = messageCreateModule.parseStandaloneDuration(durationText);

    if (!parsed) {
      await interaction.reply({
        content: `❌ المدة التي قمت بإدخالها غير صالحة: \`${durationText}\`.\nيرجى كتابة مدة صحيحة مثل: (يوم، 3 أيام، اسبوع، شهر، دائم، 14d).`,
        ephemeral: true,
      });
      return;
    }

    // Acknowledge/Defer update
    await interaction.deferUpdate();

    const isPermanent = parsed.isPermanent;
    const days = isPermanent ? 0 : parsed.days;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const dueAt = isPermanent
      ? new Date("9999-12-31T23:59:59.999Z")
      : new Date(Date.now() + days * DAY_MS);

    // Update MongoDB
    await collection.updateOne(
      { _id: recordId },
      {
        $set: {
          due_at: dueAt,
          duration_days: days,
          is_permanent: isPermanent,
          is_pending_duration: false,
          updated_at: new Date(),
        },
      },
    );

    // Re-fetch record and build new notification card
    const service = app.services.scheduledUnbans;
    const freshRecord = await service.record(recordId);
    const user = await service.resolveUser(freshRecord.userId);
    const banReason = await service.fetchBanReason(interaction.guild, freshRecord.userId);

    const payload = await buildUnbanNotificationPayload(
      freshRecord,
      user,
      interaction.guild,
      banReason,
      "scheduled",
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
