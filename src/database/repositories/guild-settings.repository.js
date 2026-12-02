class GuildSettingsRepository {
  constructor(prisma) {
    this.prisma = prisma;
  }

  find(guildId) {
    return this.prisma.guildSettings.findUnique({ where: { guildId } });
  }

  async ensure(guildId, guildName) {
    await this.prisma.guild.upsert({
      where: { id: guildId },
      create: { id: guildId, ...(guildName ? { name: guildName } : {}) },
      update: guildName ? { name: guildName } : {},
    });
    return this.prisma.guildSettings.upsert({
      where: { guildId },
      create: { guildId },
      update: {},
    });
  }

  async update(guildId, values) {
    await this.ensure(guildId);
    return this.prisma.guildSettings.update({ where: { guildId }, data: values });
  }
}

module.exports = { GuildSettingsRepository };
