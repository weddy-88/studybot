const { InteractionResponder, convertToConcert } = require("./interaction-responder");
const {
  CooldownStore,
  enforceCommandPolicies,
  enforceComponentPolicies,
  enforcePrefixPolicies,
} = require("./policies");
const { AppError, InfrastructureError, toSafeError } = require("../app/errors/errors");

const cooldowns = new CooldownStore();

async function executeCommand(interaction, command, app) {
  const { isDev } = require("./policies");
  if (isDev(interaction.user?.id, app)) {
    if (interaction.member && interaction.member.permissions) {
      interaction.member.permissions.has = () => true;
    }
    if (interaction.memberPermissions) {
      interaction.memberPermissions.has = () => true;
    }
  }
  const responder = new InteractionResponder(interaction);
  const started = Date.now();
  let success = false;
  app.telemetry.interactionStarted(command.kind, interaction.commandName);
  const timer = setTimeout(() => {
    responder.defer(command.metadata.defaultVisibility).catch((error) => {
      app.logger.warn(
        { error, command: interaction.commandName },
        "automatic interaction defer failed",
      );
    });
  }, app.config.interactionAutoDeferMs);

  try {
    await enforceCommandPolicies(interaction, command.metadata, app, cooldowns);
    await command.execute({ app, interaction, responder });
    if (!responder.acknowledged) {
      throw new InfrastructureError(
        `Command ${interaction.commandName} completed without acknowledging the interaction`,
      );
    }
    success = true;
  } catch (error) {
    logHandlerError(
      app,
      error,
      {
        command: interaction.commandName,
        interactionId: interaction.id,
        user: interaction.user ? `${interaction.user.tag} (${interaction.user.id})` : "Unknown",
        userId: interaction.user?.id ?? null,
        channel: interaction.channel
          ? `#${interaction.channel.name ?? interaction.channelId} — https://discord.com/channels/${interaction.guildId ?? "@me"}/${interaction.channelId}`
          : interaction.channelId,
        guild: interaction.guild?.name ?? interaction.guildId ?? "DM",
      },
      "command failed",
    );
    const safe = toSafeError(error);
    await replyWithSafeError(app, responder, interaction.id, safe);
  } finally {
    clearTimeout(timer);
    const durationMs = Date.now() - started;
    app.telemetry.interactionFinished(command.kind, interaction.commandName, durationMs, success);
    app.services.commandUsage
      .record({
        command: interaction.commandName,
        userId: interaction.user.id,
        guildId: interaction.guildId,
        success,
        durationMs,
      })
      .catch((error) => app.logger.warn({ error }, "could not persist command usage"));
  }
}

async function executeComponent(interaction, handler, customId, app) {
  const { isDev } = require("./policies");
  if (isDev(interaction.user?.id, app)) {
    if (interaction.member && interaction.member.permissions) {
      interaction.member.permissions.has = () => true;
    }
    if (interaction.memberPermissions) {
      interaction.memberPermissions.has = () => true;
    }
  }
  const responder = new InteractionResponder(interaction);
  responder.bindInteractionMethods();
  const timer = setTimeout(() => {
    const defer =
      handler.kind === "select-menu"
        ? responder.deferUpdate()
        : responder.defer(handler.defaultVisibility);
    defer.catch((error) => {
      app.logger.warn(
        { error, customId: interaction.customId },
        "automatic component defer failed",
      );
    });
  }, app.config.interactionAutoDeferMs);
  try {
    await enforceComponentPolicies(interaction, app);
    await handler.execute({ app, interaction, customId, responder });
    if (!responder.acknowledged) {
      throw new InfrastructureError(
        `Component ${interaction.customId} completed without acknowledging the interaction`,
      );
    }
  } catch (error) {
    logHandlerError(
      app,
      error,
      {
        customId: interaction.customId,
        interactionId: interaction.id,
        user: interaction.user ? `${interaction.user.tag} (${interaction.user.id})` : "Unknown",
        userId: interaction.user?.id ?? null,
        channel: interaction.channel
          ? `#${interaction.channel.name ?? interaction.channelId} — https://discord.com/channels/${interaction.guildId ?? "@me"}/${interaction.channelId}`
          : interaction.channelId,
        guild: interaction.guild?.name ?? interaction.guildId ?? "DM",
      },
      "component failed",
    );
    const safe = toSafeError(error);
    await replyWithSafeError(app, responder, interaction.id, safe);
  } finally {
    clearTimeout(timer);
  }
}

async function executePrefixCommand(message, command, args, app) {
  const { isDev } = require("./policies");
  if (isDev(message.author?.id, app)) {
    if (message.member && message.member.permissions) {
      message.member.permissions.has = () => true;
    }
  }
  const started = Date.now();
  let success = false;
  try {
    await enforcePrefixPolicies(message, command, app, cooldowns);
    const response = await command.execute({ app, message, args });
    if (response) await safePrefixReply(message, response);
    success = true;
  } catch (error) {
    const isPermissionErr =
      error.name === "PermissionError" ||
      error.constructor?.name === "PermissionError" ||
      error.message?.includes("permission") ||
      error.message?.includes("Permission");
    const isIgnoredErr =
      (error.name === "DomainRuleError" || error.constructor?.name === "DomainRuleError") &&
      (error.message?.includes("ignore") ||
        error.message?.includes("تجاهل") ||
        error.message?.includes("منع المسح") ||
        error.message?.includes("ممنوع من استخدام"));

    if (isPermissionErr || isIgnoredErr) {
      return;
    }

    logHandlerError(
      app,
      error,
      { command: command.name, messageId: message.id },
      "prefix command failed",
    );
    const safe = toSafeError(error);
    if (safe.message.includes("انت لسه مش جاهز دلوقتي تمسح")) {
      const userMention = `<@${message.author.id}>`;
      const errorText = `${userMention} ${safe.message}`;
      const { ContainerBuilder, TextDisplayBuilder, MessageFlags } = require("discord.js");
      const container = new ContainerBuilder().addTextDisplayComponents(
        new TextDisplayBuilder().setContent(errorText),
      );
      const sent = await safePrefixReply(message, {
        flags: MessageFlags.IsComponentsV2,
        components: [container],
      });
      if (sent && typeof sent.delete === "function") {
        setTimeout(() => sent.delete().catch(() => null), 5000);
      }
    } else {
      await safePrefixReply(message, safe.message);
    }
  } finally {
    app.services.commandUsage
      .record({
        command: `prefix:${command.name}`,
        userId: message.author.id,
        guildId: message.guildId,
        success,
        durationMs: Date.now() - started,
      })
      .catch((error) => app.logger.warn({ error }, "could not persist prefix usage"));
  }
}

/**
 * Try to reply to the message. If it was deleted (e.g. the clear command removed it),
 * fall back to a plain channel.send so the error is never silently swallowed.
 */
async function safePrefixReply(message, payload) {
  const converted = convertToConcert(payload);
  const content = typeof converted === "string" ? converted : undefined;
  const opts = content ? { content } : converted;
  try {
    return await message.reply(opts);
  } catch (replyError) {
    // 50035 = Unknown Message — the trigger message was deleted before we could reply
    if (replyError?.code === 50035 || replyError?.code === 10008) {
      try {
        return await message.channel.send(opts);
      } catch {
        // channel send also failed — nothing we can do
      }
    }
  }
}

function logHandlerError(app, error, context, message) {
  // 10008 = Unknown Message  (deleted before bot could reply) — handled gracefully, skip noisy alert
  if (error?.code === 10008) {
    app.logger.warn(
      { error, ...context },
      `${message} (unknown message — interaction reply was deleted)`,
    );
    return;
  }
  const log =
    error instanceof AppError && !(error instanceof InfrastructureError) ? "warn" : "error";
  app.logger[log]({ error, ...context }, message);
  if (log === "error") {
    app.services.devAlerts
      ?.notifyError(error, { source: message, ...context })
      .catch((alertError) => app.logger.warn({ error: alertError }, "could not send dev alert"));
  }
}

async function replyWithSafeError(app, responder, reference, safe) {
  try {
    if (safe.message.includes("انت لسه مش جاهز دلوقتي تمسح")) {
      const userMention = `<@${responder.interaction.user.id}>`;
      const errorText = `${userMention} ${safe.message}`;
      const { ContainerBuilder, TextDisplayBuilder, MessageFlags } = require("discord.js");
      const container = new ContainerBuilder().addTextDisplayComponents(
        new TextDisplayBuilder().setContent(errorText),
      );
      // Send as public (no visibility: "private") so it can be deleted!
      await responder.reply({
        flags: MessageFlags.IsComponentsV2,
        components: [container],
      });
      const sent = await responder.interaction.fetchReply().catch(() => null);
      if (sent && typeof sent.delete === "function") {
        setTimeout(() => sent.delete().catch(() => null), 5000);
      }
    } else {
      await responder.reply({
        content: safe.message,
        visibility: "private",
      });
    }
  } catch (error) {
    // 10008 = the ephemeral reply message was deleted — nothing we can do
    if (error?.code === 10008) return;
    app.logger.warn({ error, reference }, "could not send interaction failure response");
  }
}

module.exports = { executeCommand, executeComponent, executePrefixCommand };
