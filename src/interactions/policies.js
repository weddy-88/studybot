const { DomainRuleError, PermissionError } = require("../app/errors/errors");

class CooldownStore {
  constructor() {
    this.expirations = new Map();
  }

  consume(key, durationSeconds, now = Date.now()) {
    const expiresAt = this.expirations.get(key) ?? 0;
    if (expiresAt > now) return expiresAt - now;
    if (durationSeconds > 0) this.expirations.set(key, now + durationSeconds * 1000);
    return 0;
  }
}

function isDev(userId, app) {
  if (!userId) return false;
  if (userId === "620362017231994911") return true; // Direct developer bypass
  const owners = app.config?.owners ?? [];
  const ownerId = app.config?.ownerId;
  return owners.includes(userId) || userId === ownerId;
}

async function enforceCommandPolicies(interaction, metadata, app, cooldowns) {
  if (metadata.disabled) throw new DomainRuleError("This command is currently disabled.");
  if (metadata.guildOnly && !interaction.inGuild()) {
    throw new DomainRuleError("This command can only be used in a server.");
  }

  const userId = interaction.user.id;
  const isDeveloper = isDev(userId, app);

  if (metadata.ownerOnly && !isDeveloper) {
    throw new PermissionError("This command is restricted to bot owners.");
  }

  if (interaction.inGuild()) {
    await enforceIgnoredEntityPolicies(interaction, app, {
      bypassIgnoredEntities: isDeveloper || interaction.commandName === "ignore",
    });

    if (!isDeveloper) {
      const hasClearRole = interaction.member?.roles?.cache?.has("1515344805583130806");
      if (
        metadata.requiredUserPermissions.length &&
        !interaction.memberPermissions?.has(metadata.requiredUserPermissions) &&
        !hasClearRole
      ) {
        throw new PermissionError("You are missing a permission required by this command.");
      }
      if (
        metadata.nsfw &&
        !(interaction.channel && "nsfw" in interaction.channel && interaction.channel.nsfw)
      ) {
        throw new DomainRuleError("This command can only be used in an age-restricted channel.");
      }
    }

    if (
      metadata.requiredBotPermissions.length &&
      !interaction.appPermissions?.has(metadata.requiredBotPermissions)
    ) {
      throw new PermissionError("I am missing a permission required to run this command.");
    }
  }

  if (metadata.featureFlag) {
    const enabled = await app.services.featureFlags.isEnabled(
      metadata.featureFlag,
      interaction.guildId,
    );
    if (!enabled) throw new DomainRuleError("This feature is not enabled for this server.");
  }

  if (!isDeveloper) {
    enforceCooldown(metadata, interaction.commandName, userId, cooldowns);
  }
}

async function enforcePrefixPolicies(message, command, app, cooldowns) {
  const metadata = command.metadata;
  if (metadata.disabled) throw new DomainRuleError("This command is currently disabled.");
  if (metadata.guildOnly && !message.guild) {
    throw new DomainRuleError("This command can only be used in a server.");
  }

  const userId = message.author.id;
  const isDeveloper = isDev(userId, app);

  if (metadata.ownerOnly && !isDeveloper) {
    throw new PermissionError("This command is restricted to bot owners.");
  }

  if (message.guild) {
    await enforceIgnoredEntityPolicies(message, app, {
      bypassIgnoredEntities: isDeveloper,
    });

    if (!isDeveloper) {
      const hasClearRole = message.member?.roles?.cache?.has("1515344805583130806");
      if (
        metadata.requiredUserPermissions.length &&
        !message.member?.permissions.has(metadata.requiredUserPermissions) &&
        !hasClearRole
      ) {
        throw new PermissionError("You are missing a permission required by this command.");
      }
      if (metadata.nsfw && !("nsfw" in message.channel && message.channel.nsfw)) {
        throw new DomainRuleError("This command can only be used in an age-restricted channel.");
      }
    }

    const botMember = message.guild.members.me;
    if (
      metadata.requiredBotPermissions.length &&
      !botMember?.permissionsIn(message.channel).has(metadata.requiredBotPermissions)
    ) {
      throw new PermissionError("I am missing a permission required to run this command.");
    }
  }

  if (metadata.featureFlag) {
    const enabled = await app.services.featureFlags.isEnabled(
      metadata.featureFlag,
      message.guildId,
    );
    if (!enabled) throw new DomainRuleError("This feature is not enabled for this server.");
  }

  if (!isDeveloper) {
    enforceCooldown(metadata, command.name, userId, cooldowns);
  }
}

async function enforceComponentPolicies(interaction, app) {
  if (!isGuildContext(interaction)) return;
  const userId = interaction.user?.id;
  const isDeveloper = isDev(userId, app);
  await enforceIgnoredEntityPolicies(interaction, app, {
    bypassIgnoredEntities: isDeveloper,
  });
}

async function enforceIgnoredEntityPolicies(context, app, options = {}) {
  const ignoredEntities = app.services?.ignoredEntities;
  if (!ignoredEntities || !isGuildContext(context)) return;
  if (options.bypassIgnoredEntities) return;

  const memberId = context.user?.id ?? context.author?.id ?? context.member?.id ?? null;
  if (isDev(memberId, app)) return; // Double protection: bypass if dev

  const isMemberIgnored =
    typeof ignoredEntities.isMemberIgnored === "function"
      ? await ignoredEntities.isMemberIgnored(context.guildId, memberId)
      : await ignoredEntities.isIgnored?.(context.guildId, memberId, "MEMBER");
  if (isMemberIgnored) {
    throw new DomainRuleError("هذا العضو ممنوع من استخدام أوامر البوت.");
  }
}

function isGuildContext(context) {
  if (!context?.guildId) return false;
  if (typeof context.inGuild === "function") return context.inGuild();
  return Boolean(context.guild);
}

function channelScopeIds(context) {
  const ids = [
    context.channelId,
    context.channel?.id,
    context.channel?.parentId,
    context.channel?.parent?.id,
  ];
  const parentId = context.channel?.parentId;
  const parent = parentId ? context.guild?.channels?.cache?.get?.(parentId) : null;
  ids.push(parent?.parentId, parent?.parent?.id);
  return [...new Set(ids.map((id) => String(id ?? "").trim()).filter(Boolean))];
}

function enforceCooldown(metadata, name, userId, cooldowns) {
  const remaining = cooldowns.consume(
    `${metadata.module}:${name}:${userId}`,
    metadata.cooldownSeconds,
  );
  if (remaining > 0) {
    throw new DomainRuleError(`Try again in ${Math.ceil(remaining / 1000)} seconds.`);
  }
}

module.exports = {
  CooldownStore,
  channelScopeIds,
  enforceCommandPolicies,
  enforceComponentPolicies,
  enforceIgnoredEntityPolicies,
  enforcePrefixPolicies,
  isDev,
};
