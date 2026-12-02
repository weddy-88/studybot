"use strict";

const { PermissionError } = require("../../../../app/errors/errors");
const { isDev } = require("../../../../interactions/policies");
const { buildBlacklistPayload } = require("../../services/blacklist-card.service");

const REQUIRED_ROLE_ID = "1477355302704910396";
const IMAGES_ROLE_ID = "1382774870848307200";
const LINKS_ROLE_ID = "1382774881195790478";

module.exports = {
  kind: "button",
  route: { module: "community", feature: "blacklist", action: "remove" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const service = app.services.blacklist;
    const recordId = customId.payload;

    const col = await service.collection();
    const doc = await col.findOne({ _id: recordId });
    if (!doc) {
      await interaction.reply({ content: "سجل البلاك ليست غير موجود أو تم حذفه.", flags: 64 });
      return;
    }

    const record = service.toBlacklistRecord(doc);
    if (record.status !== "ACTIVE") {
      await interaction.reply({
        content: "هذا البلاك ليست منتهي بالفعل ولا يمكن إزالته.",
        flags: 64,
      });
      return;
    }

    const userId = interaction.user.id;
    const isDeveloper = isDev(userId, app);

    // If not developer, check if they have the required role
    if (!isDeveloper) {
      const member = interaction.member;
      if (!member?.roles?.cache?.has(REQUIRED_ROLE_ID)) {
        throw new PermissionError("لا يمكنك استخدام هذا الزر، يتطلب صلاحية إزالة البلاك ليست.");
      }
    }

    // Acknowledge interaction
    await responder.deferUpdate();

    let shouldRemove = false;
    const newApprovals = record.removeApprovals ?? [];

    if (isDeveloper) {
      shouldRemove = true;
    } else {
      if (newApprovals.includes(userId)) {
        await interaction.followUp({
          content: "لقد قمت بالتصويت مسبقاً على إزالة هذا البلاك ليست.",
          flags: 64,
        });
        return;
      }
      newApprovals.push(userId);
      if (newApprovals.length >= 3) {
        shouldRemove = true;
      }
    }

    if (shouldRemove) {
      // Set status to EXPIRED (removed)
      await col.updateOne(
        { _id: recordId },
        {
          $set: {
            status: "EXPIRED",
            remove_approvals: newApprovals,
            updated_at: new Date(),
          },
        },
      );

      // Re-fetch record
      const updatedDoc = await col.findOne({ _id: recordId });
      const updatedRecord = service.toBlacklistRecord(updatedDoc);

      // Return roles to the member
      const guild = interaction.guild;
      const member = await guild.members.fetch(updatedRecord.userId).catch(() => null);
      if (member) {
        const rolesToAdd =
          updatedRecord.strippedRoleIds && updatedRecord.strippedRoleIds.length > 0
            ? updatedRecord.strippedRoleIds
            : [
                ...(updatedRecord.type === "images" || updatedRecord.type === "both"
                  ? [IMAGES_ROLE_ID]
                  : []),
                ...(updatedRecord.type === "links" || updatedRecord.type === "both"
                  ? [LINKS_ROLE_ID]
                  : []),
              ];

        if (rolesToAdd.length > 0) {
          await member.roles.add(rolesToAdd, "Blacklist removed by staff").catch((err) => {
            app.logger.warn(
              { err, userId: updatedRecord.userId },
              "Failed to return roles after blacklist removal",
            );
          });
        }
      }

      // Update message card
      const targetUser = await app.client.users.fetch(updatedRecord.userId).catch(() => null);
      if (targetUser) {
        const payload = await buildBlacklistPayload(updatedRecord, targetUser, guild, "EXPIRED");
        await interaction.editReply({
          content: payload.content ?? payload.text,
          embeds: payload.embeds,
          components: payload.components,
          files: payload.files,
        });
      }

      // Log to moderation logs & increment stats
      await app.services.moderationLogs.logAction({
        guildId: guild.id,
        actorId: interaction.user.id,
        targetId: updatedRecord.userId,
        actionType: "BLACKLIST_REMOVE",
        details: {
          executor_id: interaction.user.id,
          method: isDeveloper ? "developer" : "votes",
        },
      });
      await app.services.moderatorStats.increment(guild.id, interaction.user.id, 1);

      await interaction.followUp({
        content: `✅ تم إزالة البلاك ليست عن العضو <@${updatedRecord.userId}> بنجاح وإرجاع الرولات له.`,
        flags: 64,
      });
    } else {
      // Update database with new approval count
      await col.updateOne(
        { _id: recordId },
        {
          $set: {
            remove_approvals: newApprovals,
            updated_at: new Date(),
          },
        },
      );

      // Re-fetch and update message
      const updatedDoc = await col.findOne({ _id: recordId });
      const updatedRecord = service.toBlacklistRecord(updatedDoc);

      const targetUser = await app.client.users.fetch(updatedRecord.userId).catch(() => null);
      if (targetUser) {
        const payload = await buildBlacklistPayload(
          updatedRecord,
          targetUser,
          interaction.guild,
          "ACTIVE",
        );
        await interaction.editReply({
          content: payload.content ?? payload.text,
          embeds: payload.embeds,
          components: payload.components,
          files: payload.files,
        });
      }

      await interaction.followUp({
        content: `✅ تم تسجيل صوتك لإزالة البلاك ليست. الأصوات الحالية: **${newApprovals.length}/3** أصوات.`,
        flags: 64,
      });
    }
  },
};
