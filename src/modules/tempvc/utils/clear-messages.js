const {
  AttachmentBuilder,
  Collection,
  ComponentType,
  ContainerBuilder,
  FileBuilder,
  MessageFlags,
  PermissionFlagsBits,
  TextDisplayBuilder,
} = require("discord.js");
const { ExportReturnType, generateFromMessages } = require("discord-html-transcripts");
const { DomainRuleError, PermissionError } = require("../../../app/errors/errors");
const { channelScopeIds, isDev } = require("../../../interactions/policies");

const CLEAR_MODES = Object.freeze(["all", "user", "after", "embeds", "humans", "images", "bots"]);
const CLEAR_MODAL_INPUT = "txt_clear_target";
const CLEAR_MODAL_ROUTE = Object.freeze({ module: "tempvc", feature: "clear", action: "modal" });
const CLEAR_MODAL_MODES = Object.freeze(["user", "after"]);
const MAX_BULK_DELETE_SIZE = 100;
const MAX_SCAN_LIMIT = 5000;
const BULK_DELETE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const DELETE_BATCH_DELAY_MS = 750;
const CLEAR_SUCCESS_EMOJI = "<a:check:1520496297897886006>";
const IMAGE_URL_PATTERN = /\.(?:png|jpe?g|gif|webp)(?:[?#].*)?$/i;
const SNOWFLAKE_PATTERN = /^\d{17,20}$/;
const LOCALIZED_DIGIT_PATTERN = /[\u0660-\u0669\u06f0-\u06f9]/g;

const REQUIRED_BOT_PERMISSIONS = Object.freeze([
  ["ViewChannel", PermissionFlagsBits.ViewChannel],
  ["SendMessages", PermissionFlagsBits.SendMessages],
  ["ReadMessageHistory", PermissionFlagsBits.ReadMessageHistory],
  ["ManageMessages", PermissionFlagsBits.ManageMessages],
  ["AttachFiles", PermissionFlagsBits.AttachFiles],
]);

const LIMIT_ROLE_ID = "1515344805583130806";
const COOLDOWN_DURATION_MS = 5 * 60 * 1000;
const MAX_DELETION_LIMIT = 100;

function checkClearRateLimit(app, userId, member) {
  const hasRole = member?.roles?.cache?.has(LIMIT_ROLE_ID);
  if (!hasRole) {
    return { isRateLimited: false };
  }

  const now = Date.now();
  app.clearRateLimits = app.clearRateLimits || new Map();
  let userHistory = app.clearRateLimits.get(userId) || [];

  userHistory = userHistory.filter((entry) => now - entry.timestamp < COOLDOWN_DURATION_MS);
  app.clearRateLimits.set(userId, userHistory);

  const totalDeleted = userHistory.reduce((sum, entry) => sum + entry.count, 0);
  const remainingQuota = MAX_DELETION_LIMIT - totalDeleted;

  if (remainingQuota <= 0) {
    const oldestEntry = userHistory[0];
    const nextAvailableTime = oldestEntry
      ? oldestEntry.timestamp + COOLDOWN_DURATION_MS
      : now + COOLDOWN_DURATION_MS;
    return {
      isRateLimited: true,
      remainingQuota: 0,
      nextAvailableTime,
    };
  }

  return {
    isRateLimited: false,
    remainingQuota,
  };
}

function recordClearUsage(app, userId, count) {
  if (count <= 0) return;
  app.clearRateLimits = app.clearRateLimits || new Map();
  const userHistory = app.clearRateLimits.get(userId) || [];
  userHistory.push({ timestamp: Date.now(), count });
  app.clearRateLimits.set(userId, userHistory);
}

async function runClearMessages({
  app,
  interaction,
  responder,
  count,
  mode,
  extra = {},
  isPrefix = false,
  commandMessageId = null,
}) {
  validateClearInput(count, mode);
  const channel = ensureClearTextChannel(interaction.channel);
  await ensureClearChannelNotIgnored(app, interaction);
  await ensureClearModerator(app, interaction);
  ensureClearBotPermissions(interaction.guild, channel);

  const rateLimitResult = checkClearRateLimit(app, interaction.user.id, interaction.member);
  if (rateLimitResult.isRateLimited) {
    const nextAvailableTime = rateLimitResult.nextAvailableTime;
    const discordTimestamp = Math.ceil(nextAvailableTime / 1000);

    throw new DomainRuleError(
      `انت لسه مش جاهز دلوقتي تمسح و الحد المسموح ليك 100 كل 5 د. (<t:${discordTimestamp}:R>)`,
    );
  }

  let countToClear = count;
  if (rateLimitResult.remainingQuota !== undefined && rateLimitResult.remainingQuota < count) {
    countToClear = rateLimitResult.remainingQuota;
  }

  const logChannel = await resolveClearLogChannel(app, interaction.guild);
  if (logChannel) ensureLogChannelPermissions(logChannel.guild ?? interaction.guild, logChannel);

  const fetchExtra = { ...extra };
  if (isPrefix && commandMessageId) {
    fetchExtra.beforeMessageId = commandMessageId;
  }

  const fetched = await fetchMessagesForClear(channel, countToClear, mode, fetchExtra);

  if (isPrefix && commandMessageId) {
    const commandMessage = await channel.messages.fetch(commandMessageId).catch(() => null);
    if (commandMessage) {
      fetched.matchedMessages.unshift(commandMessage);
    }
  }

  if (fetched.matchedMessages.length === 0) {
    await responder.reply({
      content: "لم يتم العثور على رسائل مطابقة لهذا النوع.",
      visibility: "private",
    });
    return;
  }

  const safety = applySafetyFilters(fetched.matchedMessages);
  if (safety.messages.length === 0) {
    await responder.reply({
      content: skippedOnlyMessage(safety),
      visibility: "private",
    });
    return;
  }

  let transcriptHtml;
  try {
    transcriptHtml = await generateClearTranscript(safety.messages, channel);
  } catch (error) {
    app.logger.error({ error, channelId: channel.id }, "[ClearCommand:Transcript] failed");
    throw new DomainRuleError("تعذر إنشاء ملف الترانسكريبت قبل المسح.");
  }

  app.ignoredBulkDeletes = app.ignoredBulkDeletes || new Set();
  app.ignoredBulkDeletes.add(channel.id);

  const deletion = await bulkDeleteInChunks(channel, safety.messages, app.logger);

  const isRateLimitedUser = interaction.member?.roles?.cache?.has(LIMIT_ROLE_ID);
  if (isRateLimitedUser && deletion.deletedCount > 0) {
    const countToRecord =
      isPrefix && commandMessageId ? Math.max(0, deletion.deletedCount - 1) : deletion.deletedCount;
    recordClearUsage(app, interaction.user.id, countToRecord);
  }

  setTimeout(() => {
    app.ignoredBulkDeletes?.delete(channel.id);
  }, 4000);
  const imageAttachments = collectImageAttachments(safety.messages);
  const summary = {
    channel,
    moderator: interaction.user,
    mode,
    targetUser: extra.targetUser ?? null,
    afterMessageId: extra.afterMessageId ?? null,
    afterMessageLink: extra.afterMessageLink ?? null,
    requestedCount: countToClear,
    fetchedCount: fetched.fetchedCount,
    matchedCount: fetched.matchedMessages.length,
    deletedCount: deletion.deletedCount,
    skippedPinnedCount: safety.skippedPinnedCount,
    skippedOldCount: safety.skippedOldCount,
    failedCount: deletion.failedCount,
    participants: summarizeParticipants(safety.messages),
    timestamp: Math.floor(Date.now() / 1000),
    imageAttachments,
  };

  const filename = clearTranscriptFilename(channel);
  let logDelivered = false;
  if (logChannel) {
    try {
      await sendClearLog(logChannel, summary, transcriptHtml, filename);
      logDelivered = true;
    } catch (error) {
      app.logger.warn({ error, channelId: logChannel.id }, "[ClearCommand:Log] failed");
    }
  }

  let feedbackText;
  if (isPrefix) {
    const actualDeleted = Math.max(0, summary.deletedCount - (commandMessageId ? 1 : 0));
    feedbackText = `${CLEAR_SUCCESS_EMOJI} **\`${actualDeleted}\` رسالة تم تنظيفها بواسطة ${interaction.user}**`;
  } else {
    feedbackText = clearFeedback(summary, logChannel, logDelivered);
  }

  const reply = {
    allowedMentions: isPrefix ? { users: [interaction.user.id] } : undefined,
    content: feedbackText,
    visibility: "private",
  };
  if (!logDelivered) {
    reply.files = [clearTranscriptAttachment(transcriptHtml, filename)];
  }

  const sentReply = await responder.reply(reply);

  if (isPrefix && sentReply && typeof sentReply.delete === "function") {
    setTimeout(() => {
      sentReply.delete().catch(() => null);
    }, 5000);
  }
}

function validateClearInput(count, mode) {
  if (!Number.isInteger(count) || count < 1 || count > 1000) {
    throw new DomainRuleError("عدد الرسائل يجب أن يكون بين 1 و 1000.");
  }
  if (!CLEAR_MODES.includes(mode)) {
    throw new DomainRuleError("نوع المسح غير صالح.");
  }
}

async function ensureClearModerator(app, interaction) {
  if (isDev(interaction.user?.id, app)) return;
  if (interaction.member?.roles?.cache?.has("1515344805583130806")) return;
  const memberPermissions = interaction.memberPermissions ?? interaction.member?.permissions;
  if (memberPermissions?.has(PermissionFlagsBits.ManageMessages)) return;

  throw new PermissionError("لا يمكنك استخدام هذا الأمر إلا بصلاحية Manage Messages.");
}

function ensureClearTextChannel(channel) {
  if (
    !channel?.isTextBased?.() ||
    !channel.messages?.fetch ||
    typeof channel.bulkDelete !== "function"
  ) {
    throw new DomainRuleError("استخدم هذا الأمر داخل قناة نصية يمكن مسح رسائلها.");
  }
  return channel;
}

async function ensureClearChannelNotIgnored(app, interaction) {
  if (isDev(interaction.user?.id, app)) return;
  const ignoredEntities = app.services?.ignoredEntities;
  if (!ignoredEntities || !interaction.guildId) return;
  const channelIds = channelScopeIds(interaction);
  const isIgnored =
    typeof ignoredEntities.isAnyChannelIgnored === "function"
      ? await ignoredEntities.isAnyChannelIgnored(interaction.guildId, channelIds)
      : await fallbackAnyIgnoredChannel(ignoredEntities, interaction.guildId, channelIds);
  if (isIgnored) {
    throw new DomainRuleError("هذه الروم موجودة في ignore channel، لذلك لا يمكن مسح الرسائل فيها.");
  }
}

async function fallbackAnyIgnoredChannel(repository, guildId, channelIds) {
  for (const channelId of channelIds) {
    if (await repository.isIgnored(guildId, channelId, "CHANNEL")) return true;
  }
  return false;
}

function ensureClearBotPermissions(guild, channel) {
  const missing = missingPermissions(guild, channel, REQUIRED_BOT_PERMISSIONS);
  if (missing.length) {
    throw new PermissionError(`تنقصني صلاحيات في هذه القناة: ${missing.join(", ")}.`);
  }
}

function ensureLogChannelPermissions(guild, channel) {
  const missing = missingPermissions(guild, channel, [
    ["ViewChannel", PermissionFlagsBits.ViewChannel],
    ["SendMessages", PermissionFlagsBits.SendMessages],
    ["AttachFiles", PermissionFlagsBits.AttachFiles],
  ]);
  if (missing.length) {
    throw new PermissionError(`لا أستطيع إرسال ملف اللوج في قناة اللوج: ${missing.join(", ")}.`);
  }
}

function missingPermissions(guild, channel, required) {
  const me = guild?.members?.me;
  const permissions = me ? channel.permissionsFor(me) : null;
  if (!permissions) return required.map(([name]) => name);
  return required.filter(([, bit]) => !permissions.has(bit)).map(([name]) => name);
}

async function resolveClearLogChannel(app, guild) {
  if (app.config.clearLogChannelId) {
    const configured =
      guild.channels.cache.get(app.config.clearLogChannelId) ??
      (await app.client.channels.fetch(app.config.clearLogChannelId).catch(() => null));
    if (configured?.isTextBased?.() && configured.send) return configured;
  }

  const service = app.services.tempVoice;
  const config = await service?.config(guild.id).catch(() => null);
  if (!config?.logChannelId) return null;
  const channel = await service.fetchChannel(guild, config.logChannelId);
  return channel?.isTextBased?.() && channel.send ? channel : null;
}

async function fetchMessagesForClear(channel, count, mode, extra = {}) {
  if (mode === "after") return fetchMessagesAfter(channel, count, extra.afterMessageId);

  const matchedMessages = [];
  let fetchedCount = 0;
  let before = extra.beforeMessageId;
  const scanLimit = mode === "all" ? count : MAX_SCAN_LIMIT;

  while (matchedMessages.length < count && fetchedCount < scanLimit) {
    const limit =
      mode === "all"
        ? Math.min(MAX_BULK_DELETE_SIZE, count - fetchedCount)
        : Math.min(MAX_BULK_DELETE_SIZE, scanLimit - fetchedCount);
    if (limit <= 0) break;

    const batch = await channel.messages.fetch({ limit, ...(before ? { before } : {}) });
    if (!batch.size) break;

    fetchedCount += batch.size;
    const ordered = sortMessagesNewestFirst([...batch.values()]);
    for (const message of ordered) {
      if (matchedMessages.length >= count) break;
      if (matchesClearMode(message, mode, extra)) matchedMessages.push(message);
    }

    before = oldestMessageId(ordered);
    if (!before || batch.size < limit) break;
  }

  return { fetchedCount, matchedMessages };
}

async function fetchRecentMessages(channel, count) {
  const messages = [];
  let before;

  while (messages.length < count) {
    const limit = Math.min(MAX_BULK_DELETE_SIZE, count - messages.length);
    const batch = await channel.messages.fetch({ limit, ...(before ? { before } : {}) });
    if (!batch.size) break;

    const ordered = sortMessagesNewestFirst([...batch.values()]);
    messages.push(...ordered);
    before = oldestMessageId(ordered);
    if (!before || batch.size < limit) break;
  }

  return messages;
}

async function fetchMessagesAfter(channel, count, afterMessageId) {
  if (!SNOWFLAKE_PATTERN.test(String(afterMessageId ?? ""))) {
    throw new DomainRuleError("معرف الرسالة غير صالح.");
  }

  const matchedMessages = [];
  let fetchedCount = 0;
  let before;

  while (matchedMessages.length < count && fetchedCount < MAX_SCAN_LIMIT) {
    const limit = Math.min(MAX_BULK_DELETE_SIZE, MAX_SCAN_LIMIT - fetchedCount);
    const batch = await channel.messages.fetch({ limit, ...(before ? { before } : {}) });
    if (!batch.size) break;

    fetchedCount += batch.size;
    const ordered = sortMessagesNewestFirst([...batch.values()]);
    for (const message of ordered) {
      if (message.id === afterMessageId) {
        return { fetchedCount, matchedMessages };
      }
      if (isSnowflakeGreater(message.id, afterMessageId)) {
        matchedMessages.push(message);
        if (matchedMessages.length >= count) break;
      }
    }

    const oldest = ordered[ordered.length - 1];
    before = oldest?.id;
    if (!before || !isSnowflakeGreater(before, afterMessageId) || batch.size < limit) break;
  }

  return { fetchedCount, matchedMessages };
}

function matchesClearMode(message, mode, extra = {}) {
  if (mode === "all" || mode === "after") return true;
  if (mode === "user") return message.author?.id === extra.targetUserId;
  if (mode === "embeds") return message.embeds?.length > 0;
  if (mode === "humans") return !message.author?.bot;
  if (mode === "bots") return Boolean(message.author?.bot);
  if (mode === "images") return messageHasImage(message);
  return false;
}

function messageHasImage(message) {
  const attachmentHasImage = message.attachments?.some?.((attachment) => {
    return (
      attachment.contentType?.startsWith("image/") ||
      IMAGE_URL_PATTERN.test(attachment.url ?? "") ||
      IMAGE_URL_PATTERN.test(attachment.name ?? "")
    );
  });
  if (attachmentHasImage) return true;

  return Boolean(
    message.embeds?.some?.((embed) =>
      [
        embed.image?.url,
        embed.image?.proxyURL,
        embed.thumbnail?.url,
        embed.thumbnail?.proxyURL,
      ].some((url) => typeof url === "string" && url.length > 0),
    ),
  );
}

function applySafetyFilters(messages, now = Date.now()) {
  const safeMessages = [];
  const seen = new Set();
  let skippedPinnedCount = 0;
  let skippedOldCount = 0;

  for (const message of messages) {
    if (!message?.id || seen.has(message.id)) continue;
    seen.add(message.id);
    if (message.pinned) {
      skippedPinnedCount += 1;
      continue;
    }
    if (isOlderThanBulkDeleteLimit(message, now)) {
      skippedOldCount += 1;
      continue;
    }
    safeMessages.push(message);
  }

  return { messages: safeMessages, skippedPinnedCount, skippedOldCount };
}

function isOlderThanBulkDeleteLimit(message, now = Date.now()) {
  const created = Number(message.createdTimestamp ?? message.createdAt?.getTime?.() ?? 0);
  if (!Number.isFinite(created) || created <= 0) return false;
  return now - created >= BULK_DELETE_MAX_AGE_MS;
}

async function generateClearTranscript(messages, channel) {
  const ordered = sortMessagesOldestFirst(messages);
  const memberMap = await fetchTranscriptMembers(ordered, channel.guild);
  const transcriptMessages = polyfillComponentsV2ForTranscript(ordered, memberMap);

  const {
    sanitizeMessagesForTranscript,
    injectDecorationsAndOwner,
  } = require("./transcript-enhancer");
  const sanitizedMessages = sanitizeMessagesForTranscript(transcriptMessages);

  const rawHtml = await generateFromMessages(sanitizedMessages, channel, {
    returnType: ExportReturnType.String,
    poweredBy: false,
    saveImages: false,
    hydrate: true,
    footerText: "Exported {number} cleared message{s}.",
  });

  return injectDecorationsAndOwner(null, channel.guild, sanitizedMessages, rawHtml);
}

async function fetchTranscriptMembers(messages, guild) {
  const memberMap = new Map();
  if (!guild?.members?.fetch) return memberMap;
  const userIds = [...new Set(messages.map((message) => message.author?.id).filter(Boolean))];
  for (const userId of userIds) {
    const member = await guild.members.fetch(userId).catch(() => null);
    if (member) memberMap.set(userId, member);
  }
  return memberMap;
}

function polyfillComponentsV2ForTranscript(messages, memberMap = new Map()) {
  return messages.map((message) => {
    try {
      const text = extractComponentsV2Text(message);
      const member = memberMap.get(message.author?.id);
      if (!text && !member) return message;
      const fakeEmbed = {
        title: "Components V2 Text",
        description: text.slice(0, 4096),
        fields: [],
        hexColor: "#5865F2",
        author: null,
        footer: null,
        image: null,
        thumbnail: null,
        timestamp: null,
        url: null,
      };
      return new Proxy(message, {
        get(target, property, receiver) {
          if (property === "member" && member) return member;
          if (property === "embeds" && text) return [...(target.embeds ?? []), fakeEmbed];
          return Reflect.get(target, property, receiver);
        },
      });
    } catch (error) {
      console.warn("[ClearCommand:Transcript] Components V2 polyfill failed", error);
      return message;
    }
  });
}

function extractComponentsV2Text(message) {
  if (!hasComponentsV2Flag(message)) return "";
  const lines = [];
  const visit = (component) => {
    if (!component || typeof component !== "object") return;
    if (component.type === ComponentType.TextDisplay && typeof component.content === "string") {
      const content = component.content.trim();
      if (content) lines.push(content);
    }
    if (Array.isArray(component.components)) {
      for (const child of component.components) visit(child);
    }
    if (component.accessory) visit(component.accessory);
  };
  for (const component of message.components ?? []) visit(component);
  return lines.join("\n\n").trim();
}

function hasComponentsV2Flag(message) {
  try {
    if (typeof message.flags?.has === "function")
      return message.flags.has(MessageFlags.IsComponentsV2);
    return Boolean(
      Number(message.flags?.bitfield ?? message.flags ?? 0) & MessageFlags.IsComponentsV2,
    );
  } catch {
    return false;
  }
}

async function bulkDeleteInChunks(channel, messages, logger) {
  const ordered = sortMessagesNewestFirst(messages);
  let deletedCount = 0;
  let failedCount = 0;

  for (const chunk of chunks(ordered, MAX_BULK_DELETE_SIZE)) {
    try {
      if (chunk.length === 1) {
        await chunk[0].delete();
        deletedCount += 1;
      } else {
        const collection = new Collection(chunk.map((message) => [message.id, message]));
        const deleted = await channel.bulkDelete(collection, true);
        deletedCount += deleted.size;
        failedCount += Math.max(0, chunk.length - deleted.size);
      }
    } catch (error) {
      logger?.warn?.({ error, channelId: channel.id }, "[ClearCommand:Delete] batch failed");
      const individual = await deleteIndividually(chunk, logger);
      deletedCount += individual.deletedCount;
      failedCount += individual.failedCount;
    }
    if (chunk.length === MAX_BULK_DELETE_SIZE) await delay(DELETE_BATCH_DELAY_MS);
  }

  return { deletedCount, failedCount };
}

async function deleteIndividually(messages, logger) {
  let deletedCount = 0;
  let failedCount = 0;
  for (const message of messages) {
    try {
      await message.delete();
      deletedCount += 1;
    } catch (error) {
      failedCount += 1;
      logger?.warn?.({ error, messageId: message.id }, "[ClearCommand:Delete] message failed");
    }
  }
  return { deletedCount, failedCount };
}

async function sendClearLog(logChannel, summary, transcriptHtml, filename) {
  const attachment = clearTranscriptAttachment(transcriptHtml, filename);
  const text = clearLogText(summary);
  const container = new ContainerBuilder()
    .setAccentColor(0x5865f2)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addFileComponents(new FileBuilder().setURL(`attachment://${filename}`));

  try {
    await logChannel.send({
      flags: MessageFlags.IsComponentsV2,
      components: [container],
      files: [attachment],
    });
  } catch (error) {
    console.warn("[ClearCommand:Log] Components V2 send failed, falling back", error);
    await logChannel.send({
      content: text,
      files: [clearTranscriptAttachment(transcriptHtml, filename)],
    });
  }

  // Send up to 10 images individually
  const images = summary.imageAttachments ?? [];
  const toSend = images.slice(0, 10);
  for (const img of toSend) {
    try {
      await logChannel.send({
        content: `\`📎 صورة محذوفة\` من ${img.authorMention} في <#${summary.channel.id}>`,
        files: [img.url],
      });
    } catch (error) {
      console.warn("[ClearCommand:Log] image forward failed", error);
    }
  }
}

function clearLogText(summary) {
  const lines = [
    "### 📄 Clear Transcript",
    `> **Channel:** <#${summary.channel.id}>`,
    `> **Channel ID:** \`${summary.channel.id}\``,
    `> **Moderator:** <@${summary.moderator.id}>`,
    `> **Moderator ID:** \`${summary.moderator.id}\``,
    `> **Mode:** \`${summary.mode}\``,
  ];
  if (summary.targetUser) {
    lines.push(`> **Target user:** <@${summary.targetUser.id}>`);
  }
  if (summary.afterMessageId) {
    lines.push(`> **After message:** ${summary.afterMessageLink ?? summary.afterMessageId}`);
  }
  lines.push(
    `> **Requested:** \`${summary.requestedCount}\``,
    `> **Fetched:** \`${summary.fetchedCount}\``,
    `> **Matched:** \`${summary.matchedCount}\``,
    `> **Deleted:** \`${summary.deletedCount}\``,
    `> **Skipped pinned:** \`${summary.skippedPinnedCount}\``,
    `> **Skipped old:** \`${summary.skippedOldCount}\``,
    `> **Failed:** \`${summary.failedCount}\``,
    `> **Time:** <t:${summary.timestamp}:f>`,
    "",
    "👥 **المشاركون في الترانسكريبت:**",
  );
  if (summary.participants.length) {
    for (const participant of summary.participants.slice(0, 15)) {
      lines.push(`> <@${participant.userId}> — **${participant.count}** رسالة`);
    }
    if (summary.participants.length > 15) {
      lines.push(`> و ${summary.participants.length - 15} مشاركين آخرين...`);
    }
  } else {
    lines.push("> لا يوجد");
  }
  return lines.join("\n");
}

function summarizeParticipants(messages) {
  const counts = new Map();
  for (const message of messages) {
    const userId = message.author?.id;
    if (!userId) continue;
    counts.set(userId, (counts.get(userId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([userId, count]) => ({ userId, count }))
    .sort((a, b) => b.count - a.count);
}

function collectImageAttachments(messages) {
  const results = [];
  for (const message of messages) {
    for (const attachment of message.attachments?.values?.() ?? []) {
      const isImg =
        attachment.contentType?.startsWith("image/") ||
        IMAGE_URL_PATTERN.test(attachment.url ?? "") ||
        IMAGE_URL_PATTERN.test(attachment.name ?? "");
      if (isImg) {
        results.push({
          url: attachment.url,
          name: attachment.name,
          authorMention: `<@${message.author?.id}>`,
          authorId: message.author?.id,
        });
      }
    }
  }
  return results;
}

function clearTranscriptAttachment(transcriptHtml, filename) {
  return new AttachmentBuilder(Buffer.from(transcriptHtml), { name: filename });
}

function clearTranscriptFilename(channel) {
  const safeName = String(channel.name ?? channel.id)
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return `clear-log-${safeName || channel.id}-${Date.now()}.html`;
}

function clearFeedback(summary, logChannel, logDelivered) {
  const skipped = summary.skippedPinnedCount + summary.skippedOldCount;
  const base =
    skipped > 0
      ? `${CLEAR_SUCCESS_EMOJI} تم مسح ${summary.deletedCount} رسالة، وتم تخطي ${skipped} رسالة لأنها مثبتة أو أقدم من 14 يوم.`
      : `${CLEAR_SUCCESS_EMOJI} تم مسح ${summary.deletedCount} رسالة.`;
  const failed = summary.failedCount > 0 ? ` فشل مسح ${summary.failedCount} رسالة.` : "";
  if (logDelivered && logChannel)
    return `${base}${failed} تم حفظ اللوج في ${logChannel.toString()}.`;
  if (!logChannel) {
    return `${base}${failed} لا توجد قناة لوج محددة، لذلك تم إرفاق ملف الترانسكريبت هنا.`;
  }
  return `${base}${failed} تعذر إرسال اللوج لقناة اللوج، لذلك تم إرفاق ملف الترانسكريبت هنا.`;
}

function skippedOnlyMessage(safety) {
  const skipped = safety.skippedPinnedCount + safety.skippedOldCount;
  if (!skipped) return "لم يتم العثور على رسائل قابلة للمسح.";
  return `تم العثور على رسائل مطابقة، لكن تم تخطي ${skipped} رسالة لأنها مثبتة أو أقدم من 14 يوم.`;
}

function parseLocalizedInteger(input) {
  return Number.parseInt(normalizeLocalizedDigits(input), 10);
}

function normalizeLocalizedDigits(input) {
  return String(input ?? "").replace(LOCALIZED_DIGIT_PATTERN, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code <= 0x0669 ? code - 0x0660 : code - 0x06f0);
  });
}

function parseUserIdOrMention(input) {
  const value = String(input ?? "").trim();
  const mention = value.match(/^<@!?(\d{17,20})>$/);
  if (mention) return mention[1];
  if (SNOWFLAKE_PATTERN.test(value)) return value;
  return null;
}

function parseMessageIdOrLink(input) {
  const value = String(input ?? "").trim();
  if (SNOWFLAKE_PATTERN.test(value))
    return { messageId: value, link: null, channelId: null, guildId: null };

  const match = value.match(
    /^https?:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/channels\/(?<guildId>\d{17,20}|@me)\/(?<channelId>\d{17,20})\/(?<messageId>\d{17,20})(?:\?.*)?$/i,
  );
  if (!match?.groups) return null;
  return {
    guildId: match.groups.guildId,
    channelId: match.groups.channelId,
    messageId: match.groups.messageId,
    link: value,
  };
}

async function resolveClearTargetUser(interaction, input) {
  const targetUserId = parseUserIdOrMention(input);
  if (!targetUserId) throw new DomainRuleError("معرف العضو أو المنشن غير صالح.");
  const targetUser = await interaction.client.users.fetch(targetUserId).catch(() => null);
  if (!targetUser) throw new DomainRuleError("لم أستطع العثور على هذا العضو.");
  return { targetUserId, targetUser };
}

async function resolveAfterMessage(interaction, input) {
  const parsed = parseMessageIdOrLink(input);
  if (!parsed) throw new DomainRuleError("معرف الرسالة أو رابط الرسالة غير صالح.");
  if (parsed.guildId && parsed.guildId !== "@me" && parsed.guildId !== interaction.guildId) {
    throw new DomainRuleError("رابط الرسالة ليس من هذا السيرفر.");
  }
  if (parsed.channelId && parsed.channelId !== interaction.channelId) {
    throw new DomainRuleError("رابط الرسالة يجب أن يكون من نفس القناة.");
  }
  const message = await interaction.channel.messages.fetch(parsed.messageId).catch(() => null);
  if (!message) throw new DomainRuleError("لم أستطع العثور على الرسالة في هذه القناة.");
  return {
    afterMessageId: message.id,
    afterMessageLink:
      parsed.link ??
      `https://discord.com/channels/${interaction.guildId}/${interaction.channelId}/${message.id}`,
  };
}

function encodeClearModalPayload(mode, count, userId) {
  validateClearInput(count, mode);
  if (!CLEAR_MODAL_MODES.includes(mode)) throw new DomainRuleError("هذا النوع لا يحتاج إلى مودال.");
  return `${mode}.${count}.${userId}`;
}

function decodeClearModalPayload(payload) {
  const [mode, rawCount, userId] = String(payload ?? "").split(".");
  const count = Number.parseInt(rawCount, 10);
  validateClearInput(count, mode);
  if (!CLEAR_MODAL_MODES.includes(mode) || !SNOWFLAKE_PATTERN.test(userId ?? "")) {
    throw new DomainRuleError("هذا المودال غير صالح أو انتهت صلاحيته.");
  }
  return { mode, count, userId };
}

function sortMessagesNewestFirst(messages) {
  return [...messages].sort((a, b) => compareSnowflakes(b.id, a.id));
}

function sortMessagesOldestFirst(messages) {
  return [...messages].sort((a, b) => compareSnowflakes(a.id, b.id));
}

function oldestMessageId(messages) {
  return sortMessagesOldestFirst(messages)[0]?.id ?? null;
}

function compareSnowflakes(left, right) {
  try {
    const a = BigInt(left);
    const b = BigInt(right);
    return a > b ? 1 : a < b ? -1 : 0;
  } catch {
    return String(left).localeCompare(String(right));
  }
}

function isSnowflakeGreater(left, right) {
  return compareSnowflakes(left, right) > 0;
}

function chunks(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  CLEAR_MODAL_INPUT,
  CLEAR_MODAL_ROUTE,
  CLEAR_MODES,
  LIMIT_ROLE_ID,
  applySafetyFilters,
  checkClearRateLimit,
  decodeClearModalPayload,
  encodeClearModalPayload,
  ensureClearBotPermissions,
  ensureClearChannelNotIgnored,
  ensureClearModerator,
  ensureClearTextChannel,
  fetchRecentMessages,
  fetchMessagesForClear,
  generateClearTranscript,
  matchesClearMode,
  parseLocalizedInteger,
  parseMessageIdOrLink,
  parseUserIdOrMention,
  recordClearUsage,
  resolveAfterMessage,
  resolveClearTargetUser,
  runClearMessages,
  validateClearInput,
};
