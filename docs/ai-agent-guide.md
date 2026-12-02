# AI Agent Guide

This guide is for AI coding agents working in this repository.

## First Files To Inspect

For general orientation:

1. `README.md`
2. `package.json`
3. `.env.example`
4. `src/index.js`
5. `src/app/bootstrap/start.js`
6. `src/utils/module-discovery.js`
7. `src/interactions/contracts.js`

For TempVC tasks:

1. `src/modules/tempvc/services/temp-voice.service.js`
2. `src/modules/tempvc/utils/panel.js`
3. `src/modules/tempvc/utils/room-permissions.js`
4. `src/database/repositories/temp-voice.repository.js`
5. `tests/temp-voice-hardening.test.js`
6. `tests/temp-voice-recovery.test.js`

For command tasks:

1. `src/modules/<module>/commands/chat-input/<command>.js`
2. `src/interactions/executor.js`
3. `src/interactions/policies.js`
4. `docs/commands.md`

For alert/runtime tasks:

1. `src/index.js`
2. `src/app/alerts/dev-alerts.js`
3. `src/app/bootstrap/start.js`
4. `docs/components/runtime-alerts.md`

## Safe Command Order

For analysis:

```powershell
rg --files
npm run start:check
npm run prisma:validate
```

For docs-only changes:

```powershell
npm run format:check
```

For code changes:

```powershell
npm run format:check
npm run lint
npm test
npm run start:check
```

If formatting fails and the task allows writes:

```powershell
npm run format
npm run format:check
```

## Read-Only Commands

Usually safe:

- `rg`
- `rg --files`
- `Get-Content`
- `npm run start:check`
- `npm run prisma:validate`
- `npm run format:check`
- `npm test`
- `npm run locales:check`

## Mutating Commands

Use intentionally:

- `npm run format`
- `npm run prisma:migrate`
- `npm run prisma:deploy`
- `npm run prisma:seed`
- `npm run commands:register`
- `npm start`
- `npm run dev`

Why:

- `commands:register` changes Discord application command state.
- Prisma db push/seed changes the database.
- `npm start` and `npm run dev` run the live bot if credentials are valid.

## Secrets

Never reveal:

- `DISCORD_TOKEN`
- real `DATABASE_URL` credentials
- real `DEV_ALERT_WEBHOOK_URL`
- webhook token parts

Use `.env.example` for docs. If you must inspect `.env` to debug, mask values in
any summary.

## Handler Safety Patterns

- Commands must export a validated object with `kind`, `definition`,
  `metadata`, and `execute`.
- Component handlers must export `kind`, `route`, `defaultVisibility`, and
  `execute`.
- Use `commandMetadata`.
- Use `InteractionResponder` for replies.
- Let expected user/domain errors throw `AppError` subclasses.
- Let unexpected errors reach the executor so they are logged and alerted.

## TempVC Safety Patterns

- Normalize voice channel IDs before repository lookups.
- Guard null/empty IDs before Prisma `findUnique`.
- Keep room mutations in `TempVoiceService`.
- Keep database calls in `TempVoiceRepository`.
- Re-apply permissions after state changes that affect access.
- Do not assume Discord channel cache is complete; use `fetchChannel`.
- Preserve startup recovery behavior.

## Validation Checklist

For command changes:

- Handler discovered by `npm run start:check`.
- Metadata module matches manifest name.
- Slash command options match docs.
- User-facing visibility is intentional.
- `commands:register` was run if deployment was requested.

For TempVC changes:

- Existing tests still pass.
- Recovery tests still pass.
- Null voice state paths are safe.
- Empty-room cleanup still works.
- Panel button order still matches `docs/commands.md`.

For docs changes:

- README links work.
- Existing docs are not contradicted.
- No secret values are included.
- `npm run format:check` passes.
