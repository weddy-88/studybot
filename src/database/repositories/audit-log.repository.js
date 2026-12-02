class AuditLogRepository {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async create(input) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.guild.upsert({
        where: { id: input.guildId },
        create: { id: input.guildId },
        update: {},
      });
      if (input.actorId) {
        await transaction.user.upsert({
          where: { id: input.actorId },
          create: { id: input.actorId },
          update: {},
        });
      }
      return transaction.auditLog.create({ data: input });
    });
  }

  recent(guildId, take = 20) {
    return this.prisma.auditLog.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  userActivity(guildId, userId, take = 500) {
    return this.prisma.auditLog.findMany({
      where: {
        guildId,
        OR: [{ actorId: userId }, { targetId: userId }],
      },
      orderBy: { createdAt: "desc" },
      take: Math.max(1, Math.min(Number(take) || 500, 1000)),
    });
  }

  async activitySummary(guildId, userId) {
    const actionCounts = [
      "VOICE_JOIN",
      "VOICE_LEAVE",
      "VOICE_MOVE",
      "VOICE_CAMERA_ON",
      "VOICE_CAMERA_OFF",
      "VOICE_STREAM_START",
      "VOICE_STREAM_STOP",
      "VOICE_SELF_MUTE",
      "VOICE_SELF_UNMUTE",
      "VOICE_SELF_DEAFEN",
      "VOICE_SELF_UNDEAFEN",
    ];
    const actorCounts = ["VOICE_SERVER_MUTE", "VOICE_SERVER_DEAFEN"];
    const targetCounts = ["VOICE_SERVER_MUTE", "VOICE_SERVER_DEAFEN"];
    const entries = await Promise.all([
      ...actionCounts.map(async (action) => [
        action,
        await this.prisma.auditLog.count({
          where: { action, guildId, OR: [{ actorId: userId }, { targetId: userId }] },
        }),
      ]),
      ...actorCounts.map(async (action) => [
        `${action}_GIVEN`,
        await this.prisma.auditLog.count({ where: { action, actorId: userId, guildId } }),
      ]),
      ...targetCounts.map(async (action) => [
        `${action}_RECEIVED`,
        await this.prisma.auditLog.count({ where: { action, guildId, targetId: userId } }),
      ]),
    ]);
    return Object.fromEntries(entries);
  }

  async memberFlowByDay(guildId, { days = 7, now = new Date() } = {}) {
    const dayCount = Math.max(1, Math.min(Number(days) || 7, 14));
    const end = utcDayStart(now);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (dayCount - 1));

    const rows = await this.prisma.auditLog.findMany({
      where: {
        guildId,
        action: { in: ["GUILD_MEMBER_JOIN", "GUILD_MEMBER_LEAVE"] },
        createdAt: { gte: start },
      },
      select: { action: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });

    const buckets = new Map();
    for (let index = 0; index < dayCount; index += 1) {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + index);
      buckets.set(dayKey(date), {
        date: dayKey(date),
        joined: 0,
        left: 0,
      });
    }

    for (const row of rows) {
      const bucket = buckets.get(dayKey(row.createdAt));
      if (!bucket) continue;
      if (row.action === "GUILD_MEMBER_JOIN") bucket.joined += 1;
      if (row.action === "GUILD_MEMBER_LEAVE") bucket.left += 1;
    }

    return [...buckets.values()];
  }
}

function utcDayStart(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

module.exports = { AuditLogRepository };
