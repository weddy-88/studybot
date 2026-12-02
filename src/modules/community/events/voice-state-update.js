const { AuditLogEvent, Events } = require("discord.js");

const ID_PATTERN = /\b\d{17,20}\b/g;
const MENTION_PATTERN = /<@!?(\d{17,20})>/g;

module.exports = {
  event: Events.VoiceStateUpdate,
  async execute(app, oldState, newState) {
    const state = newState.guild ? newState : oldState;
    if (!state.guild || state.member?.user?.bot) return;

    await persistChannelMovement(app, oldState, newState);
    await persistSelfVoiceToggles(app, oldState, newState);
    await persistServerVoiceToggles(app, oldState, newState);
  },
};

async function persistChannelMovement(app, oldState, newState) {
  if (oldState.channelId === newState.channelId) return;
  if (!oldState.channelId && newState.channelId) {
    await persistVoiceEvent(app, newState, "VOICE_JOIN", channelMeta(newState));
    return;
  }
  if (oldState.channelId && !newState.channelId) {
    await persistVoiceEvent(app, newState, "VOICE_LEAVE", channelMeta(oldState));
    return;
  }
  await persistVoiceEvent(app, newState, "VOICE_MOVE", {
    fromChannelId: oldState.channelId,
    fromChannelName: oldState.channel?.name ?? null,
    toChannelId: newState.channelId,
    toChannelName: newState.channel?.name ?? null,
  });
}

async function persistSelfVoiceToggles(app, oldState, newState) {
  const changes = [
    [oldState.selfVideo, newState.selfVideo, "VOICE_CAMERA_ON", "VOICE_CAMERA_OFF"],
    [oldState.streaming, newState.streaming, "VOICE_STREAM_START", "VOICE_STREAM_STOP"],
    [oldState.selfMute, newState.selfMute, "VOICE_SELF_MUTE", "VOICE_SELF_UNMUTE"],
    [oldState.selfDeaf, newState.selfDeaf, "VOICE_SELF_DEAFEN", "VOICE_SELF_UNDEAFEN"],
  ];
  for (const [oldValue, newValue, enabledAction, disabledAction] of changes) {
    if (oldValue === newValue) continue;
    await persistVoiceEvent(app, newState, newValue ? enabledAction : disabledAction, {
      ...channelMeta(newState),
      actorId: newState.id,
    });
  }
}

async function persistServerVoiceToggles(app, oldState, newState) {
  const changes = [];
  if (oldState.serverMute !== newState.serverMute) {
    changes.push({
      action: newState.serverMute ? "VOICE_SERVER_MUTE" : "VOICE_SERVER_UNMUTE",
      auditKey: "mute",
    });
  }
  if (oldState.serverDeaf !== newState.serverDeaf) {
    changes.push({
      action: newState.serverDeaf ? "VOICE_SERVER_DEAFEN" : "VOICE_SERVER_UNDEAFEN",
      auditKey: "deaf",
    });
  }
  if (!changes.length) return;

  await delay(1200);
  const auditEntry = await recentMemberUpdateAuditEntry(
    newState,
    changes.map((change) => change.auditKey),
  );
  for (const change of changes) {
    await persistVoiceEvent(app, newState, change.action, channelMeta(newState), auditEntry);
  }
}

async function recentMemberUpdateAuditEntry(state, keys) {
  const keySet = new Set(keys);
  const logs = await state.guild
    .fetchAuditLogs({ limit: 6, type: AuditLogEvent.MemberUpdate })
    .catch(() => null);
  if (!logs) return null;
  const now = Date.now();
  return (
    [...logs.entries.values()].find((entry) => {
      const targetId = entry.targetId ?? entry.target?.id;
      if (targetId !== state.id) return false;
      if (Math.abs(now - auditEntryTimestamp(entry)) > 15_000) return false;
      return auditChanges(entry).some((change) => keySet.has(change.key));
    }) ?? null
  );
}

async function persistVoiceEvent(app, state, action, metadata = {}, auditEntry = null) {
  const executor = auditEntry?.executor;
  const reasonActorId = executor?.bot ? reasonActorIdFrom(auditEntry, state.id) : null;
  const actorId = metadata.actorId ?? reasonActorId ?? executor?.id ?? state.id;
  const actorName =
    metadata.actorName ??
    (reasonActorId
      ? await resolveUserName(state.guild, reasonActorId)
      : executor?.tag || executor?.username || userTag(state));

  await app.services.auditLogs
    ?.create({
      guildId: state.guild.id,
      actorId,
      action,
      targetId: state.id,
      metadata: {
        ...metadata,
        actorName,
        auditEntryId: auditEntry?.id ?? null,
        category: "voice",
        executorBotId: reasonActorId ? executor?.id : null,
        executorBotName: reasonActorId ? executor?.tag || executor?.username || null : null,
        reason: auditEntry?.reason ?? null,
        reasonActorId,
        targetName: userTag(state),
      },
    })
    .catch((error) =>
      app.logger.warn(
        { action, error, guildId: state.guild.id, memberId: state.id },
        "voice activity persistence failed",
      ),
    );
}

function channelMeta(state) {
  return {
    channelId: state.channelId,
    channelName: state.channel?.name ?? null,
  };
}

function auditChanges(entry) {
  if (Array.isArray(entry.changes)) return entry.changes;
  if (entry.changes?.values) return [...entry.changes.values()];
  return [];
}

function auditEntryTimestamp(entry) {
  if (entry.createdTimestamp) return entry.createdTimestamp;
  if (entry.createdAt instanceof Date) return entry.createdAt.getTime();
  return 0;
}

function reasonActorIdFrom(entry, targetId) {
  const ids = idsFromReason(entry?.reason);
  if (!ids.length) return null;
  return (
    ids.find((id) => id !== targetId && id !== entry?.executorId && id !== entry?.executor?.id) ??
    null
  );
}

function idsFromReason(reason) {
  const text = String(reason ?? "");
  const ids = new Set();
  for (const match of text.matchAll(MENTION_PATTERN)) ids.add(match[1]);
  for (const match of text.matchAll(ID_PATTERN)) ids.add(match[0]);
  return [...ids];
}

async function resolveUserName(guild, userId) {
  const cached = guild.client.users.cache.get(userId);
  if (cached) return cached.tag || cached.username || null;
  const user = await guild.client.users.fetch(userId).catch(() => null);
  return user?.tag || user?.username || null;
}

function userTag(state) {
  return (
    state.member?.user?.tag || state.member?.user?.username || state.member?.displayName || null
  );
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
