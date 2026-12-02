# Conventions

## JavaScript Style

- Use CommonJS.
- Import with `require(...)`.
- Export one object with `module.exports`.
- Keep filenames lowercase with hyphens where helpful.
- Prefer small services/repositories over large command handlers.
- Use Zod for untrusted environment, modal, option, config, or external payloads
  when validation is needed.

## Command Metadata

Every slash, context, and prefix command must use `commandMetadata`.

Required metadata fields:

- `category`
- `module`

Defaults are filled for:

- `cooldownSeconds`
- `requiredUserPermissions`
- `requiredBotPermissions`
- `guildOnly`
- `nsfw`
- `ownerOnly`
- `disabled`
- `examples`
- `tags`
- `defaultVisibility`
- `featureFlag`

The metadata `module` must match the module manifest name.

## Handler Responsibility

Handlers should:

- parse Discord input
- call a service or repository
- format the Discord reply
- always acknowledge the interaction

Services should:

- own domain behavior
- coordinate Discord API calls and repositories
- keep state transitions together

Repositories should:

- own Prisma access
- guard unsafe inputs when null IDs are possible
- expose domain operations instead of vague CRUD names

## Error Handling

Expected failures should throw an `AppError` subclass from:

```text
src/app/errors/errors.js
```

Unexpected failures should bubble to the executor or event wrapper. The runtime
will log them, send developer alerts when enabled, and show a safe reference to
the user.

## Component IDs

Use `buildCustomId` and route triples:

```text
module:feature:action:payload
```

Keep payloads short. Store long/current state in the database and load it when
the handler runs.

## Database Changes

The active datasource is MongoDB.

When changing schema:

```powershell
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate
```

`prisma:migrate` runs `prisma db push` for this project.

Do not document or create SQL migrations unless the Prisma datasource changes.

## Discord API Safety

- Do not assume channel/member caches are complete.
- Fetch when the service needs current state.
- Do not keep database transactions open while calling Discord APIs.
- Expect Discord permission and hierarchy failures.
- Expect rate limits on channel renames and channel creation.

## Localization

- Keep shared locale keys synchronized with `npm run locales:check`.
- TempVC legacy locales are separate from shared locales.
- Use placeholders instead of string concatenation when possible.

## AI Agent Notes

- Preserve null guards around voice state/channel IDs.
- Preserve automatic interaction deferral behavior.
- Do not print secrets from `.env`.
- Keep docs aligned with command definitions and the Prisma schema.
