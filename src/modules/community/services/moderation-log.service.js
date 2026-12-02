"use strict";

class ModerationLogService {
  constructor(app) {
    this.app = app;
  }

  async collection() {
    return this.app.mongo.collection("moderation_logs");
  }

  async logAction({ guildId, actorId, targetId, actionType, details = {} }) {
    const col = await this.collection();
    const doc = {
      guild_id: guildId,
      actor_id: actorId,
      target_id: targetId,
      action_type: actionType,
      details: details,
      created_at: new Date(),
    };
    await col.insertOne(doc);

    // Send a text notification to the blacklist log channel
    const BLACKLIST_LOG_CHANNEL_ID = "1382776730015629463";
    try {
      const guild =
        this.app.client.guilds.cache.get(guildId) ??
        (await this.app.client.guilds.fetch(guildId).catch(() => null));
      if (guild) {
        const channel =
          guild.channels.cache.get(BLACKLIST_LOG_CHANNEL_ID) ??
          (await guild.channels.fetch(BLACKLIST_LOG_CHANNEL_ID).catch(() => null));
        if (channel?.send) {
          const actionLabels = {
            BLACKLIST_ADD: "➕ [إضافة بلاك ليست]",
            BLACKLIST_EDIT_REASON: "📝 [تعديل السبب]",
            BLACKLIST_EDIT_DURATION: "⏳ [تعديل المدة]",
            BLACKLIST_EDIT_PROOF: "🖼️ [تعديل الأدلة]",
            BLACKLIST_REMOVE: "✅ [إزالة بلاك ليست]",
            ROLE_TRANSFER: "👑 [نقل ملكية رول]",
          };
          const label = actionLabels[actionType] || "🛡️ [إجراء رقابي]";

          let text = `${label} قام المشرف <@${actorId}> بالإجراء على العضو <@${targetId}>.`;
          if (actionType === "BLACKLIST_EDIT_REASON") {
            text += `\n**السبب الجديد:** ${details.reason || "لا يوجد"}`;
          } else if (actionType === "BLACKLIST_EDIT_DURATION") {
            text += `\n**المدة الجديدة:** ${details.duration_text || "دائم"}`;
          } else if (actionType === "BLACKLIST_EDIT_PROOF") {
            text += `\n**عدد الأدلة الجديد:** ${details.proof_count || 0}`;
          } else if (actionType === "BLACKLIST_REMOVE") {
            text += `\n**السبب:** فك البلاك ليست (اكتمال الموافقات أو المطور)`;
          } else if (actionType === "ROLE_TRANSFER") {
            text = `${label} تم نقل ملكية الرول <@&${details.role_id}> من <@${actorId}> إلى <@${targetId}>.`;
          }

          await channel.send({ content: text, allowedMentions: { parse: [] } });
        }
      }
    } catch (err) {
      this.app.logger.warn({ err }, "Failed to send moderation log message to channel");
    }
  }
}

module.exports = { ModerationLogService };
