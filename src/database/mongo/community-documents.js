const { randomUUID } = require("node:crypto");

function newDocumentId() {
  return randomUUID();
}

async function ensureGuildAndUsers(mongo, guildId, guildName, userIds) {
  const now = new Date();
  const guilds = await mongo.collection("guilds");
  await guilds.updateOne(
    { _id: guildId },
    {
      ...(guildName
        ? { $set: { name: guildName, updated_at: now } }
        : { $set: { updated_at: now } }),
      $setOnInsert: { _id: guildId, created_at: now },
    },
    { upsert: true },
  );

  const users = await mongo.collection("users");
  for (const userId of new Set(userIds.filter(Boolean))) {
    await users.updateOne(
      { _id: userId },
      {
        $set: { updated_at: now },
        $setOnInsert: { _id: userId, created_at: now },
      },
      { upsert: true },
    );
  }
}

function afterDocument(result) {
  return result?.value ?? result ?? null;
}

function dateOrNull(value) {
  if (!value) return null;
  return value instanceof Date ? value : new Date(value);
}

function toScheduledUnban(doc) {
  if (!doc) return null;
  return {
    id: doc._id,
    completedAt: dateOrNull(doc.completed_at),
    completedById: doc.completed_by_id ?? null,
    createdAt: dateOrNull(doc.created_at),
    dueAt: dateOrNull(doc.due_at),
    durationDays: doc.duration_days,
    earlyApprovals: Array.isArray(doc.early_approvals) ? doc.early_approvals : [],
    extensionCount: doc.extension_count ?? 0,
    guildId: doc.guild_id,
    lastExtendedById: doc.last_extended_by_id ?? null,
    lastExtendedDays: doc.last_extended_days ?? null,
    notificationChannelId: doc.notification_channel_id ?? null,
    notificationMessageId: doc.notification_message_id ?? null,
    notifiedAt: dateOrNull(doc.notified_at),
    requestedById: doc.requested_by_id,
    status: doc.status,
    updatedAt: dateOrNull(doc.updated_at),
    userId: doc.user_id,
    reason: doc.reason ?? null,
    proofUrl: doc.proof_url ?? null,
    proofUrls:
      Array.isArray(doc.proof_urls) && doc.proof_urls.length > 0
        ? doc.proof_urls
        : doc.proof_url
          ? [doc.proof_url]
          : [],
    isPermanent: doc.is_permanent ?? false,
    isPendingDuration: doc.is_pending_duration ?? false,
  };
}

function toRoleOwnership(doc) {
  if (!doc) return null;
  return {
    id: doc._id,
    assignedById: doc.assigned_by_id ?? doc.assignedById,
    createdAt: dateOrNull(doc.created_at ?? doc.createdAt),
    deleteApprovals: Array.isArray(doc.delete_approvals ?? doc.deleteApprovals)
      ? (doc.delete_approvals ?? doc.deleteApprovals)
      : [],
    dueAt: dateOrNull(doc.due_at ?? doc.dueAt),
    extendedById: doc.extended_by_id ?? doc.extendedById ?? null,
    extensionReason: doc.extension_reason ?? doc.extensionReason ?? null,
    guildId: doc.guild_id ?? doc.guildId,
    roleId: doc.role_id ?? doc.roleId,
    type: doc.type,
    updatedAt: dateOrNull(doc.updated_at ?? doc.updatedAt),
    userId: doc.user_id ?? doc.userId,
    memberLimit: doc.member_limit ?? doc.memberLimit ?? 1,
    notificationChannelId: doc.notification_channel_id ?? doc.notificationChannelId ?? null,
    notificationMessageId: doc.notification_message_id ?? doc.notificationMessageId ?? null,
  };
}

function toCanUnbanRequest(doc) {
  if (!doc) return null;
  return {
    id: doc._id,
    alreadyUnbanned: doc.already_unbanned ?? false,
    approvals: Array.isArray(doc.approvals) ? doc.approvals : [],
    createdAt: dateOrNull(doc.created_at),
    decidedAt: dateOrNull(doc.decided_at),
    decidedById: doc.decided_by_id ?? null,
    guildId: doc.guild_id,
    notificationChannelId: doc.notification_channel_id ?? null,
    notificationMessageId: doc.notification_message_id ?? null,
    originalDueAt: dateOrNull(doc.original_due_at),
    reason: doc.reason ?? null,
    rejectionReason: doc.rejection_reason ?? null,
    requestedById: doc.requested_by_id,
    scheduledUnbanId: doc.scheduled_unban_id ?? null,
    status: doc.status,
    updatedAt: dateOrNull(doc.updated_at),
    userId: doc.user_id,
  };
}

module.exports = {
  afterDocument,
  ensureGuildAndUsers,
  newDocumentId,
  toCanUnbanRequest,
  toRoleOwnership,
  toScheduledUnban,
};
