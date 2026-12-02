"use strict";

const { buildBlacklistPayload } = require("../../services/blacklist-card.service");

module.exports = {
  kind: "modal",
  route: { module: "community", feature: "blacklist", action: "edit_proof_submit" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.blacklist;
    const recordId = customId.payload;
    const rawProofs = interaction.fields.getTextInputValue("proofs") || "";
    const newProofs = rawProofs
      .split(/[\r\n\s]+/)
      .map((u) => u.trim())
      .filter(Boolean);

    const col = await service.collection();
    const doc = await col.findOne({ _id: recordId });
    if (!doc) {
      await interaction.reply({ content: "سجل البلاك ليست غير موجود أو تم حذفه.", flags: 64 });
      return;
    }

    await responder.deferUpdate();

    // Update DB
    await col.updateOne(
      { _id: recordId },
      {
        $set: {
          proof_urls: newProofs,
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
          app.logger.error({ err }, "Failed to update blacklist card message after editing proofs");
        });
    }

    // Log edit and increment moderator stats
    await app.services.moderationLogs.logAction({
      guildId: guild.id,
      actorId: interaction.user.id,
      targetId: record.userId,
      actionType: "BLACKLIST_EDIT_PROOF",
      details: {
        proof_count: newProofs.length,
      },
    });
    await app.services.moderatorStats.increment(guild.id, interaction.user.id, 1);

    await interaction.followUp({ content: "✅ تم تحديث أدلة البلاك ليست بنجاح.", flags: 64 });
  },
};
