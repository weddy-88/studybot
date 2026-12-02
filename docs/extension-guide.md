# Extension Guide

Use this guide when adding features without fighting the existing handler
architecture.

## Add A Feature Module

Create:

```text
src/modules/<feature>/<feature>.module.js
```

Example:

```js
module.exports = {
  name: "feature",
  onStart(app) {
    app.logger.info("feature started");
  },
  onStop(app) {
    app.logger.info("feature stopped");
  },
};
```

The module name must match:

```text
^[a-z0-9_-]+$
```

No central import is needed. `module-discovery.js` finds module manifests
automatically.

## Add A Slash Command

Create:

```text
src/modules/<feature>/commands/chat-input/<command>.js
```

Pattern:

```js
const { SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("example")
    .setDescription("Example command")
    .toJSON(),
  metadata: commandMetadata({
    category: "utilities",
    module: "feature",
    guildOnly: true,
    defaultVisibility: "private",
  }),
  async execute({ responder }) {
    await responder.reply({ content: "Done.", visibility: "private" });
  },
};
```

Validate:

```powershell
npm run start:check
```

Deploy to Discord:

```powershell
npm run commands:register
```

## Add A Button, Select Menu, Or Modal

Create the handler in one of:

```text
components/buttons
components/select-menus
components/modals
```

Use stable routes:

```js
module.exports = {
  kind: "button",
  route: { module: "feature", feature: "settings", action: "save" },
  defaultVisibility: "private",
  async execute({ interaction, responder }) {
    await responder.reply({ content: "Saved.", visibility: "private" });
  },
};
```

Build custom IDs through `src/interactions/custom-id.js`.

## Add An Event Handler

Create:

```text
src/modules/<feature>/events/<event-name>.js
```

Example:

```js
module.exports = {
  event: "ready",
  once: true,
  async execute(app) {
    app.logger.info("feature ready hook ran");
  },
};
```

Unexpected event errors are caught by `register-events.js`, logged, and sent to
developer alerts.

## Add A Repository

1. Add or update Prisma model in `src/database/prisma/schema.prisma`.
2. Run:

```powershell
npm run prisma:validate
npm run prisma:generate
```

3. Add repository class in `src/database/repositories`.
4. Compose it in `src/app/container/container.js` if it is shared.
5. Use it from services, not directly from Discord handlers.

For MongoDB schema updates, deployment uses:

```powershell
npm run prisma:migrate
```

This runs `prisma db push`.

## Add Localization

Shared localization files:

```text
src/locales/en-US/common.json
src/locales/ar/common.json
```

TempVC legacy localization files:

```text
src/modules/tempvc/locales/en.json
src/modules/tempvc/locales/ar.json
```

After editing shared locale files:

```powershell
npm run locales:check
```

Use named placeholders:

```json
{
  "saved": "Saved {name}."
}
```

## Add Tests

Tests live in:

```text
tests/
```

Good targets:

- pure utility functions
- env validation
- module discovery
- policies
- service behavior with mocked Discord objects
- repository behavior with mocked Prisma

Run:

```powershell
npm test
```

## AI Agent Notes

- Keep changes inside the owning module unless shared infrastructure is truly
  needed.
- Do not add a new framework for small command behavior.
- After adding handlers, `npm run start:check` is the fastest validation.
- After changing Discord command definitions, `npm run commands:register` is
  required to update Discord.
