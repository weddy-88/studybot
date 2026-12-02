const { CommandUsageRepository } = require("../../database/repositories/command-usage.repository");
const {
  GuildSettingsRepository,
} = require("../../database/repositories/guild-settings.repository");
const { AuditLogRepository } = require("../../database/repositories/audit-log.repository");
const { FeatureFlagRepository } = require("../../database/repositories/feature-flag.repository");
const {
  IgnoredEntityRepository,
} = require("../../database/repositories/ignored-entity.repository");
const { NativeMongoDatabase } = require("../../database/mongo/native-mongo");
const { DevAlertService } = require("../alerts/dev-alerts");
const { FeatureFlagService } = require("../../modules/core/services/feature-flag.service");
const { GuildSettingsService } = require("../../modules/core/services/guild-settings.service");

function createAppContext(input) {
  const featureFlags = new FeatureFlagRepository(input.prisma);
  const guildSettings = new GuildSettingsRepository(input.prisma);
  const mongo = new NativeMongoDatabase(input.env.DATABASE_URL);
  return {
    ...input,
    mongo,
    services: {
      auditLogs: new AuditLogRepository(input.prisma),
      commandUsage: new CommandUsageRepository(input.prisma),
      devAlerts: new DevAlertService(input),
      guildSettings: new GuildSettingsService(guildSettings),
      featureFlags: new FeatureFlagService(featureFlags),
      ignoredEntities: new IgnoredEntityRepository(input.prisma),
    },
  };
}

module.exports = { createAppContext };
