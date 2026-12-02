class FeatureFlagService {
  constructor(repository) {
    this.repository = repository;
  }

  async isEnabled(key, guildId) {
    if (guildId) {
      const guildFlag = await this.repository.find(key, guildId);
      if (guildFlag) return guildFlag.enabled;
    }
    const globalFlag = await this.repository.find(key, null);
    return globalFlag?.enabled ?? false;
  }
}

module.exports = { FeatureFlagService };
