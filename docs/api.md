# API Surface

This repo does not expose an HTTP API.

There is no Express, Fastify, REST server, GraphQL server, or web frontend. The
runtime API surface is Discord:

- Discord gateway events.
- Discord slash commands.
- Discord buttons.
- Discord select menus.
- Discord modals.
- Optional Discord message-prefix dispatch when enabled.
- Discord REST API for command registration.

## Discord Gateway Events

Events are registered in:

```text
src/client/register-events.js
```

Module event handlers are discovered from `src/modules/**/events`.

Current loaded module events:

| Module      | Event              | Once | File                                               |
| ----------- | ------------------ | ---- | -------------------------------------------------- |
| `community` | `guildMemberAdd`   | No   | `src/modules/community/events/guild-member-add.js` |
| `community` | `ready`            | Yes  | `src/modules/community/events/ready.js`            |
| `community` | `userUpdate`       | No   | `src/modules/community/events/user-update.js`      |
| `core`      | `ready`            | Yes  | `src/modules/core/events/ready.js`                 |
| `tempvc`    | `channelDelete`    | No   | `src/modules/tempvc/events/channel-delete.js`      |
| `tempvc`    | `ready`            | Yes  | `src/modules/tempvc/events/ready.js`               |
| `tempvc`    | `voiceStateUpdate` | No   | `src/modules/tempvc/events/voice-state-update.js`  |

## Slash Commands

Commands are documented in [commands.md](commands.md).

The command registration endpoint is chosen by:

```text
DISCORD_TEST_GUILD_ID set    -> applicationGuildCommands
DISCORD_TEST_GUILD_ID unset  -> applicationCommands
```

Registration file:

```text
src/scripts/register-commands.js
```

## Components

TempVC uses legacy component routes:

| Kind        | Route                  | Handler                                                       |
| ----------- | ---------------------- | ------------------------------------------------------------- |
| Button      | `tempvc:legacy:button` | `src/modules/tempvc/components/buttons/legacy-button.js`      |
| Select menu | `tempvc:legacy:select` | `src/modules/tempvc/components/select-menus/legacy-select.js` |
| Modal       | `tempvc:legacy:modal`  | `src/modules/tempvc/components/modals/legacy-modal.js`        |

Payload values are defined in:

```text
src/modules/tempvc/utils/panel.js
```

## Prefix Commands

Prefix dispatch exists but is disabled by default.

Enable with:

```env
ENABLE_PREFIX_COMMANDS=true
PREFIX=!
```

The Discord client then requests Message Content intent. Current active modules
do not load any prefix command files, so enabling this only turns on the
dispatch path.

## Jobs

Jobs are not an external API. If enabled, the app creates a BullMQ queue named
`discord-handler` inside the bot process.

Job names:

- `maintenance-cleanup`
- `send-reminder`
- `sync-audit-events`

## AI Agent Notes

- Do not look for HTTP routes in this repo unless the codebase changes.
- Treat Discord command and component definitions as the public API.
- Changing slash command names/options is a breaking API change for users and
  requires `npm run commands:register`.
