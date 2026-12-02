# Configuration

Configuration is loaded from environment variables by
`src/app/env/env.js`. The npm scripts use Node's `--env-file-if-exists=.env`
flag for runtime commands.

Do not commit real `.env` values.

## Required Variables

| Variable            | Required | Example                               | Used by                                 |
| ------------------- | -------- | ------------------------------------- | --------------------------------------- |
| `DISCORD_TOKEN`     | Yes      | `replace-with-a-bot-token`            | Discord login and command registration. |
| `DISCORD_CLIENT_ID` | Yes      | `123456789012345678`                  | Discord application command routes.     |
| `DATABASE_URL`      | Yes      | `mongodb://127.0.0.1:27017/tempvoice` | Prisma MongoDB connection.              |

`DATABASE_URL` must be a valid URL. If it starts with `mongodb://` or
`mongodb+srv://`, it must include a database name.

## Owner Variables

| Variable    | Default    | Meaning                                             |
| ----------- | ---------- | --------------------------------------------------- |
| `OWNER_IDS` | empty list | Comma-separated configured bot owners.              |
| `OWNER_ID`  | unset      | Legacy single owner alias. Merged with `OWNER_IDS`. |

Owners can access owner-level controls such as `/setupstaff`. Some TempVC panel
admin checks also accept Discord application owner or globally configured panel
owners stored in MongoDB.

## Runtime Variables

| Variable                          | Default       | Allowed values                      | Meaning                                       |
| --------------------------------- | ------------- | ----------------------------------- | --------------------------------------------- |
| `NODE_ENV`                        | `development` | `development`, `test`, `production` | Runtime environment label.                    |
| `DEFAULT_LOCALE`                  | `en-US`       | `en-US`, `ar`                       | Default localization.                         |
| `ENABLE_PREFIX_COMMANDS`          | `false`       | `true`, `false`                     | Enables message-prefix command dispatch.      |
| `PREFIX`                          | `!`           | 1 to 5 characters                   | Prefix used when prefix commands are enabled. |
| `TEMPVC_CLEANUP_INTERVAL_SECONDS` | `300`         | integer, minimum `30`               | TempVC stale room cleanup interval.           |

Prefix commands currently have no loaded command files in the active modules,
but the handler path exists.

## Discord Command Registration

| Variable                | Default | Meaning                                                                                  |
| ----------------------- | ------- | ---------------------------------------------------------------------------------------- |
| `DISCORD_TEST_GUILD_ID` | unset   | If set, `npm run commands:register` registers commands to one guild instead of globally. |

Use this during development:

```env
DISCORD_TEST_GUILD_ID=123456789012345678
```

## Logging

| Variable                  | Default     | Meaning                                                                          |
| ------------------------- | ----------- | -------------------------------------------------------------------------------- |
| `LOG_LEVEL`               | `info`      | Pino log level: `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent`. |
| `LOG_FILE_ENABLED`        | `true`      | Enables file logging.                                                            |
| `LOG_FILE_DIR`            | `logs/temp` | Log directory.                                                                   |
| `LOG_FILE_RETENTION_DAYS` | `7`         | Log retention window.                                                            |

Logs are useful for interaction reference IDs, unexpected handler errors, and
startup failures.

## Developer Alerts

| Variable                             | Default | Meaning                                                          |
| ------------------------------------ | ------- | ---------------------------------------------------------------- |
| `DEV_ALERT_ENABLED`                  | `false` | Enables developer alerts.                                        |
| `DEV_ALERT_USER_ID`                  | unset   | User ID to DM and mention when alerts need attention.            |
| `DEV_ALERT_CHANNEL_ID`               | unset   | Discord channel ID for alert messages.                           |
| `DEV_ALERT_WEBHOOK_URL`              | unset   | Discord webhook fallback. Useful before the bot client is ready. |
| `DEV_ALERT_OFFLINE_AFTER_SECONDS`    | `180`   | Minimum missed heartbeat window before a recovery alert.         |
| `RUNTIME_HEARTBEAT_INTERVAL_SECONDS` | `60`    | How often the bot updates its runtime heartbeat in MongoDB.      |

Alert behavior:

- Startup: info embed, no mention.
- Shutdown: warning embed, mentions developer if configured.
- Fatal error: error embed, mentions developer.
- Startup failure: error embed, webhook can send even if Discord client never
  becomes ready.
- Unexpected downtime recovery: warning embed, mentions developer after the bot
  restarts and detects a stale unclean heartbeat.
- Unexpected command/component/event errors: error embed with context and stack.

The alert service redacts Discord webhook tokens from error fields before
sending embeds.

## Jobs And Redis

| Variable      | Default                  | Meaning                          |
| ------------- | ------------------------ | -------------------------------- |
| `ENABLE_JOBS` | `false`                  | Enables BullMQ job runtime.      |
| `REDIS_URL`   | `redis://localhost:6379` | Redis connection URL for BullMQ. |

When disabled, job enqueue calls become debug-logged no-ops.

## Tag Reward Role System

| Variable                           | Default | Meaning                                 |
| ---------------------------------- | ------- | --------------------------------------- |
| `TAG_REWARD_ENABLED`               | `false` | Enables automatic tag reward role sync. |
| `TAG_REWARD_GUILD_ID`              | unset   | Guild where the system runs.            |
| `TAG_REWARD_ROLE_ID`               | unset   | Role to add/remove.                     |
| `TAG_REWARD_LOG_CHANNEL_ID`        | unset   | Optional log channel.                   |
| `TAG_REWARD_SYNC_INTERVAL_MINUTES` | `10`    | Sync interval. Minimum `1`.             |

The service checks `member.user.primaryGuild` and grants/removes the configured
role when the user's primary guild identity matches `TAG_REWARD_GUILD_ID`.

## Config Files

| File                                | Purpose                                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `.env.example`                      | Safe example configuration.                                                                                                 |
| `package.json`                      | npm scripts, Node engine, dependencies.                                                                                     |
| `src/app/env/env.js`                | Zod environment validation.                                                                                                 |
| `src/app/config/config.js`          | Builds runtime config from env.                                                                                             |
| `src/database/prisma/schema.prisma` | Prisma MongoDB datasource and models.                                                                                       |
| `docker-compose.yml`                | Contains Redis and a Postgres service. Redis can be useful for jobs. Postgres is not used by the current Prisma datasource. |
| `eslint.config.js`                  | ESLint settings.                                                                                                            |
| `prettier.config.js`                | Prettier settings.                                                                                                          |
| `vitest.config.js`                  | Test runner config.                                                                                                         |

## AI Agent Notes

- Use `.env.example` as the public configuration source.
- Never print or copy real `.env` secrets.
- If a MongoDB URL fails validation, first check that it includes a database
  name.
- Be careful with `docker-compose.yml`: the current app schema is MongoDB, not
  Postgres.
