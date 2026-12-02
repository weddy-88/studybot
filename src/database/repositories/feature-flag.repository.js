class FeatureFlagRepository {
  constructor(prisma) {
    this.prisma = prisma;
  }

  find(key, guildId) {
    return this.prisma.featureFlag.findUnique({
      where: { scope_key: { scope: guildId ?? "GLOBAL", key } },
    });
  }
}

module.exports = { FeatureFlagRepository };
