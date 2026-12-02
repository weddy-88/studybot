const { MessageFlags } = require("discord.js");
const { customIdRoute, parseCustomId } = require("./custom-id");
const { executeCommand, executeComponent } = require("./executor");

async function dispatchInteraction(interaction, registry, app) {
  if (interaction.isAutocomplete()) {
    const handler = registry.autocompleteHandler(interaction.commandName);
    if (!handler) return interaction.respond([]);
    try {
      await handler.execute(interaction, app);
    } catch (error) {
      app.logger.error({ error, command: interaction.commandName }, "autocomplete failed");
      await interaction.respond([]).catch(() => undefined);
    }
    return;
  }

  if (interaction.isChatInputCommand()) {
    const command = registry.command("chat-input", interaction.commandName);
    if (command) await executeCommand(interaction, command, app);
    return;
  }
  if (interaction.isUserContextMenuCommand()) {
    const command = registry.command("context-user", interaction.commandName);
    if (command) await executeCommand(interaction, command, app);
    return;
  }
  if (interaction.isMessageContextMenuCommand()) {
    const command = registry.command("context-message", interaction.commandName);
    if (command) await executeCommand(interaction, command, app);
    return;
  }

  if (interaction.isButton()) return dispatchComponent("button", interaction, registry, app);
  if (interaction.isAnySelectMenu()) {
    return dispatchComponent("select-menu", interaction, registry, app);
  }
  if (interaction.isModalSubmit()) return dispatchComponent("modal", interaction, registry, app);
}

async function dispatchComponent(kind, interaction, registry, app) {
  let customId;
  try {
    customId = parseCustomId(interaction.customId);
  } catch (error) {
    app.logger.warn({ error, customId: interaction.customId }, "invalid component custom ID");
    await interaction.reply({
      content: "This control is invalid or has expired.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  const handler = registry.component(kind, customIdRoute(customId));
  if (!handler) {
    await interaction.reply({
      content: "This control is no longer available.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  await executeComponent(interaction, handler, customId, app);
}

module.exports = { dispatchInteraction };
