const { DomainRuleError, PermissionError } = require("../../../app/errors/errors");
const {
  afterDocument,
  ensureGuildAndUsers,
  newDocumentId,
  toRoleOwnership,
} = require("../../../database/mongo/community-documents");
const { buildOwnershipPayload, buildBoosterLostPayload } = require("./ownership-card.service");

const ROLE_OWNERSHIP_LOG_CHANNEL_ID = "1522485100607045703";
const ROLE_OWNERSHIP_TYPES = Object.freeze({
  PREMIUM: "PREMIUM",
  PRIVATE: "PRIVATE",
});
const PRIVATE_BOOSTER_ROLE_IDS = Object.freeze(["1355634281090912430", "805249225066676234"]);

class RoleOwnershipService {
  constructor(app) {
    this.app = app;
  }

  async ensureIndexes() {
    const collection = await this.collection();

    // Drop legacy camelCase unique indexes from TypeScript rewrite to prevent E11000 duplicate key error
    try {
      const indexes = await collection.indexes();
      for (const idx of indexes) {
        if (idx.name === "_id_") continue;
        const keys = Object.keys(idx.key || {});
        if (keys.some((k) => /[A-Z]/.test(k)) || idx.name.startsWith("idx_")) {
          await collection.dropIndex(idx.name).catch(() => null);
        }
      }
    } catch {
      // ignore
    }

    const indexSpecs = [
      { key: { guild_id: 1, role_id: 1 }, name: "guild_role_unique", unique: true },
      { key: { guild_id: 1, user_id: 1 }, name: "guild_user" },
      { key: { guild_id: 1, type: 1 }, name: "guild_type" },
    ];
    for (const spec of indexSpecs) {
      try {
        const { key, ...options } = spec;
        await collection.createIndex(key, options);
      } catch (error) {
        if (error.code === 85 || error.message?.includes("already exists with a different name")) {
          continue;
        }
        throw error;
      }
    }
  }

  async collection() {
    return this.app.mongo.collection("role_ownerships");
  }

  async setOwnership({ actorId, guild, role, type, userId, bypassBoosterCheck = false }) {
    const normalizedType = normalizeOwnershipType(type);
    assertSnowflake(userId, "اكتب ID العضو بشكل صحيح.");
    if (!role || role.id === guild.id) throw new DomainRuleError("اختار رول حقيقي غير @everyone.");

    let targetMember = null;
    if (normalizedType === ROLE_OWNERSHIP_TYPES.PRIVATE) {
      targetMember = guild.members.cache.get(userId) ?? (await guild.members.fetch(userId).catch(() => null));
      if (!targetMember)
        throw new DomainRuleError("العضو لازم يكون موجود في السيرفر عشان يتسجل Private Role.");
      if (!bypassBoosterCheck && !hasPrivateBoosterRole(targetMember)) {
        return {
          needsBoosterConfirmation: true,
          member: targetMember,
          role,
          userId,
        };
      }
    } else {
      targetMember = guild.members.cache.get(userId) ?? (await guild.members.fetch(userId).catch(() => null));
    }

    const collection = await this.collection();

    // Check if this role is already registered to someone (support snake_case and camelCase)
    const existingRole = await collection.findOne({
      $or: [
        { guild_id: guild.id, role_id: role.id },
        { guildId: guild.id, roleId: role.id },
      ],
    });
    if (existingRole) {
      const ownerId = existingRole.user_id ?? existingRole.userId;
      throw new DomainRuleError(
        `هذا الرول مسجل بالفعل للعضو <@${ownerId}> ولا يمكن تسجيله مجدداً.`,
      );
    }

    const existing = await collection.findOne({
      $or: [
        { guild_id: guild.id, user_id: userId, type: normalizedType },
        { guildId: guild.id, userId: userId, type: normalizedType },
      ],
    });
    const existingRoleId = existing?.role_id ?? existing?.roleId;
    if (existing && existingRoleId !== role.id) {
      // Try cache first, then fetch from API — old role may have been deleted
      let oldRole = guild.roles.cache.get(existingRoleId);
      if (!oldRole) {
        oldRole = await guild.roles.fetch(existingRoleId).catch(() => null);
      }
      return {
        conflict: true,
        oldRole, // may be null if role was deleted — ownership-card handles this safely
        newRole: role,
        existingRecord: toRoleOwnership(existing),
      };
    }

    await ensureGuildAndUsers(this.app.mongo, guild.id, guild.name, [actorId, userId]);
    const now = new Date();
    const result = await collection.findOneAndUpdate(
      {
        $or: [
          { guild_id: guild.id, role_id: role.id },
          { guildId: guild.id, roleId: role.id },
        ],
      },
      {
        $set: {
          assigned_by_id: actorId,
          assignedById: actorId,
          guild_id: guild.id,
          guildId: guild.id,
          role_id: role.id,
          roleId: role.id,
          type: normalizedType,
          updated_at: now,
          updatedAt: now,
          user_id: userId,
          userId: userId,
        },
        $setOnInsert: {
          _id: newDocumentId(),
          created_at: now,
          createdAt: now,
        },
      },
      { returnDocument: "after", upsert: true },
    );
    let record = toRoleOwnership(afterDocument(result));
    if (!record) {
      const doc = await collection.findOne({ guild_id: guild.id, role_id: role.id });
      record = toRoleOwnership(doc);
    }

    const member = guild.members.cache.get(userId) ?? (await guild.members.fetch(userId).catch(() => null));
    if (member?.roles?.cache && !member.roles.cache.has(role.id)) {
      await member.roles.add(role.id, `Role ownership registered by ${actorId}`).catch(() => null);
    }

    // Send ownership log in background without blocking command response
    this.sendOwnershipLog(guild, record, role).catch((error) =>
      this.app.logger.warn(
        { error, guildId: guild.id, roleId: role.id, userId },
        "could not send role ownership log",
      ),
    );

    return record;
  }

  async deleteOldConflictRole(oldRoleId, newRoleId, actorId, guild, deleteDiscordRole = true) {
    const collection = await this.collection();
    const existing = await collection.findOne({
      $or: [
        { guild_id: guild.id, role_id: oldRoleId },
        { guildId: guild.id, roleId: oldRoleId },
      ],
    });
    if (!existing) throw new DomainRuleError("سجل الرول القديم غير موجود في قاعدة البيانات.");
    const userId = existing.user_id ?? existing.userId;
    const type = existing.type;

    if (deleteDiscordRole) {
      const oldRole = guild.roles.cache.get(oldRoleId);
      if (oldRole) {
        await oldRole.delete(`Role conflict resolution - deleted old role`).catch(() => null);
      }
    }

    await collection.deleteOne({
      $or: [
        { guild_id: guild.id, role_id: oldRoleId },
        { guildId: guild.id, roleId: oldRoleId },
      ],
    });

    const role = guild.roles.cache.get(newRoleId);
    if (!role) throw new DomainRuleError("الرول الجديد غير موجود في السيرفر.");

    await ensureGuildAndUsers(this.app.mongo, guild.id, guild.name, [actorId, userId]);
    const now = new Date();
    const result = await collection.findOneAndUpdate(
      {
        $or: [
          { guild_id: guild.id, role_id: newRoleId },
          { guildId: guild.id, roleId: newRoleId },
        ],
      },
      {
        $set: {
          assigned_by_id: actorId,
          assignedById: actorId,
          guild_id: guild.id,
          guildId: guild.id,
          role_id: newRoleId,
          roleId: newRoleId,
          type: type,
          updated_at: now,
          updatedAt: now,
          user_id: userId,
          userId: userId,
        },
        $setOnInsert: {
          _id: newDocumentId(),
          created_at: now,
          createdAt: now,
        },
      },
      { returnDocument: "after", upsert: true },
    );
    let record = toRoleOwnership(afterDocument(result));
    if (!record) {
      const doc = await collection.findOne({ guild_id: guild.id, role_id: role.id });
      record = toRoleOwnership(doc);
    }

    const member = guild.members.cache.get(userId) ?? (await guild.members.fetch(userId).catch(() => null));
    if (member?.roles?.cache && !member.roles.cache.has(role.id)) {
      await member.roles.add(role.id, `Role ownership registered by ${actorId}`).catch(() => null);
    }

    // Send ownership log in background without blocking
    this.sendOwnershipLog(guild, record, role).catch((error) =>
      this.app.logger.warn(
        { error, guildId: guild.id, roleId: newRoleId, userId },
        "could not send role ownership log",
      ),
    );

    return record;
  }

  async deleteNewConflictRole(newRoleId, guild) {
    const role = guild.roles.cache.get(newRoleId);
    if (role) {
      await role.delete(`Role conflict resolution - deleted new role`).catch(() => null);
    }
  }

  async userOwnerships(guildId, userId) {
    const collection = await this.collection();
    const documents = await collection
      .find({ guild_id: guildId, user_id: userId })
      .sort({ type: 1, created_at: 1 })
      .toArray();
    return documents.map(toRoleOwnership);
  }

  async roleOwnership(guildId, roleId) {
    const collection = await this.collection();
    return toRoleOwnership(await collection.findOne({ guild_id: guildId, role_id: roleId }));
  }

  async privateOwnershipsForUser(guildId, userId) {
    const collection = await this.collection();
    const documents = await collection
      .find({ guild_id: guildId, type: ROLE_OWNERSHIP_TYPES.PRIVATE, user_id: userId })
      .sort({ created_at: 1 })
      .toArray();
    return documents.map(toRoleOwnership);
  }

  async handleBoosterRoleRemoval(member, removedRoles, auditEntry) {
    const removedBoosterRoles = removedRoles.filter((r) => {
      const role = member.guild.roles.cache.get(r.id);
      return role?.tags?.premiumSubscriberRole === true || PRIVATE_BOOSTER_ROLE_IDS.includes(r.id);
    });

    const hasRemovedActualBooster = removedRoles.some((r) => {
      const role = member.guild.roles.cache.get(r.id);
      return role?.tags?.premiumSubscriberRole === true;
    });

    if (!hasRemovedActualBooster || hasPrivateBoosterRole(member)) return;

    const records = await this.privateOwnershipsForUser(member.guild.id, member.id);
    if (!records.length) return;

    await this.sendBoosterLostLog(member, records, removedBoosterRoles, auditEntry).catch((error) =>
      this.app.logger.warn(
        { error, guildId: member.guild.id, userId: member.id },
        "could not send private role booster lost log",
      ),
    );
  }

  async sendOwnershipLog(guild, record, role) {
    const channel = await resolveGuildChannel(guild, ROLE_OWNERSHIP_LOG_CHANNEL_ID);
    if (!channel?.send) return null;

    const payload = await this.buildOwnershipPayloadFor(record, guild, role);
    return channel.send(payload);
  }

  async buildOwnershipPayloadFor(record, guild, role) {
    const user = await guild.client.users.fetch(record.userId).catch(() => null);
    return buildOwnershipPayload(record, user, guild, role);
  }

  async sendBoosterLostLog(member, records, _removedBoosterRoles, _auditEntry) {
    const channel = await resolveGuildChannel(member.guild, ROLE_OWNERSHIP_LOG_CHANNEL_ID);
    if (!channel?.send) return null;

    const collection = await this.collection();

    for (const record of records) {
      const role = member.guild.roles.cache.get(record.roleId);
      if (!role) continue;

      const payload = await buildBoosterLostPayload(
        record,
        member.user,
        member.guild,
        role,
        "booster_lost",
        { approvalCount: 0 },
      );
      const message = await channel.send(payload);

      await collection.updateOne(
        { _id: record.id },
        {
          $set: {
            notification_channel_id: channel.id,
            notification_message_id: message.id,
            updated_at: new Date(),
          },
        },
      );
    }
  }

  async extendBoosterLostRole(recordId, days, reason, actorId) {
    const record = await this.roleOwnershipById(recordId);
    if (!record) throw new DomainRuleError("سجل ملكية الرول غير موجود.");

    const guild = await this.resolveGuild(record.guildId);
    const role = guild.roles.cache.get(record.roleId);
    if (!role) throw new DomainRuleError("الرول غير موجود في السيرفر.");

    const durationDays = Number.parseInt(days, 10);
    if (!Number.isInteger(durationDays) || durationDays < 1) {
      throw new DomainRuleError("المدة يجب أن تكون رقم أيام صحيح أكبر من 0.");
    }

    const dueAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);
    const collection = await this.collection();
    const result = await collection.findOneAndUpdate(
      { _id: record.id },
      {
        $set: {
          due_at: dueAt,
          extended_by_id: actorId,
          extension_reason: String(reason).trim().slice(0, 500),
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    const updated = toRoleOwnership(afterDocument(result));

    await this.editStoredBoosterLostNotification(updated, "extended", {
      extensionDays: durationDays,
      extensionReason: reason,
    }).catch(() => null);

    return updated;
  }

  async voteDeleteBoosterLostRole(recordId, actorId) {
    const record = await this.roleOwnershipById(recordId);
    if (!record) throw new DomainRuleError("سجل ملكية الرول غير موجود.");

    const currentApprovals = record.deleteApprovals ?? [];
    if (currentApprovals.includes(actorId)) {
      throw new DomainRuleError("لقد قمت بالتصويت مسبقاً على حذف هذا الرول.");
    }

    const newApprovals = [...currentApprovals, actorId];
    const isComplete = newApprovals.length >= 1;
    const collection = await this.collection();

    const guild = await this.resolveGuild(record.guildId);
    const role = guild.roles.cache.get(record.roleId);

    if (isComplete) {
      if (role) {
        await role.delete(`Booster lost - deleted by staff votes`).catch(() => null);
      }
      await collection.deleteOne({ _id: record.id });

      // Edit message to deleted state
      await this.editStoredBoosterLostNotification(record, "deleted", {
        disabled: true,
      }).catch(() => null);

      // Send a follow-up ping to notify staff role
      if (record.notificationChannelId) {
        const notificationChannel = await resolveGuildChannel(
          guild,
          record.notificationChannelId,
        ).catch(() => null);
        if (notificationChannel?.send) {
          await notificationChannel
            .send({
              content: `📢 تنبيه الإدارة <@&1477355302704910396>: تم حذف الرول **@${role?.name || "Private Role"}** بنجاح من السيرفر بواسطة <@${actorId}>.`,
            })
            .catch(() => null);
        }
      }

      return { record, deleted: true, approvalCount: newApprovals.length };
    } else {
      const result = await collection.findOneAndUpdate(
        { _id: record.id },
        { $set: { delete_approvals: newApprovals, updated_at: new Date() } },
        { returnDocument: "after" },
      );
      const updated = toRoleOwnership(afterDocument(result));

      await this.editStoredBoosterLostNotification(updated, "booster_lost", {
        approvalCount: newApprovals.length,
      }).catch(() => null);

      return { record: updated, deleted: false, approvalCount: newApprovals.length };
    }
  }

  async editStoredBoosterLostNotification(record, state, options = {}) {
    if (!record.notificationChannelId || !record.notificationMessageId) return null;
    const guild = await this.resolveGuild(record.guildId).catch(() => null);
    if (!guild) return null;
    const channel = await resolveGuildChannel(guild, record.notificationChannelId);
    const message = await channel?.messages?.fetch(record.notificationMessageId).catch(() => null);
    if (!message?.edit) return null;

    const user = await guild.client.users.fetch(record.userId).catch(() => null);
    const role = guild.roles.cache.get(record.roleId);
    if (!role) return null;

    const payload = await buildBoosterLostPayload(record, user, guild, role, state, options);
    return message.edit(payload);
  }

  async roleOwnershipById(recordId) {
    const collection = await this.collection();
    return toRoleOwnership(await collection.findOne({ _id: recordId }));
  }

  async resolveGuild(guildId) {
    const guild =
      this.app.client.guilds.cache.get(guildId) ??
      (await this.app.client.guilds.fetch(guildId).catch(() => null));
    if (!guild) throw new DomainRuleError("لم أستطع الوصول للسيرفر.");
    return guild;
  }

  async resolveUser(userId) {
    return (
      this.app.client.users.cache.get(userId) ??
      (await this.app.client.users.fetch(userId).catch(() => null))
    );
  }

  assertCanManage(member) {
    if (!member?.roles?.cache?.has("1477355302704910396")) {
      throw new PermissionError("هذا الإجراء متاح فقط لإدارة البوت.");
    }
  }

  async unlockRole(guildId, roleId, limit) {
    const collection = await this.collection();
    const existing = await collection.findOne({ guild_id: guildId, role_id: roleId });
    if (!existing) {
      throw new DomainRuleError("هذا الرول غير مسجل كـ Role Ownership في السيرفر.");
    }
    if (existing.type !== ROLE_OWNERSHIP_TYPES.PREMIUM) {
      throw new DomainRuleError(
        "هذا الرول مسجل كـ Private Role. لا يمكنك تعديل حدود الـ Private Roles.",
      );
    }

    const result = await collection.findOneAndUpdate(
      { guild_id: guildId, role_id: roleId },
      {
        $set: {
          member_limit: limit,
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    return toRoleOwnership(afterDocument(result));
  }
}

function hasPrivateBoosterRole(member) {
  const hasDefaultBooster = member.roles.cache.some(
    (role) => role.tags?.premiumSubscriberRole === true,
  );
  return (
    hasDefaultBooster || PRIVATE_BOOSTER_ROLE_IDS.some((roleId) => member.roles.cache.has(roleId))
  );
}

function normalizeOwnershipType(type) {
  const value = String(type ?? "").toUpperCase();
  if (!Object.values(ROLE_OWNERSHIP_TYPES).includes(value)) {
    throw new DomainRuleError("اختار النوع: premium أو private.");
  }
  return value;
}

function ownershipTypeLabel(type) {
  return type === ROLE_OWNERSHIP_TYPES.PRIVATE ? "Private Role" : "Premium Role";
}

function assertSnowflake(value, message) {
  if (!/^\d{17,20}$/.test(String(value ?? "").trim())) throw new DomainRuleError(message);
}

async function resolveGuildChannel(guild, channelId) {
  return guild.channels.cache.get(channelId) ?? guild.channels.fetch(channelId).catch(() => null);
}

module.exports = {
  PRIVATE_BOOSTER_ROLE_IDS,
  ROLE_OWNERSHIP_LOG_CHANNEL_ID,
  ROLE_OWNERSHIP_TYPES,
  RoleOwnershipService,
  hasPrivateBoosterRole,
  normalizeOwnershipType,
  ownershipTypeLabel,
};
