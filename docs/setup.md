# Setup

This guide gets the bot running locally or on a host such as Railway.

## Requirements

- Node.js `22.12.0` or newer.
- npm.
- MongoDB. Local MongoDB or MongoDB Atlas both work.
- Discord bot token.
- Discord application/client ID.
- A Discord server where you can invite and configure the bot.

## Discord Developer Portal

Enable these bot intents:

- Server Members Intent
- Voice States
- Message Content only if `ENABLE_PREFIX_COMMANDS=true`

The configured client always requests:

- `Guilds`
- `GuildMembers`
- `GuildVoiceStates`

When prefix commands are enabled it also requests:

- `GuildMessages`
- `DirectMessages`
- `MessageContent`

## Bot Permissions

Minimum useful permissions:

- View Channels
- Send Messages
- Embed Links
- Manage Channels
- Move Members
- Manage Messages

Extra permissions:

- Manage Roles if `TAG_REWARD_ENABLED=true`.

The `/setup` command checks for:

- User permission: Administrator.
- Bot permissions: Manage Channels and Move Members.

## Local Install

```powershell
npm install
npx playwright install chromium
Copy-Item .env.example .env
```

`playwright install chromium` downloads the browser used by the `/studychamp`
image renderer. It is only needed on machines that run the bot, not in CI.

Edit `.env` and set at least:

```env
DISCORD_TOKEN=replace-with-a-bot-token
DISCORD_CLIENT_ID=123456789012345678
DATABASE_URL=mongodb://127.0.0.1:27017/tempvoice
OWNER_IDS=123456789012345678
OWNER_ID=123456789012345678
```

Generate Prisma Client and push the schema:

```powershell
npm run prisma:generate
npm run prisma:migrate
```

Validate module loading:

```powershell
npm run start:check
```

Register Discord commands:

```powershell
npm run commands:register
```

Start the bot:

```powershell
npm start
```

## Faster Command Updates During Development

Set this in `.env`:

```env
DISCORD_TEST_GUILD_ID=123456789012345678
```

Then run:

```powershell
npm run commands:register
```

With `DISCORD_TEST_GUILD_ID`, commands register to one guild and usually update
quickly. Without it, commands are registered globally and Discord may take
longer to show changes.

## First Discord Setup

In your Discord server:

```text
/setup category:Temp Voice channel_name:Join to Create
/sendsettings channel:#settings
/setupstaff
```

What each command does:

- `/setup` creates the Join-to-Create voice channel and stores the guild TempVC
  config.
- `/sendsettings` sends the permanent main control panel into the selected
  channel.
- `/setupstaff` lets configured bot owners toggle privileged owners and staff
  roles.

## Railway Hosting Notes

This project can run on Railway as a normal Node.js service.

Use these settings:

- Start command: `npm start`
- Build/install command: `npm install && npx playwright install --with-deps chromium`
- Node version: `22.12.0` or newer

The included `Dockerfile` already installs Chromium and the color emoji fonts
used by `/studychamp`.

Set Railway variables from `.env.example`. Do not commit your real `.env`.

Important Railway behavior:

- Free or limited hosting can stop/restart the process.
- The bot sends a startup alert when it comes back online if
  `DEV_ALERT_ENABLED=true`.
- The bot sends a shutdown alert on `SIGINT` or `SIGTERM` when the host gives it
  enough time.
- If the process is killed instantly by the host, no in-process code can send a
  shutdown alert. The next startup checks the stored runtime heartbeat and can
  send an unexpected downtime alert before the normal startup alert.

Recommended alert settings:

```env
DEV_ALERT_ENABLED=true
DEV_ALERT_USER_ID=your-discord-user-id
DEV_ALERT_CHANNEL_ID=your-dev-alert-channel-id
DEV_ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/replace/replace
DEV_ALERT_OFFLINE_AFTER_SECONDS=180
RUNTIME_HEARTBEAT_INTERVAL_SECONDS=60
```

The webhook is optional but useful when the Discord client is not ready yet.

## MongoDB Setup

Local example:

```env
DATABASE_URL=mongodb://127.0.0.1:27017/tempvoice
```

Atlas example:

```env
DATABASE_URL=mongodb+srv://username:password@cluster.mongodb.net/tempvoice?retryWrites=true&w=majority
```

The database name is required. This is valid:

```text
mongodb+srv://user:pass@cluster.mongodb.net/tempvoice
```

This is invalid for this project:

```text
mongodb+srv://user:pass@cluster.mongodb.net/
```

## Redis And Jobs

Jobs are disabled by default:

```env
ENABLE_JOBS=false
```

If you enable jobs:

```env
ENABLE_JOBS=true
REDIS_URL=redis://localhost:6379
```

The current jobs are example maintenance/reminder/audit-sync jobs in
`src/jobs/job-runtime.js`. TempVC room cleanup uses its own timer and does not
require Redis.

## AI Agent Notes

- Read `.env.example`, not `.env`, when documenting configuration.
- Run `npm run start:check` before starting the bot if credentials are unknown.
- `npm run commands:register` mutates Discord application command state.
- `npm run prisma:migrate` mutates the configured MongoDB database.
- For docs-only changes, `npm run format:check` is usually enough.
