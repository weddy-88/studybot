class GuildSettingsService {
  constructor(repository) {
    this.repository = repository;
    this.cache = new Map();
  }

  async find(guildId) {
    if (this.cache.has(guildId)) return this.cache.get(guildId);
    const settings = await this.repository.find(guildId);
    this.cache.set(guildId, settings);
    return settings;
  }

  async ensure(guildId, guildName) {
    const settings = await this.repository.ensure(guildId, guildName);
    this.cache.set(guildId, settings);
    return settings;
  }

  async update(guildId, values) {
    const settings = await this.repository.update(guildId, values);
    this.cache.set(guildId, settings);
    return settings;
  }

  async prefixFor(guildId, fallback) {
    if (!guildId) return fallback;
    return (await this.find(guildId))?.prefix ?? fallback;
  }
}

module.exports = { GuildSettingsService };
