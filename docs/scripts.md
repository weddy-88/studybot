# Scripts

All scripts are defined in `package.json`.

## Runtime Scripts

| Script                | Command                                                       | Mutates state        | What it does                                                                                              |
| --------------------- | ------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | `node --env-file-if-exists=.env --watch src/index.js`         | Yes, starts live bot | Starts the bot in Node watch mode. Restarts when files change.                                            |
| `npm start`           | `node --env-file-if-exists=.env src/index.js`                 | Yes, starts live bot | Starts the bot normally.                                                                                  |
| `npm run start:check` | `node --env-file-if-exists=.env src/scripts/startup-check.js` | No external mutation | Validates startup exports, env shape, module discovery, and command contracts. Does not login to Discord. |

Example:

```powershell
npm run start:check
npm start
```

Common mistakes:

- Running `npm start` before `.env` is configured.
- Forgetting that `npm run dev` starts a real Discord bot if credentials are
  valid.

## Discord Scripts

| Script                      | Command                                                           | Mutates state | What it does                                                |
| --------------------------- | ----------------------------------------------------------------- | ------------- | ----------------------------------------------------------- |
| `npm run commands:register` | `node --env-file-if-exists=.env src/scripts/register-commands.js` | Yes           | Registers all discovered application commands with Discord. |

Required env:

- `DISCORD_TOKEN`
- `DISCORD_CLIENT_ID`
- Optional `DISCORD_TEST_GUILD_ID`

Example:

```powershell
npm run commands:register
```

Expected output:

```text
Registered 26 application commands.
```

The number can change when commands are added or removed.

## Prisma Scripts

| Script                    | Command                                                      | Mutates state                        | What it does                                                 |
| ------------------------- | ------------------------------------------------------------ | ------------------------------------ | ------------------------------------------------------------ |
| `npm run prisma:generate` | `prisma generate --schema src/database/prisma/schema.prisma` | Writes generated Prisma Client files | Generates Prisma Client.                                     |
| `npm run prisma:validate` | `prisma validate --schema src/database/prisma/schema.prisma` | No                                   | Validates Prisma schema syntax and datasource configuration. |
| `npm run prisma:migrate`  | `prisma db push --schema src/database/prisma/schema.prisma`  | Yes, database schema                 | Pushes schema to MongoDB.                                    |
| `npm run prisma:deploy`   | `prisma db push --schema src/database/prisma/schema.prisma`  | Yes, database schema                 | Same as `prisma:migrate`.                                    |
| `npm run prisma:seed`     | `node src/database/prisma/seed.js`                           | Yes, database data                   | Upserts example guild, settings, and feature flag data.      |

Examples:

```powershell
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate
```

Seed example:

```powershell
npm run prisma:seed
```

Expected seed data:

- Guild ID `100000000000000001`
- Guild settings locale `en-US`, prefix `!`
- Feature flag `example-feature`

Common mistakes:

- Using a MongoDB URL without a database name.
- Expecting SQL migration files. MongoDB uses `prisma db push` here.

## Quality Scripts

| Script                  | Command                             | Mutates state        | What it does                                                                                 |
| ----------------------- | ----------------------------------- | -------------------- | -------------------------------------------------------------------------------------------- |
| `npm run lint`          | `eslint . --max-warnings=0`         | No                   | Fails on lint warnings or errors.                                                            |
| `npm run format`        | `prettier --write ...`              | Yes, files           | Formats source, tests, docs, and root config files.                                          |
| `npm run format:check`  | `prettier --check ...`              | No                   | Checks formatting without writing.                                                           |
| `npm test`              | `vitest run`                        | No external mutation | Runs the test suite once.                                                                    |
| `npm run test:watch`    | `vitest`                            | No external mutation | Runs tests in watch mode.                                                                    |
| `npm run locales:check` | `node src/scripts/check-locales.js` | No                   | Ensures `src/locales/en-US/common.json` and `src/locales/ar/common.json` have the same keys. |

Recommended before handoff:

```powershell
npm run format:check
npm run lint
npm test
npm run start:check
```

## Healthcheck Script

| Script                | Command                           | Mutates state        | What it does                                            |
| --------------------- | --------------------------------- | -------------------- | ------------------------------------------------------- |
| `npm run healthcheck` | `node src/scripts/healthcheck.js` | No intended mutation | Attempts to check Prisma and Redis if jobs are enabled. |

If this fails, validate the app with:

```powershell
npm run healthcheck
npm run prisma:validate
npm run start:check
npm start
```

## AI Agent Notes

- Read-only safe commands:
  - `npm run start:check`
  - `npm run prisma:validate`
  - `npm run format:check`
  - `npm test`
  - `npm run locales:check`
- Mutating commands:
  - `npm run format`
  - `npm run prisma:migrate`
  - `npm run prisma:deploy`
  - `npm run prisma:seed`
  - `npm run commands:register`
  - `npm start` and `npm run dev` because they run the live bot.
