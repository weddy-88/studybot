const { AuditLogEvent } = require("discord.js");

const DISCORD_AUDIT_TYPES = Object.freeze([
  AuditLogEvent.MemberKick,
  AuditLogEvent.MemberBanAdd,
  AuditLogEvent.MemberBanRemove,
  AuditLogEvent.MemberUpdate,
  AuditLogEvent.MemberRoleUpdate,
  AuditLogEvent.MemberMove,
  AuditLogEvent.MemberDisconnect,
  AuditLogEvent.MessageDelete,
  AuditLogEvent.MessageBulkDelete,
  AuditLogEvent.MessagePin,
  AuditLogEvent.MessageUnpin,
  AuditLogEvent.ChannelCreate,
  AuditLogEvent.ChannelUpdate,
  AuditLogEvent.ChannelDelete,
  AuditLogEvent.ChannelOverwriteCreate,
  AuditLogEvent.ChannelOverwriteUpdate,
  AuditLogEvent.ChannelOverwriteDelete,
  AuditLogEvent.RoleCreate,
  AuditLogEvent.RoleUpdate,
  AuditLogEvent.RoleDelete,
  AuditLogEvent.InviteCreate,
  AuditLogEvent.InviteUpdate,
  AuditLogEvent.InviteDelete,
  AuditLogEvent.WebhookCreate,
  AuditLogEvent.WebhookUpdate,
  AuditLogEvent.WebhookDelete,
  AuditLogEvent.EmojiCreate,
  AuditLogEvent.EmojiUpdate,
  AuditLogEvent.EmojiDelete,
  AuditLogEvent.StickerCreate,
  AuditLogEvent.StickerUpdate,
  AuditLogEvent.StickerDelete,
  AuditLogEvent.ThreadCreate,
  AuditLogEvent.ThreadUpdate,
  AuditLogEvent.ThreadDelete,
  AuditLogEvent.AutoModerationBlockMessage,
  AuditLogEvent.AutoModerationFlagToChannel,
  AuditLogEvent.AutoModerationUserCommunicationDisabled,
]);

const CATEGORY_LABELS = Object.freeze({
  all: "كل الأحداث",
  ban: "Ban",
  command: "أوامر",
  join_leave: "دخول وخروج",
  kick: "Kick",
  message: "رسائل",
  moderation: "إشراف",
  role: "رولات",
  server: "إدارة السيرفر",
  sticker: "ستيكر/إيموجي",
  tempvc: "TempVC",
  timeout: "Timeout",
  voice: "صوت",
});

const DISCORD_EPOCH = 1420070400000n;
const ID_PATTERN = /\b\d{17,20}\b/g;
const MENTION_PATTERN = /<@!?(\d{17,20})>/g;
const MESSAGE_SEARCH_TABS = Object.freeze({
  images: "media",
  links: "links",
  messages: "messages",
});

async function buildUserAuditProfile(guild, user, options = {}) {
  const userId = user.id;
  const [localEvents, commandEvents, activitySummary, commandSummary, modViewResult] =
    await Promise.all([
      localAuditEvents(guild.id, userId, options.auditLogs),
      commandUsageEvents(guild.id, user, options.commandUsage),
      localActivitySummary(guild.id, userId, options.auditLogs),
      commandUsageSummary(guild.id, userId, options.commandUsage),
      modViewMessageSummary(guild, userId),
    ]);
  const discordResult = await discordAuditEvents(guild, userId, localEvents);
  const events = [...localEvents, ...commandEvents, ...discordResult.events]
    .sort((left, right) => timestamp(right.createdAt) - timestamp(left.createdAt))
    .slice(0, 500);

  return {
    categories: CATEGORY_LABELS,
    events,
    generatedAt: new Date(),
    metrics: auditMetrics(events, userId, {
      activitySummary,
      commandSummary,
      modViewSummary: modViewResult.summary,
    }),
    notes: [
      "Discord Audit Log يعرض آخر السجلات المتاحة للبوت حسب صلاحياته وحدود Discord.",
      "أرقام الرسائل واللينكات والصور جاية من Discord Mod View search وقد تتأخر حسب فهرسة Discord وصلاحيات البوت.",
      "لو بوت خارجي نفذ أمر والـ reason فيه ID العضو، الصفحة بتحسبه كتنفيذ عن طريق العضو.",
      "لو بوت خارجي زي Dyno ماكتبش المنفذ في reason، البوت يربط الحدث برسالة الأمر النصية القريبة لو كان شايفها وقتها.",
      "الأوامر المكتوبة زي !ban بتظهر كأمر غير مؤكد، ومش بتتحسب كعقوبة إلا لو اتربطت بحدث Discord Audit Log فعلي.",
      ...modViewResult.notes,
      ...discordResult.notes,
    ],
    userId,
  };
}

async function localAuditEvents(guildId, userId, repository) {
  if (!repository?.userActivity) return [];
  const rows = await repository.userActivity(guildId, userId, 500).catch(() => []);
  return rows
    .filter((row) => row.action !== "MESSAGE_CREATE")
    .map((row) => {
      const isJoin = row.action === "GUILD_MEMBER_JOIN";
      const isLeave = row.action === "GUILD_MEMBER_LEAVE";
      const metadata = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
      return {
        actor: userEntity(row.actorId, metadata.actorName ?? metadata.username),
        category: isJoin || isLeave ? "join_leave" : (metadata.category ?? "tempvc"),
        createdAt: row.createdAt,
        details: localActionDetails(row.action, metadata),
        id: `local:${row.id}`,
        label: localActionLabel(row.action, metadata),
        meta: metadata,
        reason: "",
        relation: row.actorId === userId ? "actor" : "target",
        source: "Internal Log",
        target: userEntity(row.targetId, metadata.targetName ?? metadata.username),
        type: row.action,
      };
    });
}

async function localActivitySummary(guildId, userId, repository) {
  if (!repository?.activitySummary) return {};
  return repository.activitySummary(guildId, userId).catch(() => ({}));
}

async function commandUsageEvents(guildId, user, repository) {
  if (!repository?.userActivity) return [];
  const rows = await repository.userActivity(guildId, user.id, 100).catch(() => []);
  return rows.map((row) => ({
    actor: userEntity(row.userId, userName(user)),
    category: "command",
    createdAt: row.createdAt,
    details: `${row.success ? "نجح" : "فشل"} | ${formatNumber(row.durationMs)}ms`,
    id: `command:${row.id}`,
    label: `استخدم ${commandDisplayName(row.command)}`,
    meta: { command: row.command, success: row.success },
    reason: "",
    relation: "actor",
    source: "Command Usage",
    target: userEntity(row.userId, userName(user)),
    type: "COMMAND_USAGE",
  }));
}

async function commandUsageSummary(guildId, userId, repository) {
  if (!repository?.summaryForUser) return {};
  return repository.summaryForUser(guildId, userId).catch(() => ({}));
}

const searchCache = new Map();

async function modViewMessageSummary(guild, userId) {
  // Discord message search endpoints require OAuth2 user tokens and are forbidden for bot tokens.
  return {
    notes: [],
    summary: emptyModViewSummary(),
  };
}

async function modViewDirectSearchSummary(rest, guildId, userId) {
  try {
    const [messages, links, images] = await Promise.all([
      messageSearchTotal(rest, guildId, userId),
      messageSearchTotal(rest, guildId, userId, "link"),
      messageSearchTotal(rest, guildId, userId, "image"),
    ]);
    return {
      ok: true,
      summary: { images, links, messages },
    };
  } catch {
    return { ok: false, summary: emptyModViewSummary() };
  }
}

async function messageSearchTotal(rest, guildId, userId, has = null) {
  const response = await rest.get(`/guilds/${guildId}/messages/search`, {
    query: messageSearchQuery(userId, has),
  });
  if (response?.code === 110000) throw new Error("Discord message search is indexing.");
  return Number(response?.total_results ?? 0);
}

function messageSearchQuery(userId, has = null) {
  const query = new URLSearchParams();
  query.append("author_id", userId);
  query.append("include_nsfw", "true");
  query.append("limit", "1");
  query.append("sort_by", "timestamp");
  query.append("sort_order", "desc");
  if (has) query.append("has", has);
  return query;
}

function modViewSearchBody(userId) {
  const base = {
    author_id: [userId],
    limit: 1,
    sort_by: "timestamp",
    sort_order: "desc",
  };
  return {
    include_nsfw: true,
    tabs: {
      [MESSAGE_SEARCH_TABS.messages]: base,
      [MESSAGE_SEARCH_TABS.links]: { ...base, has: ["link"] },
      [MESSAGE_SEARCH_TABS.images]: { ...base, has: ["image"] },
    },
    track_exact_total_hits: true,
  };
}

function modViewSummaryFromResponse(response) {
  return {
    images: tabTotal(response, MESSAGE_SEARCH_TABS.images),
    links: tabTotal(response, MESSAGE_SEARCH_TABS.links),
    messages: tabTotal(response, MESSAGE_SEARCH_TABS.messages),
  };
}

function tabTotal(response, key) {
  return Number(response?.tabs?.[key]?.total_results ?? 0);
}

function emptyModViewSummary() {
  return { images: 0, links: 0, messages: 0 };
}

async function discordAuditEvents(guild, userId, localEvents = []) {
  const events = [];
  const notes = [];
  const seen = new Set();
  const commandHints = localEvents.filter((event) => event.type === "EXTERNAL_MOD_COMMAND");

  try {
    const [generalLogsResult, userLogsResult] = await Promise.allSettled([
      guild.fetchAuditLogs({ limit: 100 }),
      guild.fetchAuditLogs({ limit: 100, user: userId }),
    ]);

    const allEntries = [];
    if (generalLogsResult.status === "fulfilled" && generalLogsResult.value?.entries) {
      allEntries.push(...generalLogsResult.value.entries.values());
    }
    if (userLogsResult.status === "fulfilled" && userLogsResult.value?.entries) {
      allEntries.push(...userLogsResult.value.entries.values());
    }

    if (
      generalLogsResult.status === "rejected" &&
      userLogsResult.status === "rejected"
    ) {
      notes.push("لم أستطع قراءة Discord Audit Log. تأكد أن البوت يمتلك صلاحية View Audit Log.");
    }

    for (const entry of allEntries) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      const event = await normalizeDiscordEntry(guild, entry, userId, commandHints);
      if (event) events.push(event);
    }
  } catch {
    notes.push("تعذر جلب سجلات التدقيق من Discord.");
  }

  return { events, notes };
}

async function normalizeDiscordEntry(guild, entry, userId, commandHints = []) {
  const targetId = entry.targetId ?? entry.target?.id ?? null;
  const executorId = entry.executorId ?? entry.executor?.id ?? null;
  const reasonIds = idsFromReason(entry.reason);
  const reasonActorId = entry.executor?.bot ? reasonActorIdFrom(entry, userId, reasonIds) : null;
  const classification = classifyDiscordAction(entry);
  const commandHint =
    entry.executor?.bot && !reasonActorId
      ? matchingCommandHint(commandHints, targetId, classification, entry.createdAt)
      : null;
  const related =
    targetId === userId ||
    executorId === userId ||
    reasonActorId === userId ||
    commandHint?.actor?.id === userId ||
    (targetId === userId && Boolean(reasonActorId)) ||
    (targetId === userId && Boolean(commandHint)) ||
    (targetId !== userId && reasonIds.includes(userId));
  if (!related) return null;

  const effectiveActor = reasonActorId
    ? await userEntityFromGuild(guild, reasonActorId, "من reason")
    : commandHint?.actor?.id
      ? await userEntityFromGuild(guild, commandHint.actor.id, commandHint.actor.name)
      : userEntity(executorId, userName(entry.executor), avatarUrlFor(entry.executor));
  const relation =
    targetId === userId ? "target" : effectiveActor.id === userId ? "actor" : "reason";
  const viaCommand = Boolean(commandHint && !reasonActorId);

  return {
    actor: effectiveActor,
    category: classification.category,
    createdAt: entry.createdAt ?? snowflakeDate(entry.id),
    details: withCommandHintDetails(classification.details, commandHint),
    id: `discord:${entry.id}`,
    label: classification.label,
    meta: classification.meta ?? {},
    reason: entry.reason ?? "",
    relation,
    source: reasonActorId
      ? "Discord Audit Log - via bot reason"
      : viaCommand
        ? "Discord Audit Log - via command message"
        : "Discord Audit Log",
    target: entityFromTarget(entry.target, targetId),
    type: AuditLogEvent[entry.action] ?? String(entry.action),
  };
}

function reasonActorIdFrom(entry, userId, reasonIds) {
  if (!reasonIds.length) return null;
  const targetId = entry.targetId ?? entry.target?.id ?? null;
  if (targetId === userId) {
    return reasonIds.find((id) => id !== userId && id !== entry.executorId) ?? null;
  }
  return reasonIds.includes(userId) ? userId : null;
}

function matchingCommandHint(commandHints, targetId, classification, createdAt) {
  if (!targetId || !commandHints.length) return null;
  const eventTime = timestamp(createdAt ?? new Date());
  const matches = commandHints
    .filter((hint) => {
      if (hint.target?.id !== targetId) return false;
      const hintCategory = hint.meta?.commandCategory ?? hint.meta?.category ?? hint.category;
      if (!categoryMatchesHint(hintCategory, classification.category)) return false;
      const diff = Math.abs(eventTime - timestamp(hint.createdAt));
      return diff <= 90_000;
    })
    .sort(
      (left, right) =>
        Math.abs(eventTime - timestamp(left.createdAt)) -
        Math.abs(eventTime - timestamp(right.createdAt)),
    );
  return matches[0] ?? null;
}

function categoryMatchesHint(hintCategory, auditCategory) {
  if (hintCategory === auditCategory) return true;
  if (hintCategory === "moderation" && ["kick", "ban", "timeout", "role"].includes(auditCategory)) {
    return true;
  }
  return false;
}

function withCommandHintDetails(details, commandHint) {
  if (!commandHint) return details;
  const command = commandHint.meta?.command ? `!${commandHint.meta.command}` : "external command";
  const channel = commandHint.meta?.channelId ? `channel ${commandHint.meta.channelId}` : "";
  return [details, `اتلقط من رسالة أمر: ${command} ${channel}`].filter(Boolean).join(" | ");
}

function classifyDiscordAction(entry) {
  const action = entry.action;
  if (action === AuditLogEvent.MemberKick) return simple("kick", "طرد عضو", "Kick");
  if (action === AuditLogEvent.MemberBanAdd) return simple("ban", "حظر عضو", "Ban Add");
  if (action === AuditLogEvent.MemberBanRemove) return simple("ban", "فك حظر عضو", "Ban Remove");
  if (action === AuditLogEvent.MemberRoleUpdate) return memberRoleAction(entry);
  if (action === AuditLogEvent.MemberUpdate) return memberUpdateAction(entry);
  if (action === AuditLogEvent.MemberMove) return simple("moderation", "نقل عضو", "Member Move");
  if (action === AuditLogEvent.MemberDisconnect)
    return simple("moderation", "فصل عضو من الصوت", "Member Disconnect");
  if (action === AuditLogEvent.MessageDelete)
    return simple("message", "مسح رسالة", extraCount(entry, "Message Delete"));
  if (action === AuditLogEvent.MessageBulkDelete)
    return simple("message", "مسح رسائل كتير", extraCount(entry, "Bulk Message Delete"));
  if (action === AuditLogEvent.MessagePin) return simple("message", "تثبيت رسالة", "Message Pin");
  if (action === AuditLogEvent.MessageUnpin)
    return simple("message", "إلغاء تثبيت رسالة", "Message Unpin");
  if (
    [
      AuditLogEvent.StickerCreate,
      AuditLogEvent.StickerUpdate,
      AuditLogEvent.StickerDelete,
    ].includes(action)
  ) {
    return simple("sticker", stickerLabel(action), changeDetails(entry));
  }
  if (
    [AuditLogEvent.EmojiCreate, AuditLogEvent.EmojiUpdate, AuditLogEvent.EmojiDelete].includes(
      action,
    )
  ) {
    return simple("sticker", emojiLabel(action), changeDetails(entry));
  }
  if (
    [AuditLogEvent.RoleCreate, AuditLogEvent.RoleUpdate, AuditLogEvent.RoleDelete].includes(action)
  ) {
    return simple("server", roleLabel(action), changeDetails(entry));
  }
  if (
    [
      AuditLogEvent.ChannelCreate,
      AuditLogEvent.ChannelUpdate,
      AuditLogEvent.ChannelDelete,
    ].includes(action)
  ) {
    return simple("server", channelLabel(action), changeDetails(entry));
  }
  if (
    [
      AuditLogEvent.ChannelOverwriteCreate,
      AuditLogEvent.ChannelOverwriteUpdate,
      AuditLogEvent.ChannelOverwriteDelete,
    ].includes(action)
  ) {
    return simple("server", "تعديل صلاحيات روم", changeDetails(entry));
  }
  if (
    [AuditLogEvent.InviteCreate, AuditLogEvent.InviteUpdate, AuditLogEvent.InviteDelete].includes(
      action,
    )
  ) {
    return simple("server", inviteLabel(action), changeDetails(entry));
  }
  if (
    [
      AuditLogEvent.WebhookCreate,
      AuditLogEvent.WebhookUpdate,
      AuditLogEvent.WebhookDelete,
    ].includes(action)
  ) {
    return simple("server", webhookLabel(action), changeDetails(entry));
  }
  if (
    [AuditLogEvent.ThreadCreate, AuditLogEvent.ThreadUpdate, AuditLogEvent.ThreadDelete].includes(
      action,
    )
  ) {
    return simple("server", threadLabel(action), changeDetails(entry));
  }
  if (
    [
      AuditLogEvent.AutoModerationBlockMessage,
      AuditLogEvent.AutoModerationFlagToChannel,
      AuditLogEvent.AutoModerationUserCommunicationDisabled,
    ].includes(action)
  ) {
    return simple("moderation", "AutoMod", changeDetails(entry));
  }
  return simple("server", "حدث إداري", changeDetails(entry));
}

function memberUpdateAction(entry) {
  const changes = auditChanges(entry);
  const timeout = changes.find((change) => change.key === "communication_disabled_until");
  if (timeout) {
    if (timeout.new)
      return simple("timeout", "إعطاء Timeout", `حتى ${formatDateTime(timeout.new)}`);
    return simple("timeout", "فك Timeout", "تم إزالة timeout");
  }
  return simple("moderation", "تعديل عضو", changeDetails(entry));
}

function memberRoleAction(entry) {
  const changes = auditChanges(entry);
  const added = roleChanges(changes.find((change) => change.key === "$add")?.new);
  const removed = roleChanges(changes.find((change) => change.key === "$remove")?.new);
  if (added.length) {
    return simple("role", "إضافة رول", roleChangeDetails("اتضاف", added), { roles: added });
  }
  if (removed.length) {
    return simple("role", "إزالة رول", roleChangeDetails("اتشال", removed), { roles: removed });
  }
  return simple("role", "تعديل رولات", changeDetails(entry));
}

function auditMetrics(events, userId, summaries = {}) {
  const activitySummary = summaries.activitySummary ?? {};
  const commandSummary = summaries.commandSummary ?? {};
  const modViewSummary = summaries.modViewSummary ?? {};
  const hasActivitySummary = Object.keys(activitySummary).length > 0;
  const hasCommandSummary = typeof commandSummary.total === "number";
  const metrics = {
    bansGiven: 0,
    bansReceived: 0,
    cameraOff: countSummary(activitySummary, "VOICE_CAMERA_OFF"),
    cameraOn: countSummary(activitySummary, "VOICE_CAMERA_ON"),
    commandFailures: Number(commandSummary.failed ?? 0),
    commandsUsed: Number(commandSummary.total ?? 0),
    events: events.length,
    imagesSent: countSummary(modViewSummary, "images"),
    joins: 0,
    kicksGiven: 0,
    kicksReceived: 0,
    leaves: 0,
    linksSent: countSummary(modViewSummary, "links"),
    messageDeletes: 0,
    messagesSent: countSummary(modViewSummary, "messages"),
    rolesGiven: 0,
    rolesReceived: 0,
    rolesLost: 0,
    rolesRemoved: 0,
    selfDeafens: countSummary(activitySummary, "VOICE_SELF_DEAFEN"),
    selfMutes: countSummary(activitySummary, "VOICE_SELF_MUTE"),
    serverDeafensGiven: countSummary(activitySummary, "VOICE_SERVER_DEAFEN_GIVEN"),
    serverDeafensReceived: countSummary(activitySummary, "VOICE_SERVER_DEAFEN_RECEIVED"),
    serverMutesGiven: countSummary(activitySummary, "VOICE_SERVER_MUTE_GIVEN"),
    serverMutesReceived: countSummary(activitySummary, "VOICE_SERVER_MUTE_RECEIVED"),
    stickerChanges: 0,
    streamStarts: countSummary(activitySummary, "VOICE_STREAM_START"),
    timeoutsGiven: 0,
    timeoutsReceived: 0,
    voiceJoins: countSummary(activitySummary, "VOICE_JOIN"),
    voiceLeaves: countSummary(activitySummary, "VOICE_LEAVE"),
    voiceMoves: countSummary(activitySummary, "VOICE_MOVE"),
  };

  for (const event of events) {
    const acted =
      event.actor?.id === userId || event.relation === "actor" || event.relation === "reason";
    const targeted = event.target?.id === userId || event.relation === "target";
    if (event.type === "GUILD_MEMBER_JOIN") metrics.joins += 1;
    if (event.type === "GUILD_MEMBER_LEAVE") metrics.leaves += 1;
    if (event.category === "kick" && acted) metrics.kicksGiven += 1;
    if (event.category === "kick" && targeted) metrics.kicksReceived += 1;
    if (event.category === "ban" && event.label === "حظر عضو" && acted) metrics.bansGiven += 1;
    if (event.category === "ban" && event.label === "حظر عضو" && targeted)
      metrics.bansReceived += 1;
    if (event.category === "timeout" && event.label === "إعطاء Timeout" && acted)
      metrics.timeoutsGiven += 1;
    if (event.category === "timeout" && event.label === "إعطاء Timeout" && targeted)
      metrics.timeoutsReceived += 1;
    if (event.category === "role" && event.label === "إضافة رول" && acted) metrics.rolesGiven += 1;
    if (event.category === "role" && event.label === "إضافة رول" && targeted)
      metrics.rolesReceived += 1;
    if (event.category === "role" && event.label === "إزالة رول" && acted)
      metrics.rolesRemoved += 1;
    if (event.category === "role" && event.label === "إزالة رول" && targeted)
      metrics.rolesLost += 1;
    if (!hasCommandSummary && event.type === "COMMAND_USAGE" && acted) {
      metrics.commandsUsed += 1;
      if (event.meta?.success === false) metrics.commandFailures += 1;
    }
    if (
      event.category === "message" &&
      acted &&
      ["مسح رسالة", "مسح رسائل كتير"].includes(event.label)
    )
      metrics.messageDeletes += 1;
    if (!hasActivitySummary && event.type === "VOICE_JOIN" && acted) metrics.voiceJoins += 1;
    if (!hasActivitySummary && event.type === "VOICE_LEAVE" && acted) metrics.voiceLeaves += 1;
    if (!hasActivitySummary && event.type === "VOICE_MOVE" && acted) metrics.voiceMoves += 1;
    if (!hasActivitySummary && event.type === "VOICE_CAMERA_ON" && acted) metrics.cameraOn += 1;
    if (!hasActivitySummary && event.type === "VOICE_CAMERA_OFF" && acted) metrics.cameraOff += 1;
    if (!hasActivitySummary && event.type === "VOICE_STREAM_START" && acted)
      metrics.streamStarts += 1;
    if (!hasActivitySummary && event.type === "VOICE_SELF_MUTE" && acted) metrics.selfMutes += 1;
    if (!hasActivitySummary && event.type === "VOICE_SELF_DEAFEN" && acted)
      metrics.selfDeafens += 1;
    if (!hasActivitySummary && event.type === "VOICE_SERVER_MUTE" && acted)
      metrics.serverMutesGiven += 1;
    if (!hasActivitySummary && event.type === "VOICE_SERVER_MUTE" && targeted)
      metrics.serverMutesReceived += 1;
    if (!hasActivitySummary && event.type === "VOICE_SERVER_DEAFEN" && acted)
      metrics.serverDeafensGiven += 1;
    if (!hasActivitySummary && event.type === "VOICE_SERVER_DEAFEN" && targeted)
      metrics.serverDeafensReceived += 1;
    if (event.category === "sticker" && acted) metrics.stickerChanges += 1;
  }

  return metrics;
}

function simple(category, label, details, meta = {}) {
  return { category, details, label, meta };
}

function localActionLabel(action, metadata = {}) {
  if (action === "GUILD_MEMBER_JOIN") return "دخل السيرفر";
  if (action === "GUILD_MEMBER_LEAVE") return "خرج من السيرفر";
  if (action === "GUILD_MEMBER_ROLE_ADD") return "إضافة رول";
  if (action === "GUILD_MEMBER_ROLE_REMOVE") return "إزالة رول";
  if (action === "MESSAGE_CREATE") return "رسالة";
  if (action === "VOICE_JOIN") return "دخل روم صوتي";
  if (action === "VOICE_LEAVE") return "خرج من روم صوتي";
  if (action === "VOICE_MOVE") return "نقل روم صوتي";
  if (action === "VOICE_CAMERA_ON") return "فتح كاميرا";
  if (action === "VOICE_CAMERA_OFF") return "قفل كاميرا";
  if (action === "VOICE_STREAM_START") return "بدأ Stream";
  if (action === "VOICE_STREAM_STOP") return "قفل Stream";
  if (action === "VOICE_SELF_MUTE") return "عمل لنفسه Mute";
  if (action === "VOICE_SELF_UNMUTE") return "فك Mute لنفسه";
  if (action === "VOICE_SELF_DEAFEN") return "عمل لنفسه Deafen";
  if (action === "VOICE_SELF_UNDEAFEN") return "فك Deafen لنفسه";
  if (action === "VOICE_SERVER_MUTE") return "عمل Mute لعضو";
  if (action === "VOICE_SERVER_UNMUTE") return "فك Mute من عضو";
  if (action === "VOICE_SERVER_DEAFEN") return "عمل Deafen لعضو";
  if (action === "VOICE_SERVER_UNDEAFEN") return "فك Deafen من عضو";
  if (action === "EXTERNAL_MOD_COMMAND")
    return `أمر مكتوب غير مؤكد: !${metadata.command ?? "moderation"}`;
  return action.replaceAll("_", " ");
}

function localActionDetails(action, metadata = {}) {
  if (action === "MESSAGE_CREATE") {
    return channelDetails("في", metadata);
  }
  if (action === "EXTERNAL_MOD_COMMAND") {
    const command = metadata.content || `!${metadata.command ?? "moderation"}`;
    const target = metadata.targetToken ? ` | الهدف: ${metadata.targetToken}` : "";
    return `أمر مكتوب فقط، لا يتحسب كإجراء فعلي إلا لو Audit Log أكده | ${command}${target}`;
  }
  if (action === "VOICE_MOVE") {
    const from = metadata.fromChannelName || metadata.fromChannelId || "غير معروف";
    const to = metadata.toChannelName || metadata.toChannelId || "غير معروف";
    return `من ${from} إلى ${to}`;
  }
  if (action.startsWith("VOICE_")) {
    return channelDetails("الروم", metadata) || metadataDetails(metadata);
  }
  return metadataDetails(metadata);
}

function channelDetails(prefix, metadata = {}) {
  const channel = metadata.channelName || metadata.channelId;
  if (!channel) return "";
  return `${prefix}: ${channel}${metadata.channelId && metadata.channelName ? ` (${metadata.channelId})` : ""}`;
}

function auditChanges(entry) {
  if (Array.isArray(entry.changes)) return entry.changes;
  if (entry.changes?.values) return [...entry.changes.values()];
  return [];
}

function changeDetails(entry) {
  const changes = auditChanges(entry)
    .slice(0, 5)
    .map((change) => change.key)
    .filter(Boolean);
  return changes.length ? `تغييرات: ${changes.join(", ")}` : "";
}

function roleChanges(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((role) => ({
      id: role.id ?? null,
      name: role.name || role.id || String(role),
    }))
    .filter((role) => role.name);
}

function roleChangeDetails(action, roles) {
  return roles.map((role) => `${action}: ${role.name}${role.id ? ` (${role.id})` : ""}`).join(", ");
}

function metadataDetails(metadata) {
  if (!metadata || typeof metadata !== "object") return "";
  return Object.entries(metadata)
    .filter(([key, value]) => !["roles"].includes(key) && value !== null && value !== undefined)
    .slice(0, 4)
    .map(([key, value]) => `${key}: ${metadataValue(value)}`)
    .join(" | ");
}

function metadataValue(value) {
  if (Array.isArray(value)) return `${value.length} items`;
  if (value && typeof value === "object") return JSON.stringify(value).slice(0, 120);
  return String(value);
}

function countSummary(summary, key) {
  return Number(summary?.[key] ?? 0);
}

function commandDisplayName(command) {
  const value = String(command ?? "command");
  if (value.startsWith("prefix:")) return `!${value.slice("prefix:".length)}`;
  return `/${value}`;
}

function extraCount(entry, fallback) {
  const count = entry.extra?.count;
  return count ? `${fallback} - count ${count}` : fallback;
}

function idsFromReason(reason) {
  const text = String(reason ?? "");
  const ids = new Set();
  for (const match of text.matchAll(MENTION_PATTERN)) ids.add(match[1]);
  for (const match of text.matchAll(ID_PATTERN)) ids.add(match[0]);
  return [...ids];
}

function entityFromTarget(target, fallbackId) {
  if (!target) return userEntity(fallbackId, fallbackId ? `ID ${fallbackId}` : "غير معروف");
  return {
    avatarUrl: avatarUrlFor(target),
    id: target.id ?? fallbackId ?? null,
    name: userName(target) || target.name || target.title || target.id || "غير معروف",
    type: target.constructor?.name ?? "Target",
  };
}

function userEntityFromGuild(guild, id, fallbackName) {
  const member = guild.members.cache.get(id);
  const user = member?.user ?? guild.client?.users?.cache.get(id);
  return userEntity(
    id,
    userName(member) || userName(user) || fallbackName,
    avatarUrlFor(member ?? user),
  );
}

function userEntity(id, name, avatarUrl = null) {
  return {
    avatarUrl,
    id: id ?? null,
    name: name || (id ? `ID ${id}` : "غير معروف"),
    type: "User",
  };
}

function userName(user) {
  return user?.displayName || user?.globalName || user?.username || user?.tag || user?.name || null;
}

function avatarUrlFor(entity) {
  return entity?.displayAvatarURL?.({ extension: "png", size: 128 }) ?? null;
}

function snowflakeDate(id) {
  try {
    return new Date(Number((BigInt(id) >> 22n) + DISCORD_EPOCH));
  } catch {
    return new Date();
  }
}

function timestamp(value) {
  return value instanceof Date ? value.getTime() : new Date(value).getTime() || 0;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toISOString().replace("T", " ").slice(0, 16);
}

function stickerLabel(action) {
  if (action === AuditLogEvent.StickerCreate) return "إضافة Sticker";
  if (action === AuditLogEvent.StickerUpdate) return "تعديل Sticker";
  return "حذف Sticker";
}

function emojiLabel(action) {
  if (action === AuditLogEvent.EmojiCreate) return "إضافة Emoji";
  if (action === AuditLogEvent.EmojiUpdate) return "تعديل Emoji";
  return "حذف Emoji";
}

function roleLabel(action) {
  if (action === AuditLogEvent.RoleCreate) return "إنشاء رول";
  if (action === AuditLogEvent.RoleUpdate) return "تعديل رول";
  return "حذف رول";
}

function channelLabel(action) {
  if (action === AuditLogEvent.ChannelCreate) return "إنشاء روم";
  if (action === AuditLogEvent.ChannelUpdate) return "تعديل روم";
  return "حذف روم";
}

function inviteLabel(action) {
  if (action === AuditLogEvent.InviteCreate) return "إنشاء Invite";
  if (action === AuditLogEvent.InviteUpdate) return "تعديل Invite";
  return "حذف Invite";
}

function webhookLabel(action) {
  if (action === AuditLogEvent.WebhookCreate) return "إنشاء Webhook";
  if (action === AuditLogEvent.WebhookUpdate) return "تعديل Webhook";
  return "حذف Webhook";
}

function threadLabel(action) {
  if (action === AuditLogEvent.ThreadCreate) return "إنشاء Thread";
  if (action === AuditLogEvent.ThreadUpdate) return "تعديل Thread";
  return "حذف Thread";
}

module.exports = {
  buildUserAuditProfile,
};
