class IgnoredEntityRepository {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async isIgnored(guildId, entityId, type) {
    const count = await this.prisma.ignoredEntity.count({
      where: { guildId, entityId, type },
    });
    return count > 0;
  }

  async isAnyChannelIgnored(guildId, channelIds) {
    const ids = uniqueIds(channelIds);
    if (!ids.length) return false;
    const count = await this.prisma.ignoredEntity.count({
      where: {
        guildId,
        type: "CHANNEL",
        entityId: { in: ids },
      },
    });
    return count > 0;
  }

  async isMemberIgnored(guildId, memberId) {
    if (!memberId) return false;
    return this.isIgnored(guildId, memberId, "MEMBER");
  }

  async add(guildId, entityId, type) {
    await this.prisma.guild.upsert({
      where: { id: guildId },
      create: { id: guildId },
      update: {},
    });
    return this.prisma.ignoredEntity.upsert({
      where: {
        guildId_type_entityId: { guildId, type, entityId },
      },
      create: { guildId, type, entityId },
      update: {},
    });
  }

  async remove(guildId, entityId, type) {
    return this.prisma.ignoredEntity.deleteMany({
      where: { guildId, type, entityId },
    });
  }

  async list(guildId) {
    return this.prisma.ignoredEntity.findMany({
      where: { guildId },
    });
  }
}

function uniqueIds(values) {
  return [...new Set((values ?? []).map((value) => String(value ?? "").trim()).filter(Boolean))];
}

module.exports = { IgnoredEntityRepository };
