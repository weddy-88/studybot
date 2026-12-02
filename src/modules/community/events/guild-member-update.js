const { AuditLogEvent, Events } = require("discord.js");

const ID_PATTERN = /\b\d{17,20}\b/g;
const MENTION_PATTERN = /<@!?(\d{17,20})>/g;

module.exports = {
  event: Events.GuildMemberUpdate,
  async execute(app, oldMember, newMember) {
    const added = roleDiff(newMember, oldMember);
    const removed = roleDiff(oldMember, newMember);
    if (!added.length && !removed.length) return;

    await delay(1200);
    const auditEntry = await recentRoleAuditEntry(newMember, [...added, ...removed]);

    for (const role of added) {
      await persistRoleEvent(app, newMember, role, "GUILD_MEMBER_ROLE_ADD", auditEntry);
    }
    for (const role of removed) {
      await persistRoleEvent(app, newMember, role, "GUILD_MEMBER_ROLE_REMOVE", auditEntry);
    }
    await app.services.roleOwnerships?.handleBoosterRoleRemoval(newMember, removed, auditEntry);

    // Enforce active blacklist role constraints
    const blacklistService = app.services.blacklist;
    if (blacklistService && added.length > 0) {
      const active = await blacklistService.activeBlacklistForUser(
        newMember.guild.id,
        newMember.id,
      );
      if (active) {
        const addedRoleIds = added.map((r) => r.id);
        const rolesToRemove = [];

        if (active.type === "images" || active.type === "both") {
          if (addedRoleIds.includes("1382774870848307200")) {
            rolesToRemove.push("1382774870848307200");
          }
        }
        if (active.type === "links" || active.type === "both") {
          if (addedRoleIds.includes("1382774881195790478")) {
            rolesToRemove.push("1382774881195790478");
          }
        }

        if (rolesToRemove.length > 0) {
          await newMember.roles
            .remove(rolesToRemove, "Enforcing active blacklist constraint")
            .catch((err) => {
              app.logger.warn(
                { err, userId: newMember.id },
                "Failed to remove blacklisted role in GuildMemberUpdate",
              );
            });
        }
      }
    }

    // Enforce premium role ownership constraints
    const roleOwnershipService = app.services.roleOwnerships;
    if (roleOwnershipService && added.length > 0) {
      for (const addedRole of added) {
        const record = await roleOwnershipService.roleOwnership(newMember.guild.id, addedRole.id);
        if (record && record.type === "PREMIUM") {
          const isOwner = record.userId === newMember.id;
          if (!isOwner) {
            const limit = record.memberLimit ?? 1;
            if (limit === 1) {
              // Strictly only owner allowed
              await newMember.roles
                .remove(addedRole.id, "Premium role: exclusive to owner")
                .catch((err) => {
                  app.logger.warn(
                    { err, userId: newMember.id },
                    "Failed to remove premium role from non-owner",
                  );
                });
            } else {
              // Up to limit allowed
              const role = newMember.guild.roles.cache.get(addedRole.id);
              const currentCount = role ? role.members.size : 0;
              if (currentCount > limit) {
                await newMember.roles
                  .remove(addedRole.id, `Premium role occupancy limit exceeded (Max: ${limit})`)
                  .catch((err) => {
                    app.logger.warn(
                      { err, userId: newMember.id },
                      "Failed to enforce premium role occupancy limit",
                    );
                  });
              }
            }
          }
        }
      }
    }
  },
};

function roleDiff(leftMember, rightMember) {
  const rightIds = new Set(rightMember.roles.cache.keys());
  return [...leftMember.roles.cache.values()]
    .filter((role) => role.id !== leftMember.guild.id && !rightIds.has(role.id))
    .map((role) => ({ id: role.id, name: role.name }));
}

async function recentRoleAuditEntry(member, roles) {
  const roleIds = new Set(roles.map((role) => role.id));
  const logs = await member.guild
    .fetchAuditLogs({ limit: 6, type: AuditLogEvent.MemberRoleUpdate })
    .catch(() => null);
  if (!logs) return null;
  const now = Date.now();
  return (
    [...logs.entries.values()].find((entry) => {
      const targetId = entry.targetId ?? entry.target?.id;
      if (targetId !== member.id) return false;
      if (Math.abs(now - auditEntryTimestamp(entry)) > 15_000) return false;
      return auditEntryTouchesRole(entry, roleIds);
    }) ?? null
  );
}

function auditEntryTouchesRole(entry, roleIds) {
  const changes = Array.isArray(entry.changes)
    ? entry.changes
    : entry.changes?.values
      ? [...entry.changes.values()]
      : [];
  return changes.some((change) => {
    if (change.key !== "$add" && change.key !== "$remove") return false;
    return [change.new, change.old].some(
      (value) => Array.isArray(value) && value.some((role) => roleIds.has(role.id)),
    );
  });
}

function auditEntryTimestamp(entry) {
  if (entry.createdTimestamp) return entry.createdTimestamp;
  if (entry.createdAt instanceof Date) return entry.createdAt.getTime();
  return 0;
}

async function persistRoleEvent(app, member, role, action, auditEntry) {
  const executor = auditEntry?.executor;
  const reasonActorId = executor?.bot ? reasonActorIdFrom(auditEntry, member.id) : null;
  const actorId = reasonActorId ?? executor?.id ?? null;
  const actorName = reasonActorId
    ? await resolveUserName(member.guild, reasonActorId)
    : executor?.tag || executor?.username || null;
  await app.services.auditLogs
    ?.create({
      guildId: member.guild.id,
      actorId,
      action,
      targetId: member.id,
      metadata: {
        actorName,
        auditEntryId: auditEntry?.id ?? null,
        category: "role",
        executorBotId: reasonActorId ? executor?.id : null,
        executorBotName: reasonActorId ? executor?.tag || executor?.username || null : null,
        reason: auditEntry?.reason ?? null,
        reasonActorId,
        roleAction: action === "GUILD_MEMBER_ROLE_ADD" ? "add" : "remove",
        roles: [role],
        targetName: member.user.tag || member.user.username || null,
      },
    })
    .catch((error) =>
      app.logger.warn(
        { error, guildId: member.guild.id, memberId: member.id, roleId: role.id },
        "member role audit persistence failed",
      ),
    );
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

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
