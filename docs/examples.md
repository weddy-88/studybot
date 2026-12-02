# Examples

These examples match the current codebase.

## Local Development Start

```powershell
npm install
Copy-Item .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run start:check
npm run commands:register
npm start
```

Expected results:

- `start:check` prints module and command counts.
- `commands:register` prints the number of registered commands.
- `npm start` logs in to Discord when `.env` is valid.

## Development Guild Command Registration

Set:

```env
DISCORD_TEST_GUILD_ID=123456789012345678
```

Run:

```powershell
npm run commands:register
```

Expected result:

```text
Registered 26 application commands.
```

The exact number changes when commands are added or removed.

## First Server Setup

In Discord:

```text
/setup category:Temp Voice channel_name:Join to Create
/sendsettings channel:#settings
/setupstaff
```

Then:

1. Join the Join-to-Create voice channel.
2. Confirm the bot creates a temporary room.
3. Confirm the bot moves you into that room.
4. Use the panel buttons or slash commands to manage it.

## Basic Room Controls

```text
/rename name:Team Room
/limit limit:4
/lock
/unlock
/hide
/show
```

Expected result:

- The voice channel settings and permission overwrites update.
- The room database record updates.
- The room panel refresh is queued where applicable.

## Trust And Ban

```text
/permit target:@Friend
/reject target:@Role
/ban user:@BadUser
/unban user:@BadUser
```

Expected result:

- User/role allow and deny lists update.
- Permission overwrites are re-applied.
- A banned user is disconnected if they are currently in the room.

## Invite With Privacy Controls

```text
/invite user:@Friend
```

Expected result:

- Target user is added to trusted/invited lists.
- Bot tries to DM the target a room invite.
- The DM includes buttons to block this inviter or block all TempVC invites.

Common outcomes:

- Success.
- Target blocked all invites.
- Target blocked this inviter.
- Invite is on cooldown.
- DM failed because the target cannot receive DMs.

## Claim And Transfer

```text
/claim
/transfer user:@NewOwner
```

Rules:

- Claim works when the original owner has left.
- Staff/admin can force-confirm a claim while the owner is present.
- Transfer target must be in the room.

## Panel Customization

```text
/panel
```

Use the returned buttons to edit:

- basic text
- author
- footer
- button emojis

The panel image stays fixed to:

```text
src/assets/mainpanal.png
```

There is no Panel Design Mode in the current code.

## Developer Alerts

Safe `.env` example:

```env
DEV_ALERT_ENABLED=true
DEV_ALERT_USER_ID=123456789012345678
DEV_ALERT_CHANNEL_ID=123456789012345678
DEV_ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/replace/replace
```

Expected alerts:

- Startup: "Bot restarted"
- Graceful shutdown: "Bot shutting down"
- Fatal error: "Bot fatal error"
- Startup failure: "Bot startup failed"
- Handler failure: "Bot error"

## Tag Reward Sync

`.env`:

```env
TAG_REWARD_ENABLED=true
TAG_REWARD_GUILD_ID=123456789012345678
TAG_REWARD_ROLE_ID=123456789012345678
TAG_REWARD_LOG_CHANNEL_ID=123456789012345678
```

Discord:

```text
/tagrole sync
```

Expected result:

- The service checks non-bot members.
- Members whose primary guild identity matches `TAG_REWARD_GUILD_ID` get the
  configured role.
- Members who no longer match lose it.

## AI Agent Notes

- Use these examples as copy-paste flows only after checking `.env` is safe.
- Do not run `commands:register`, `prisma:migrate`, or `npm start` in a user's
  live environment unless that is part of the task.
