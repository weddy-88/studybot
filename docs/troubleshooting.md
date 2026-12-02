# Troubleshooting

Start with the safest checks:

```powershell
npm run start:check
npm run prisma:validate
npm run format:check
npm test
```

## Bot Does Not Start

Check:

- `.env` exists.
- `DISCORD_TOKEN` is not empty.
- `DISCORD_CLIENT_ID` is numeric.
- `DATABASE_URL` is a valid URL.
- MongoDB URLs include a database name.
- Node.js is `22.12.0` or newer.

Useful command:

```powershell
npm run start:check
```

This validates module loading and command contracts without logging into
Discord.

## Commands Do Not Appear In Discord

Run:

```powershell
npm run commands:register
```

For development, set:

```env
DISCORD_TEST_GUILD_ID=123456789012345678
```

Then register again. Guild commands update faster than global commands.

Also check:

- Bot was invited with application command scope.
- You are checking the same guild ID as `DISCORD_TEST_GUILD_ID`.
- Command registration script did not fail.

## Temp Rooms Are Not Created

Check:

- `/setup` was run successfully.
- User is joining the configured Join-to-Create channel.
- Bot has Manage Channels.
- Bot has Move Members.
- Server Members and Voice States intents are enabled in Discord Developer
  Portal.
- Bot role is high enough.
- Category still exists.
- Creator channel still exists.

Useful logs:

- `Temp VC recovery complete`
- `module event failed`
- `Temp VC periodic cleanup failed`

## Users Stay In Join-To-Create After Restart

The code includes startup recovery:

```text
TempVoiceService.recover()
  -> recoverCreatorOccupants()
```

If it does not move users:

- Confirm the bot reached the ready event.
- Confirm the creator channel still exists.
- Confirm the user's voice state is cached or fetchable.
- Check logs for `could not recover member from Join to Create`.
- Check bot Move Members permission.

## Panel Image Is Wrong Or Missing

The current panel image is fixed:

```text
src/assets/mainpanal.png
```

Check:

- File exists.
- File name is exactly `mainpanal.png`.
- The process working directory is the project root.
- Discord can accept the attachment.

There is no external panel image URL mode in the current code.

## Claim Button Or `/claim` Does Not Work

Rules:

- Caller must be in a managed TempVC room.
- If current owner is still in the room, normal users cannot claim.
- Staff/admin can get a force-confirm prompt.

Check:

- The panel button ID is `btn_claim`.
- The room exists in `TempVoiceRoom`.
- The user is in the same voice channel.
- The handler route is `tempvc:legacy:button`.

## Rename Fails Or Is Slow

Discord rate limits channel rename operations.

Check:

- New name is valid.
- User has room manager permission.
- The service cooldown message is expected.
- Bot has Manage Channels.

## Invite DM Does Not Send

Possible reasons:

- Target blocks DMs.
- Target blocked all TempVC invites.
- Target blocked this inviter.
- Invite is on cooldown.
- Discord API call failed.

The room permission update can still succeed even if the DM fails.

## Developer Alerts Do Not Send

Check:

```env
DEV_ALERT_ENABLED=true
```

At least one destination should be set:

```env
DEV_ALERT_USER_ID=123456789012345678
DEV_ALERT_CHANNEL_ID=123456789012345678
DEV_ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/replace/replace
DEV_ALERT_OFFLINE_AFTER_SECONDS=180
RUNTIME_HEARTBEAT_INTERVAL_SECONDS=60
```

Notes:

- DM/channel alerts require the Discord client to be ready.
- Webhook alerts can work during startup failure.
- Hard host kills may not allow immediate shutdown alerts. On the next startup,
  the runtime watchdog checks the last MongoDB heartbeat and sends an unexpected
  downtime alert if the heartbeat is older than `DEV_ALERT_OFFLINE_AFTER_SECONDS`.
- `.env not found` is expected on hosts that inject variables through their
  dashboard. Confirm the dashboard includes the `DEV_ALERT_*` variables.

## Prisma Or MongoDB Fails

Check:

- `DATABASE_URL` is MongoDB and includes a DB name.
- MongoDB server is reachable.
- Atlas IP allowlist includes your host.
- Credentials have access to the database.
- Prisma Client was generated.

Run:

```powershell
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate
```

## `npm run healthcheck` Fails

The healthcheck pings MongoDB with Prisma and Redis when jobs are enabled.

If it fails, run:

```powershell
npm run healthcheck
npm run prisma:validate
npm run start:check
npm test
```

## Jobs Do Not Run

Check:

```env
ENABLE_JOBS=true
REDIS_URL=redis://localhost:6379
```

Also check:

- Redis is reachable.
- `rediss://` is used if TLS is required.
- Worker logs do not show unknown job names.

TempVC cleanup does not require Redis.

## Locale Check Fails

Run:

```powershell
npm run locales:check
```

If it fails:

- Add missing keys to both `src/locales/en-US/common.json` and
  `src/locales/ar/common.json`.
- Keep key names identical.

TempVC has its own legacy locale files:

```text
src/modules/tempvc/locales/en.json
src/modules/tempvc/locales/ar.json
```

## AI Agent Notes

- Use logs and exact error messages before changing code.
- For voice bugs, inspect `voiceStateUpdate`, `TempVoiceService`, and
  `TempVoiceRepository`.
- For component bugs, inspect `panel.js` constants and the matching legacy
  handler.
- Never paste real Discord tokens or webhook URLs into docs, logs, or final
  answers.
