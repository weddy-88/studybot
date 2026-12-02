# Overview

TempVoice Bot is a Discord bot that manages temporary voice rooms.

The main user flow is:

1. An admin runs `/setup` and selects a category.
2. The bot creates a Join-to-Create voice channel in that category.
3. A user joins the Join-to-Create channel.
4. The bot creates a temporary voice room, saves it in MongoDB, moves the user
   into it, and sends a control panel.
5. The room owner manages the room with slash commands or panel buttons.
6. When the room becomes empty, the bot deletes it and removes the database
   record.

## Main Features

- Temporary voice room creation.
- Per-room ownership and co-owner support.
- Trust, untrust, ban, unban, permit, and reject controls.
- User limit, bitrate, rename, hide, show, lock, and unlock controls.
- Invite DMs with user-side block buttons.
- Room claim and ownership transfer.
- Optional linked text channel support in the service layer.
- Fixed panel image from `src/assets/mainpanal.png`.
- Startup recovery for existing active rooms.
- Recovery for users who are still sitting in Join-to-Create when the bot comes
  back online.
- Developer alerts for startup, shutdown, fatal errors, startup failures, and
  unexpected application errors.
- Optional tag reward role sync.
- Server stats image generation with `sharp`.

## Main Runtime Pieces

| Piece                               | Purpose                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `src/index.js`                      | Process entrypoint. Handles signals and fatal process errors.             |
| `src/app/bootstrap/start.js`        | Builds the app, connects Prisma, discovers modules, logs into Discord.    |
| `src/client/register-events.js`     | Wires Discord events to the dispatcher and module event handlers.         |
| `src/interactions/*`                | Validates and runs commands, buttons, select menus, modals, and policies. |
| `src/modules/tempvc/*`              | Temporary voice room feature.                                             |
| `src/modules/community/*`           | Utility commands and optional tag reward role system.                     |
| `src/database/prisma/schema.prisma` | MongoDB schema used by Prisma.                                            |
| `src/database/repositories/*`       | Database access wrappers.                                                 |
| `src/jobs/job-runtime.js`           | Optional BullMQ/Redis runtime.                                            |

## Data Flow

```text
Discord event or interaction
  -> client event listener
  -> dispatcher
  -> executor and policies
  -> module handler
  -> service
  -> repository
  -> Prisma
  -> MongoDB
```

For TempVC voice events:

```text
voiceStateUpdate
  -> tempvc event handler
  -> TempVoiceService.handleVoiceStateUpdate
  -> create room, delete room, auto-transfer owner, or sync permissions
```

## What This Repo Does Not Contain

- No Express, Fastify, or HTTP API server.
- No frontend application.
- No TypeScript build step.
- No SQL migrations. Prisma uses MongoDB and `prisma db push`.
- No separate worker process. BullMQ jobs run inside the bot process when
  `ENABLE_JOBS=true`.

## AI Agent Notes

- Inspect `README.md`, then `docs/architecture.md`, then
  `docs/components/tempvc.md` for TempVC work.
- Use `npm run start:check` before and after handler changes.
- Use `npm test` for behavior validation.
- Treat `.env` as secret. Never print real tokens, webhook URLs, or database
  credentials.
