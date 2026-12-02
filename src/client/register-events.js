const { Events } = require("discord.js");
const { dispatchInteraction } = require("../interactions/dispatcher");
const { executePrefixCommand } = require("../interactions/executor");

function registerEvents(registry, app) {
  app.client.on(Events.InteractionCreate, (interaction) => {
    dispatchInteraction(interaction, registry, app).catch((error) => {
      app.logger.error({ error, interactionId: interaction.id }, "interaction dispatch failed");
      app.services.devAlerts
        ?.notifyError(error, {
          source: "interaction dispatch failed",
          interactionId: interaction.id,
        })
        .catch((alertError) => app.logger.warn({ error: alertError }, "could not send dev alert"));
    });
  });

  for (const featureModule of registry.modules) {
    for (const handler of featureModule.events) {
      const listener = (...args) => {
        Promise.resolve(handler.execute(app, ...args)).catch((error) => {
          app.logger.error(
            { error, event: handler.event, module: featureModule.name },
            "module event failed",
          );
          app.services.devAlerts
            ?.notifyError(error, {
              source: "module event failed",
              event: handler.event,
              module: featureModule.name,
            })
            .catch((alertError) =>
              app.logger.warn({ error: alertError }, "could not send dev alert"),
            );
        });
      };
      if (handler.once) app.client.once(handler.event, listener);
      else app.client.on(handler.event, listener);
    }
  }

  if (app.config.features.prefixCommands) {
    app.client.on(Events.MessageCreate, (message) => {
      dispatchPrefixCommand(message, registry, app).catch((error) => {
        app.logger.error({ error, messageId: message.id }, "prefix dispatch failed");
        app.services.devAlerts
          ?.notifyError(error, { source: "prefix dispatch failed", messageId: message.id })
          .catch((alertError) =>
            app.logger.warn({ error: alertError }, "could not send dev alert"),
          );
      });
    });
  }
}

async function dispatchPrefixCommand(message, registry, app) {
  if (message.author.bot) return;
  const prefix = await app.services.guildSettings.prefixFor(message.guildId, app.config.prefix);
  const content = message.content.trim();
  if (!content) return;

  if (!content.startsWith(prefix)) {
    // Bare commands (no prefix) — try multi-word longest match first
    const tokens = content.split(/\s+/);
    const {
      command: bareCommand,
      args: bareArgs,
      matchedWords,
    } = resolveMultiWordCommand(tokens, registry, true);
    // Execute if it's a multi-word command name (≥2 words) OR the command explicitly allows bare usage
    if (bareCommand && (matchedWords >= 2 || bareCommand.allowBare)) {
      await executePrefixCommand(message, bareCommand, bareArgs, app);
    }
    return;
  }

  const withoutPrefix = content.slice(prefix.length).trim();
  const tokens = withoutPrefix.split(/\s+/);
  const { command, args } = resolveMultiWordCommand(tokens, registry, false);
  if (command) await executePrefixCommand(message, command, args, app);
}

/**
 * Try to match command names from longest-word to shortest.
 * e.g. tokens = ["مسح", "بعد", "link", "100"]
 *   → tries "مسح بعد" first (2 words), then "مسح" (1 word)
 */
function resolveMultiWordCommand(tokens, registry, bare) {
  // Try from longest possible name down to 1 word
  const maxWords = Math.min(tokens.length, 4); // cap at 4 words for sanity
  for (let n = maxWords; n >= 1; n--) {
    const name = tokens.slice(0, n).join(" ").toLowerCase();
    const command = registry.prefix(name);
    // Multi-word names (n>=2) are always allowed in bare mode —
    // allowBare only restricts single-word names triggered without prefix.
    if (command && (!bare || n >= 2 || command.allowBare)) {
      return { command, args: tokens.slice(n), matchedWords: n };
    }
  }
  return { command: null, args: tokens.slice(1), matchedWords: 0 };
}

module.exports = { registerEvents, dispatchPrefixCommand };
