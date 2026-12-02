"use strict";

const { buildBlacklistPayload } = require("../../services/blacklist-card.service");

module.exports = {
  kind: "modal",
  route: { module: "community", feature: "blacklist", action: "edit_duration_submit" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.blacklist;
    const recordId = customId.payload;
    const newDurationText = interaction.fields.getTextInputValue("duration");

    const col = await service.collection();
    const doc = await col.findOne({ _id: recordId });
    if (!doc) {
      await interaction.reply({ content: "سجل البلاك ليست غير موجود أو تم حذفه.", flags: 64 });
      return;
    }

    const messageCreateModule = require("../../events/message-create");
    const parsed = messageCreateModule.parseStandaloneDuration(newDurationText);
    if (!parsed) {
      await interaction.reply({
        content: `❌ المدة غير صالحة: "${newDurationText}". يرجى كتابة مدة صحيحة مثل: (يوم، شهر، شهرين، 30d، دائم).`,
        flags: 64,
      });
      return;
    }

    await responder.deferUpdate();

    const isPermanent = parsed.isPermanent;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const dueAt = isPermanent
      ? new Date("9999-12-31T23:59:59.999Z")
      : new Date(Date.now() + parsed.days * DAY_MS);

    // Update DB
    await col.updateOne(
      { _id: recordId },
      {
        $set: {
          duration_text: newDurationText,
          due_at: dueAt,
          is_permanent: isPermanent,
          updated_at: new Date(),
        },
      },
    );

    // Re-fetch record
    const updatedDoc = await col.findOne({ _id: recordId });
    const record = service.toBlacklistRecord(updatedDoc);

    const guild = interaction.guild;
    const user = await app.client.users.fetch(record.userId).catch(() => null);

    if (user) {
      const payload = await buildBlacklistPayload(record, user, guild, record.status);
      await interaction
        .editReply({
          content: payload.content ?? payload.text,
          embeds: payload.embeds,
          components: payload.components,
          files: payload.files,
        })
        .catch((err) => {
          app.logger.error(
            { err },
            "Failed to update blacklist card message after editing duration",
          );
        });
    }

    // Log edit and increment moderator stats
    await app.services.moderationLogs.logAction({
      guildId: guild.id,
      actorId: interaction.user.id,
      targetId: record.userId,
      actionType: "BLACKLIST_EDIT_DURATION",
      details: {
        duration_text: newDurationText,
      },
    });
    await app.services.moderatorStats.increment(guild.id, interaction.user.id, 1);

    await interaction.followUp({ content: "✅ تم تحديث مدة البلاك ليست بنجاز.", flags: 64 });
  },
};
