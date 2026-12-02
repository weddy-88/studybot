# Community Component

The community module contains utility commands that are not direct room controls
but support the TempVC server experience.

## Key Files

| File                                                   | Purpose                                              |
| ------------------------------------------------------ | ---------------------------------------------------- |
| `src/modules/community/community.module.js`            | Module manifest. Creates `TagRewardService`.         |
| `src/modules/community/commands/chat-input/change.js`  | Guild language preference command.                   |
| `src/modules/community/commands/chat-input/check.js`   | Staff trusted-room check.                            |
| `src/modules/community/commands/chat-input/image.js`   | Image attachment to Discord CDN URL helper.          |
| `src/modules/community/commands/chat-input/info.js`    | System dashboard command.                            |
| `src/modules/community/commands/chat-input/stats.js`   | Server stats image command.                          |
| `src/modules/community/commands/chat-input/tagrole.js` | Manual tag reward sync command.                      |
| `src/modules/community/services/stats-card.service.js` | SVG-to-PNG stats card rendering with `sharp`.        |
| `src/modules/community/services/tag-reward.service.js` | Optional Discord primary guild tag reward role sync. |
| `src/modules/community/events/*.js`                    | Ready/member/user events for community services.     |

## Commands

### `/change`

Inputs:

- `language`: `English` or `Arabic`.

Dependencies:

- `app.services.guildSettings`
- `app.services.tempVoice.refreshAllPanels`

Output:

- Updates `GuildSettings.locale`.
- Refreshes TempVC panels.
- Replies privately.

Common failure:

- User lacks Manage Guild permission.

### `/check`

Inputs:

- `user`: target Discord user.

Dependencies:

- `app.services.tempVoice`
- `TempVoiceRepository.rooms()`

Output:

- Public embed showing active rooms where the target user is trusted.

Common failure:

- Caller is not TempVC staff or privileged admin.

### `/image`

Inputs:

- `file`: image attachment.

Output:

- Public message containing the attachment's Discord CDN URL.

Accepted file detection:

- Attachment content type starts with `image/`.
- Or filename ends in `png`, `jpg`, `jpeg`, `gif`, `webp`, or `svg`.

### `/info`

Inputs: none.

Output:

- Public system dashboard embed with:
  - panel owners
  - staff roles
  - TempVC room count
  - non-bot users in voice channels
  - online status

Dependencies:

- `app.services.tempVoice.globalConfig()`
- `app.services.tempVoice.repository.rooms()`

### `/stats`

Inputs: none.

Output:

- Public PNG attachment named `server-stats-<guildId>.png`.

Dependencies:

- `sharp`
- Guild member/channel/role/emoji caches and fetches.

Cooldown:

- 10 seconds per user.

### `/tagrole sync`

Inputs:

- Subcommand: `sync`.

Dependencies:

- `TAG_REWARD_ENABLED=true`
- `TAG_REWARD_GUILD_ID`
- `TAG_REWARD_ROLE_ID`
- Optional `TAG_REWARD_LOG_CHANNEL_ID`
- Bot needs Manage Roles and a role above the reward role.

Output:

- Private sync result:
  - checked
  - added
  - removed
  - skipped
  - errors field in message text is currently displayed by the command, though
    the service result tracks checked/added/removed/skipped.

Common failures:

- Tag reward is disabled.
- Command is run in the wrong guild.
- Caller lacks Administrator or Manage Roles.
- Bot cannot manage the configured reward role.

## Tag Reward Service

File:

```text
src/modules/community/services/tag-reward.service.js
```

What it does:

- Checks `member.user.primaryGuild`.
- If the member's primary guild identity matches `TAG_REWARD_GUILD_ID`, the
  configured role should be present.
- If it does not match, the role should be removed.
- Logs add/remove actions when `TAG_REWARD_LOG_CHANNEL_ID` is configured.

Startup:

- The module creates the service.
- The service starts its interval only when the event/hook calls `start()` and
  `TAG_REWARD_ENABLED=true`.

## Stats Card Service

File:

```text
src/modules/community/services/stats-card.service.js
```

What it collects:

- guild name and ID
- server icon
- member counts
- human/bot counts
- cached online count
- channel counts
- role and emoji counts
- boost level/count
- owner name
- bot name/avatar

Output:

- Builds an SVG string.
- Converts it to PNG with `sharp`.
- Returns a `Buffer`.

## AI Agent Notes

- For language changes, inspect `GuildSettingsService` and TempVC panel refresh.
- For `/stats`, avoid adding live network dependencies beyond existing image
  fetches for icons.
- For tag reward changes, validate role hierarchy and permissions in docs/tests
  because Discord will silently block role edits when hierarchy is wrong.
