# Architecture

The app is a single Node.js process. It connects to Discord through
`discord.js`, stores state in MongoDB through Prisma, and optionally connects to
Redis for BullMQ jobs.

## Runtime Lifecycle

Entrypoint:

```text
src/index.js
```

Startup implementation:

```text
src/app/bootstrap/start.js
```

Startup order:

1. Load and validate environment variables with `loadEnv`.
2. Create runtime config with `createConfig`.
3. Create Pino logger.
4. Create Prisma Client.
5. Create Discord client with configured intents.
6. Create `InteractionRegistry`.
7. Create localization, telemetry, jobs, and app services.
8. Connect Prisma.
9. Discover modules under `src/modules`.
10. Register Discord event listeners.
11. Run each module `onStart` hook.
12. Schedule jobs if jobs are enabled.
13. Login to Discord.
14. Wait for the client ready event.
15. Send startup developer alert if alerts are enabled.

If startup fails, the app sends a startup failure alert, closes resources that
were opened, and rethrows the error.

## Shutdown Lifecycle

`src/index.js` listens for:

- `SIGINT`
- `SIGTERM`
- `uncaughtException`
- `unhandledRejection`

For `SIGINT` and `SIGTERM`:

1. Send shutdown developer alert.
2. Call `runtime.stop(signal)`.
3. Close modules, Discord client, jobs, and Prisma.

For fatal process errors:

1. Normalize the reason into an `Error`.
2. Send fatal developer alert.
3. Stop the runtime.
4. Exit with code `1`.

Resource cleanup uses `Promise.allSettled`, so one cleanup failure does not stop
the rest from closing.

## Module Discovery

Discovery is implemented in:

```text
src/utils/module-discovery.js
```

It finds every `*.module.js` file under `src/modules`, then loads these folders
inside each module if they exist:

| Folder                     | Collection       | Handler kind      |
| -------------------------- | ---------------- | ----------------- |
| `commands/chat-input`      | `commands`       | `chat-input`      |
| `commands/context-user`    | `commands`       | `context-user`    |
| `commands/context-message` | `commands`       | `context-message` |
| `components/buttons`       | `components`     | `button`          |
| `components/select-menus`  | `components`     | `select-menu`     |
| `components/modals`        | `components`     | `modal`           |
| `autocomplete`             | `autocomplete`   | `autocomplete`    |
| `events`                   | `events`         | `event`           |
| `prefix-commands`          | `prefixCommands` | `prefix`          |

Every loaded handler is validated by `src/interactions/contracts.js`.

## Interaction Lifecycle

Files:

- `src/client/register-events.js`
- `src/interactions/dispatcher.js`
- `src/interactions/executor.js`
- `src/interactions/policies.js`
- `src/interactions/interaction-responder.js`

Flow:

1. Discord emits `InteractionCreate`.
2. `dispatchInteraction` checks interaction type.
3. Slash/context commands are resolved by command kind and name.
4. Buttons/select menus/modals parse a custom ID and resolve a component route.
5. The executor creates an `InteractionResponder`.
6. Policies run:
   - disabled
   - guild-only
   - owner-only
   - NSFW
   - user permissions
   - bot permissions
   - feature flags
   - cooldowns
7. Handler executes.
8. Handler must acknowledge the interaction through the responder or through
   bound interaction methods.
9. Command usage is saved through `CommandUsageRepository`.
10. Unexpected errors are logged and sent to developer alerts.

Autocomplete is special: it must answer immediately and is not deferred.

## Automatic Deferral

`createConfig` sets:

```js
interactionAutoDeferMs: 1500;
```

If a command or component takes longer than that, the executor automatically
defers the interaction. This prevents many Discord "interaction failed" errors.

## Custom IDs

Component IDs use route information from `src/interactions/custom-id.js`.

The TempVC legacy component routes are:

```text
button:      tempvc:legacy:button
select-menu: tempvc:legacy:select
modal:       tempvc:legacy:modal
```

The payload contains the legacy button/select/modal ID such as `btn_claim` or
`modal_rename`.

## Services And Repositories

`src/app/container/container.js` creates shared services:

- `auditLogs`
- `commandUsage`
- `devAlerts`
- `guildSettings`
- `featureFlags`

Feature modules add feature-specific services during `onStart`:

- `tempvc` adds `app.services.tempVoice`.
- `community` adds `app.services.tagReward`.

Repositories live in `src/database/repositories`. Services call repositories;
handlers should not perform direct Prisma queries unless there is a strong local
reason.

## Database

Prisma schema:

```text
src/database/prisma/schema.prisma
```

Current datasource:

```prisma
datasource db {
  provider = "mongodb"
  url      = env("DATABASE_URL")
}
```

MongoDB collections are mapped from Prisma models, for example:

- `temp_voice_configs`
- `temp_voice_rooms`
- `temp_voice_global_configs`
- `temp_voice_preferences`
- `temp_voice_stats`
- `command_usage`
- `audit_logs`
- `feature_flags`

## Job Runtime

File:

```text
src/jobs/job-runtime.js
```

If `ENABLE_JOBS=false`, the runtime is disabled and enqueue calls are no-ops.

If `ENABLE_JOBS=true`, BullMQ uses Redis and creates a queue named
`discord-handler`. Current job names:

- `maintenance-cleanup`
- `send-reminder`
- `sync-audit-events`

These are framework/example jobs. TempVC room cleanup is handled separately by
`TempVoiceService`.

## AI Agent Notes

- To understand a command, read the command file first, then its service method,
  then the repository method.
- To understand a component, read `src/modules/tempvc/utils/panel.js` for IDs,
  then the matching legacy handler.
- `npm run start:check` validates discovery and command contracts without
  needing real Discord login.
- Avoid changing module discovery rules unless you also update
  `docs/extension-guide.md` and tests.
