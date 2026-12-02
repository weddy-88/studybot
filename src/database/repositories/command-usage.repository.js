class CommandUsageRepository {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async record(input) {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.upsert({
        where: { id: input.userId },
        create: { id: input.userId },
        update: {},
      });
      if (input.guildId) {
        await transaction.guild.upsert({
          where: { id: input.guildId },
          create: { id: input.guildId },
          update: {},
        });
      }
      await transaction.commandUsage.create({ data: input });
    });
  }

  countForGuild(guildId) {
    return this.prisma.commandUsage.count({ where: { guildId } });
  }

  recentForGuild(guildId, take = 10) {
    return this.prisma.commandUsage.findMany({
      where: { guildId },
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  userActivity(guildId, userId, take = 100) {
    return this.prisma.commandUsage.findMany({
      where: { guildId, userId },
      orderBy: { createdAt: "desc" },
      take: Math.max(1, Math.min(Number(take) || 100, 500)),
    });
  }

  async summaryForUser(guildId, userId) {
    const [total, failed] = await Promise.all([
      this.prisma.commandUsage.count({ where: { guildId, userId } }),
      this.prisma.commandUsage.count({ where: { guildId, userId, success: false } }),
    ]);
    return { failed, total };
  }
}

module.exports = { CommandUsageRepository };
