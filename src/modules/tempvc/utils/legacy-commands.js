const { commandMetadata } = require("../../../interactions/contracts");

function tempVoiceCommand(definition, execute, options = {}) {
  return {
    kind: "chat-input",
    definition: definition.toJSON(),
    metadata: commandMetadata({
      category: options.category || "tempvoice",
      module: options.module || "tempvc",
      guildOnly: options.guildOnly ?? true,
      defaultVisibility: options.defaultVisibility || "private",
      cooldownSeconds: options.cooldownSeconds ?? 1,
      requiredUserPermissions: options.requiredUserPermissions || [],
      requiredBotPermissions: options.requiredBotPermissions || [],
      ownerOnly: options.ownerOnly || false,
      tags: options.tags || ["tempvoice"],
      examples: options.examples || [],
    }),
    execute,
  };
}

async function managedRoom(app, interaction) {
  return app.services.tempVoice.resolveManagedRoom(interaction);
}

async function fetchTargetMember(interaction, user) {
  return interaction.guild.members.fetch(user.id).catch(() => null);
}

module.exports = { fetchTargetMember, managedRoom, tempVoiceCommand };
