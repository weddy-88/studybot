"use strict";

const { Events } = require("discord.js");
const { toScheduledUnban } = require("../../../database/mongo/community-documents");

module.exports = {
  event: Events.GuildBanRemove,
  async execute(app, ban) {
    const guild = ban.guild;
    if (!guild) return;
    const user = ban.user;
    if (!user) return;

    app.logger.info(
      { userId: user.id, guildId: guild.id },
      "GuildBanRemove event detected, updating records...",
    );

    try {
      const unbansCol = await app.mongo.collection("scheduled_unbans");

      // Find any active/scheduled unban records for this user
      const activeRecords = await unbansCol
        .find({
          userId: user.id,
          guildId: guild.id,
          status: { $in: ["SCHEDULED", "scheduled"] },
        })
        .toArray();

      if (activeRecords.length > 0) {
        for (const doc of activeRecords) {
          // Update status to COMPLETED
          await unbansCol.updateOne(
            { _id: doc._id },
            { $set: { status: "COMPLETED", completedAt: new Date() } },
          );

          // Update the unban notification card message in Discord
          const record = toScheduledUnban({ ...doc, status: "COMPLETED" });
          await app.services.scheduledUnbans
            .updateScheduledUnbanMessage(record, guild)
            .catch((err) => {
              app.logger.warn(
                { err, recordId: record.id },
                "Failed to update unban notification message on guildBanRemove",
              );
            });
        }
      }

      // 2. Delete transcripts, triggers and post-waits for this user
      const transcriptsCol = await app.mongo.collection("banned_user_transcripts");
      await transcriptsCol.deleteMany({ userId: user.id, guildId: guild.id });

      const triggersCol = await app.mongo.collection("pending_ban_triggers");
      await triggersCol.deleteMany({ target_id: user.id, guild_id: guild.id });

      const postsCol = await app.mongo.collection("pending_unban_posts");
      await postsCol.deleteMany({ target_id: user.id, guild_id: guild.id });

      app.logger.info(
        {
          userId: user.id,
          guildId: guild.id,
          updatedCount: activeRecords.length,
        },
        "Successfully updated scheduled unbans to COMPLETED and cleared temporary ban traces.",
      );
    } catch (error) {
      app.logger.error(
        { error, userId: user.id, guildId: guild.id },
        "Failed to process GuildBanRemove updates",
      );
    }
  },
};
