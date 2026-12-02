const { TagRewardService } = require("./services/tag-reward.service");
const { StaffRoleConfigService } = require("./services/staff-role-config.service");
const { RoleOwnershipService } = require("./services/role-ownership.service");
const { ScheduledUnbanService } = require("./services/scheduled-unban.service");
const { BlacklistService } = require("./services/blacklist.service");
const { ModerationLogService } = require("./services/moderation-log.service");
const { ModeratorStatsService } = require("./services/moderator-stats.service");
const { StudyChampService } = require("./services/study-champ.service");

async function dropLegacyCamelCaseIndexes(mongo, logger) {
  const collectionNames = [
    "role_ownerships",
    "scheduled_unbans",
    "can_unban_requests",
    "blacklists",
    "temp_voice_rooms",
    "temp_voice_configs",
    "temp_voice_preferences",
    "ignored_entities",
    "moderator_stats",
  ];

  for (const colName of collectionNames) {
    try {
      const col = await mongo.collection(colName);
      const indexes = await col.indexes();
      for (const idx of indexes) {
        if (idx.name === "_id_") continue;
        const keys = Object.keys(idx.key || {});
        if (keys.some((k) => /[A-Z]/.test(k)) || idx.name.startsWith("idx_")) {
          logger?.info?.(
            { collection: colName, index: idx.name },
            "Dropping legacy camelCase index",
          );
          await col.dropIndex(idx.name).catch(() => null);
        }
      }
    } catch {
      // ignore
    }
  }
}

module.exports = {
  name: "community",
  async onStart(app) {
    app.pendingProofUploads = new Map();
    app.services.tagReward = new TagRewardService(app);
    app.services.communityStaffRoles = new StaffRoleConfigService(app.services.guildSettings);
    app.services.roleOwnerships = new RoleOwnershipService(app);
    app.services.scheduledUnbans = new ScheduledUnbanService(app);
    app.services.blacklist = new BlacklistService(app);
    app.services.moderationLogs = new ModerationLogService(app);
    app.services.moderatorStats = new ModeratorStatsService(app);
    app.services.studyChamp = new StudyChampService(app);
    await dropLegacyCamelCaseIndexes(app.mongo, app.logger);
    await Promise.all([
      app.services.roleOwnerships.ensureIndexes(),
      app.services.scheduledUnbans.ensureIndexes(),
      app.services.blacklist.ensureIndexes(),
    ]);
    app.services.blacklist.start();
  },
  onStop(app) {
    app.services.tagReward?.stop();
    app.services.scheduledUnbans?.stop();
    app.services.blacklist?.stop();
    app.services.studyChamp?.stop().catch(() => null);
  },
};
