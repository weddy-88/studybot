# Core Interactions

This component is the handler framework used by all modules.

## Key Files

| File                                        | Purpose                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/interactions/contracts.js`             | Validates handler exports and command metadata.                                    |
| `src/interactions/registry.js`              | Stores discovered commands, components, events, autocomplete, and prefix commands. |
| `src/interactions/dispatcher.js`            | Routes Discord interactions to handlers.                                           |
| `src/interactions/executor.js`              | Runs policies, auto-defers, executes handlers, records usage, handles errors.      |
| `src/interactions/policies.js`              | Permission, owner, feature flag, NSFW, guild-only, and cooldown checks.            |
| `src/interactions/interaction-responder.js` | Safe reply/defer/edit/follow-up wrapper.                                           |
| `src/interactions/custom-id.js`             | Component custom ID builder/parser.                                                |
| `src/utils/module-discovery.js`             | Loads modules and validates handler files.                                         |

## Handler Types

| Folder                     | Handler kind           |
| -------------------------- | ---------------------- |
| `commands/chat-input`      | Slash command          |
| `commands/context-user`    | User context menu      |
| `commands/context-message` | Message context menu   |
| `components/buttons`       | Button                 |
| `components/select-menus`  | Select menu            |
| `components/modals`        | Modal submit           |
| `autocomplete`             | Autocomplete           |
| `events`                   | Discord event          |
| `prefix-commands`          | Message prefix command |

## Command Export Shape

Commands export one object:

```js
module.exports = {
  kind: "chat-input",
  definition: slashCommandBuilder.toJSON(),
  metadata: commandMetadata({
    category: "tempvoice",
    module: "tempvc",
    guildOnly: true,
    defaultVisibility: "private",
  }),
  async execute({ app, interaction, responder }) {
    await responder.reply({ content: "Done", visibility: "private" });
  },
};
```

## Component Export Shape

Components use a stable route:

```js
module.exports = {
  kind: "button",
  route: { module: "tempvc", feature: "legacy", action: "button" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    // customId.payload contains the button-specific ID.
  },
};
```

## Policies

The executor applies policies before command execution:

- disabled commands
- guild-only commands
- owner-only commands
- NSFW commands
- required user permissions
- required bot permissions
- feature flags
- cooldowns

Expected policy/domain failures are converted to safe user messages. Unexpected
errors are logged and sent to developer alerts.

## Automatic Replies And Deferrals

The executor starts a timer for every command/component. If the handler has not
acknowledged the interaction within `interactionAutoDeferMs` (`1500` ms), it
defers automatically.

Handlers should still reply explicitly:

```js
await responder.reply({
  content: "Saved.",
  visibility: "private",
});
```

If a handler completes without acknowledging the interaction, the executor
throws an infrastructure error.

## Usage Recording

For slash/context/prefix commands, the executor records:

- command name
- user ID
- guild ID
- success boolean
- duration in milliseconds

Repository:

```text
src/database/repositories/command-usage.repository.js
```

Model:

```text
CommandUsage
```

## Error Path

Unexpected command/component errors:

```text
handler throws
  -> executor logs error
  -> devAlerts.notifyError(...)
  -> responder sends safe private message with reference ID
```

Unexpected module event errors:

```text
event handler throws
  -> register-events logs "module event failed"
  -> devAlerts.notifyError(...)
```

## AI Agent Notes

- Never add a command without `commandMetadata`.
- The `metadata.module` value must match the module manifest name.
- Use `buildCustomId` for new components instead of hand-rolled IDs.
- Run `npm run start:check` after adding, moving, or renaming handlers.
