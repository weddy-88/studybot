module.exports = {
  event: "clientReady",
  once: true,
  execute(app) {
    app.services.tagReward.start();
    app.services.scheduledUnbans?.start();

    // Asynchronously update recent messages within the last 48 hours to match new buttons
    updateRecentMessagesWithin48Hours(app).catch((err) => {
      app.logger.error({ err }, "Failed to update recent messages on startup");
    });
  },
};

async function updateRecentMessagesWithin48Hours(app) {
  const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);

  // 1. Blacklists
  try {
    const blacklistCol = await app.mongo.collection("blacklists");
    const docs = await blacklistCol.find({ created_at: { $gte: fortyEightHoursAgo } }).toArray();
    for (const doc of docs) {
      const guild =
        app.client.guilds.cache.get(doc.guild_id) ||
        (await app.client.guilds.fetch(doc.guild_id).catch(() => null));
      if (!guild) continue;

      const user = await app.client.users.fetch(doc.user_id).catch(() => null);
      if (user && doc.notification_channel_id && doc.notification_message_id) {
        const channel =
          guild.channels.cache.get(doc.notification_channel_id) ||
          (await guild.channels.fetch(doc.notification_channel_id).catch(() => null));
        if (channel) {
          const msg = await channel.messages.fetch(doc.notification_message_id).catch(() => null);
          if (msg?.edit) {
            const { buildBlacklistPayload } = require("../services/blacklist-card.service");
            const payload = await buildBlacklistPayload(
              app.services.blacklist.toBlacklistRecord(doc),
              user,
              guild,
              doc.status,
            );
            await msg.edit(payload).catch(() => null);
          }
        }
      }
    }
  } catch (err) {
    app.logger.error({ err }, "Failed to update recent blacklists on ready");
  }

  // 2. Scheduled Unbans
  try {
    const unbanCol = await app.mongo.collection("scheduled_unbans");
    const docs = await unbanCol.find({ created_at: { $gte: fortyEightHoursAgo } }).toArray();
    for (const doc of docs) {
      const guild =
        app.client.guilds.cache.get(doc.guild_id) ||
        (await app.client.guilds.fetch(doc.guild_id).catch(() => null));
      if (!guild) continue;

      const user = await app.client.users.fetch(doc.user_id).catch(() => null);
      if (user && doc.notification_channel_id && doc.notification_message_id) {
        const channel =
          guild.channels.cache.get(doc.notification_channel_id) ||
          (await guild.channels.fetch(doc.notification_channel_id).catch(() => null));
        if (channel) {
          const msg = await channel.messages.fetch(doc.notification_message_id).catch(() => null);
          if (msg?.edit) {
            const { toScheduledUnban } = require("../../../database/mongo/community-documents");
            const { buildUnbanNotificationPayload } = require("../services/unban-card.service");
            const payload = await buildUnbanNotificationPayload(
              toScheduledUnban(doc),
              user,
              guild,
              doc.reason,
              doc.status,
            );
            await msg.edit(payload).catch(() => null);
          }
        }
      }
    }
  } catch (err) {
    app.logger.error({ err }, "Failed to update recent unbans on ready");
  }
}
