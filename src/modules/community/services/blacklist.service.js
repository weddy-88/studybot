"use strict";

const { buildBlacklistPayload } = require("./blacklist-card.service");
const { DomainRuleError } = require("../../../app/errors/errors");
const { newDocumentId } = require("../../../database/mongo/community-documents");

const BLACKLIST_LOG_CHANNEL_ID = "1382776730015629463";
const IMAGES_ROLE_ID = "1382774870848307200";
const LINKS_ROLE_ID = "1382774881195790478";
const TEACHER_ROLE_ID = "1429554961754099865";

class BlacklistService {
  constructor(app) {
    this.app = app;
    this.timer = null;
  }

  start() {
    if (this.timer) return;
    const run = () => {
      this.checkExpirations().catch((error) =>
        this.app.logger.error({ error }, "blacklist expiration check failed"),
      );
    };
    const initial = setTimeout(run, 10_000);
    initial.unref?.();
    this.timer = setInterval(run, 60_000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async collection() {
    return this.app.mongo.collection("blacklists");
  }

  async ensureIndexes() {
    const col = await this.collection();
    await col.createIndex({ guild_id: 1, user_id: 1, status: 1 });
    await col.createIndex({ status: 1, due_at: 1 });
  }

  async activeBlacklistForUser(guildId, userId) {
    const col = await this.collection();
    const doc = await col.findOne({ guild_id: guildId, user_id: userId, status: "ACTIVE" });
    return this.toBlacklistRecord(doc);
  }

  async addBlacklist({
    actorId,
    guild,
    targetUser,
    durationText,
    type,
    reason,
    proofUrls = [],
    proofUrl,
  }) {
    const col = await this.collection();

    // Check if user already has an active blacklist
    const existing = await col.findOne({
      guild_id: guild.id,
      user_id: targetUser.id,
      status: "ACTIVE",
    });
    if (existing) {
      throw new DomainRuleError(`العضو لديه بلاك ليست نشط بالفعل من نوع: ${existing.type}`);
    }

    // Require parsing logic from message-create event
    const messageCreateModule = require("../events/message-create");
    const parsed = messageCreateModule.parseStandaloneDuration(durationText);
    if (!parsed) {
      throw new DomainRuleError(
        `المدة غير صالحة: "${durationText}". يرجى كتابة مدة صحيحة مثل: (يوم، شهر، شهرين، 30d).`,
      );
    }

    const isPermanent = parsed.isPermanent;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const dueAt = isPermanent
      ? new Date("9999-12-31T23:59:59.999Z")
      : new Date(Date.now() + parsed.days * DAY_MS);

    // Remove roles from member
    const member = await guild.members.fetch(targetUser.id).catch(() => null);
    const strippedRoleIds = [];
    if (member) {
      const rolesToRemove = [];
      if (type === "images" || type === "both") {
        if (member.roles.cache.has(IMAGES_ROLE_ID)) {
          rolesToRemove.push(IMAGES_ROLE_ID);
          strippedRoleIds.push(IMAGES_ROLE_ID);
        }
      }
      if (type === "links" || type === "both") {
        if (member.roles.cache.has(LINKS_ROLE_ID)) {
          rolesToRemove.push(LINKS_ROLE_ID);
          strippedRoleIds.push(LINKS_ROLE_ID);
        }
      }
      if (type === "teacher") {
        if (member.roles.cache.has(TEACHER_ROLE_ID)) {
          rolesToRemove.push(TEACHER_ROLE_ID);
          strippedRoleIds.push(TEACHER_ROLE_ID);
        }
      }
      if (rolesToRemove.length > 0) {
        await member.roles
          .remove(rolesToRemove, `Blacklisted by staff (Type: ${type})`)
          .catch((err) => {
            this.app.logger.warn(
              { err, userId: targetUser.id },
              "Failed to remove blacklisted roles from member",
            );
          });
      }
    }

    const finalProofUrls =
      Array.isArray(proofUrls) && proofUrls.length > 0 ? proofUrls : proofUrl ? [proofUrl] : [];

    const record = {
      _id: newDocumentId(),
      guild_id: guild.id,
      user_id: targetUser.id,
      type: type,
      duration_text: durationText,
      due_at: dueAt,
      is_permanent: isPermanent,
      reason: reason || null,
      proof_urls: finalProofUrls,
      stripped_role_ids: strippedRoleIds,
      remove_approvals: [],
      requested_by_id: actorId,
      status: "ACTIVE",
      created_at: new Date(),
      updated_at: new Date(),
    };

    // Standardize object for building payload
    const recordObj = this.toBlacklistRecord(record);

    const logChannel =
      guild.channels.cache.get(BLACKLIST_LOG_CHANNEL_ID) ??
      (await guild.client.channels.fetch(BLACKLIST_LOG_CHANNEL_ID).catch(() => null));

    let notificationMessageId = null;
    if (logChannel?.send) {
      const payload = await buildBlacklistPayload(recordObj, targetUser, guild, "ACTIVE");
      const msg = await logChannel.send(payload).catch((err) => {
        this.app.logger.error({ err }, "Failed to send blacklist notification card");
        return null;
      });
      if (msg) {
        notificationMessageId = msg.id;
      }
    }

    record.notification_channel_id = BLACKLIST_LOG_CHANNEL_ID;
    record.notification_message_id = notificationMessageId;

    await col.insertOne(record);

    return this.toBlacklistRecord(record);
  }

  async checkExpirations() {
    const col = await this.collection();
    const now = new Date();
    const activeList = await col.find({ status: "ACTIVE", due_at: { $lte: now } }).toArray();

    for (const doc of activeList) {
      const record = this.toBlacklistRecord(doc);
      await col.updateOne(
        { _id: doc._id },
        { $set: { status: "EXPIRED", updated_at: new Date() } },
      );

      record.status = "EXPIRED";

      // Restore member roles on expiration
      const guild =
        this.app.client.guilds.cache.get(record.guildId) ??
        (await this.app.client.guilds.fetch(record.guildId).catch(() => null));
      if (guild) {
        const member = await guild.members.fetch(record.userId).catch(() => null);
        if (member) {
          const rolesToAdd =
            record.strippedRoleIds && record.strippedRoleIds.length > 0
              ? record.strippedRoleIds
              : [
                  ...(record.type === "images" || record.type === "both" ? [IMAGES_ROLE_ID] : []),
                  ...(record.type === "links" || record.type === "both" ? [LINKS_ROLE_ID] : []),
                  ...(record.type === "teacher" ? [TEACHER_ROLE_ID] : []),
                ];

          if (rolesToAdd.length > 0) {
            await member.roles.add(rolesToAdd, "Blacklist expired automatically").catch((err) => {
              this.app.logger.warn(
                { err, userId: record.userId },
                "Failed to restore blacklisted roles automatically on expiration",
              );
            });
          }
        }
      }

      // Try editing message
      if (record.notificationChannelId && record.notificationMessageId) {
        try {
          if (guild) {
            const channel =
              guild.channels.cache.get(record.notificationChannelId) ??
              (await guild.channels.fetch(record.notificationChannelId).catch(() => null));
            if (channel?.messages?.fetch) {
              const msg = await channel.messages
                .fetch(record.notificationMessageId)
                .catch(() => null);
              if (msg?.edit) {
                const user = await this.app.client.users.fetch(record.userId).catch(() => null);
                if (user) {
                  const payload = await buildBlacklistPayload(record, user, guild, "EXPIRED");
                  await msg.edit(payload);
                }
              }
            }
          }
        } catch (error) {
          this.app.logger.error(
            { error, recordId: record.id },
            "Failed to update expired blacklist notification",
          );
        }
      }
    }
  }

  toBlacklistRecord(doc) {
    if (!doc) return null;
    return {
      id: doc._id,
      guildId: doc.guild_id,
      userId: doc.user_id,
      type: doc.type,
      durationText: doc.duration_text,
      dueAt: doc.due_at,
      isPermanent: doc.is_permanent ?? false,
      reason: doc.reason ?? null,
      proofUrls: Array.isArray(doc.proof_urls) ? doc.proof_urls : [],
      strippedRoleIds: Array.isArray(doc.stripped_role_ids) ? doc.stripped_role_ids : [],
      requestedById: doc.requested_by_id,
      removeApprovals: Array.isArray(doc.remove_approvals) ? doc.remove_approvals : [],
      status: doc.status,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
      notificationChannelId: doc.notification_channel_id ?? null,
      notificationMessageId: doc.notification_message_id ?? null,
    };
  }

  async previousBlacklistCountForUser(guildId, userId) {
    const col = await this.collection();
    return col
      .countDocuments({ guild_id: guildId, user_id: userId, status: "EXPIRED" })
      .catch(() => 0);
  }
}

module.exports = { BlacklistService };
