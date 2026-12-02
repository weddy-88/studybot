# Database

The project uses Prisma Client with MongoDB.

Schema file:

```text
src/database/prisma/schema.prisma
```

Datasource:

```prisma
datasource db {
  provider = "mongodb"
  url      = env("DATABASE_URL")
}
```

## Setup Commands

```powershell
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate
```

`npm run prisma:migrate` uses `prisma db push`, not SQL migrations.

## Models

| Model                   | Collection                  | Purpose                                              |
| ----------------------- | --------------------------- | ---------------------------------------------------- |
| `User`                  | `users`                     | User records referenced by usage/audit logs.         |
| `Guild`                 | `guilds`                    | Guild records and relations.                         |
| `GuildSettings`         | `guild_settings`            | Locale and prefix per guild.                         |
| `TempVoiceConfig`       | `temp_voice_configs`        | Guild-level TempVC setup and defaults.               |
| `TempVoiceRoom`         | `temp_voice_rooms`          | Active temporary room state.                         |
| `TempVoiceGlobalConfig` | `temp_voice_global_configs` | Global panel config, privileged owners, staff roles. |
| `TempVoicePreference`   | `temp_voice_preferences`    | User room defaults and invite privacy settings.      |
| `TempVoiceStats`        | `temp_voice_stats`          | Room creation/deletion/rename counters.              |
| `CommandUsage`          | `command_usage`             | Command telemetry records.                           |
| `AuditLog`              | `audit_logs`                | Domain action log records.                           |
| `FeatureFlag`           | `feature_flags`             | Global/guild feature flags.                          |

## TempVoiceConfig

Important fields:

- `guildId`: guild ID and primary key.
- `categoryId`: category where temporary rooms are created.
- `creatorChannelId`: Join-to-Create channel ID.
- `logChannelId`: optional TempVC log channel.
- `panelChannelId`: channel that contains the master panel.
- `panelMessageId`: master panel message.
- `locale`: guild TempVC locale.
- `defaultRoomName`: template such as `{username}'s Room`.
- `defaultUserLimit`: default voice room limit.
- `defaultBitrate`: default bitrate.
- `createTextChannel`: whether linked text channels should be created.
- `staffRoleIds`: guild-level staff roles.
- `enabled`: whether TempVC is active for the guild.

## TempVoiceRoom

Important fields:

- `channelId`: voice channel ID and primary key.
- `guildId`: owning guild.
- `textChannelId`: optional linked text channel.
- `ownerId`: current owner.
- `coOwnerIds`: users who can manage the room.
- `trustedUserIds`, `trustedRoleIds`: allowed users/roles.
- `bannedUserIds`, `bannedRoleIds`: denied users/roles.
- `invitedUserIds`: users invited through the bot.
- `locked`: denies Connect to everyone.
- `hidden`: denies View Channel to everyone.
- `privateChat`: restricts message sending.
- `name`, `userLimit`, `bitrate`: room settings.
- `panelMessageId`: room panel message.
- `lastRenamedAt`: rename cooldown/rate-limit support.

Constraint:

```prisma
@@unique([guildId, ownerId])
```

This prevents one user from owning multiple rooms in the same guild.

## Repositories

| Repository                | File                                                     | Purpose                                                               |
| ------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------- |
| `TempVoiceRepository`     | `src/database/repositories/temp-voice.repository.js`     | TempVC configs, rooms, preferences, stats, global panel/staff config. |
| `GuildSettingsRepository` | `src/database/repositories/guild-settings.repository.js` | Guild locale/prefix settings.                                         |
| `CommandUsageRepository`  | `src/database/repositories/command-usage.repository.js`  | Command telemetry writes/reads.                                       |
| `AuditLogRepository`      | `src/database/repositories/audit-log.repository.js`      | Audit log writes.                                                     |
| `FeatureFlagRepository`   | `src/database/repositories/feature-flag.repository.js`   | Feature flag reads/writes.                                            |

## Seed Script

Script:

```powershell
npm run prisma:seed
```

File:

```text
src/database/prisma/seed.js
```

It upserts:

- example guild `100000000000000001`
- default guild settings
- feature flag `example-feature`

This is development/demo data, not required for production.

## Docker Compose Caveat

`docker-compose.yml` currently defines:

- Postgres
- Redis

The current Prisma datasource is MongoDB, so the Postgres service is not used by
the app. Redis is only needed when `ENABLE_JOBS=true`.

## Common Failure Points

- `DATABASE_URL` is missing a database name.
- Prisma Client was not generated after install.
- MongoDB user lacks permission for the target database.
- Expecting SQL migrations or Postgres tables.
- Running `npm run healthcheck` on MongoDB can fail because the current
  healthcheck script uses a SQL-style raw query.

## AI Agent Notes

- Treat `src/database/prisma/schema.prisma` as the source of truth for models.
- Use repository methods instead of direct Prisma calls in handlers.
- `TempVoiceRepository.room(channelId)` and `preference(userId)` guard null/empty
  IDs. Preserve that pattern for voice event safety.
- Do not document Postgres as the active database unless the Prisma datasource
  changes.
