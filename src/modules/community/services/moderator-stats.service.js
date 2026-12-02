"use strict";

class ModeratorStatsService {
  constructor(app) {
    this.app = app;
  }

  async collection() {
    return this.app.mongo.collection("moderator_stats");
  }

  async increment(guildId, moderatorId, amount = 1) {
    if (!guildId || !moderatorId) return;
    const col = await this.collection();
    await col.updateOne(
      { guild_id: guildId, moderator_id: moderatorId },
      {
        $inc: { action_count: amount },
        $set: { last_action_at: new Date() },
      },
      { upsert: true },
    );
  }

  async getTopStaff(guildId, limit = 10) {
    const col = await this.collection();
    return col.find({ guild_id: guildId }).sort({ action_count: -1 }).limit(limit).toArray();
  }
}

module.exports = { ModeratorStatsService };
