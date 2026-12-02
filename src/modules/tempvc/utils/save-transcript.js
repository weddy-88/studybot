const {
  AttachmentBuilder,
  ContainerBuilder,
  EmbedBuilder,
  FileBuilder,
  MessageFlags,
  TextDisplayBuilder,
} = require("discord.js");
const { DomainRuleError, PermissionError } = require("../../../app/errors/errors");
const { fetchRecentMessages, generateClearTranscript } = require("./clear-messages");

const SAVE_MESSAGE_LIMIT = 5000;
const SAVE_MODAL_INPUT = "txt_save_count";
const SAVE_MODAL_ROUTE = Object.freeze({ module: "tempvc", feature: "saveapp", action: "modal" });
const SAVE_CONTEXT_CACHE_TTL_MS = 5 * 60 * 1000;
const SAVE_CAPTURE_TTL_MS = 24 * 60 * 60 * 1000;
const saveContextCache = new Map();
const saveCaptureSessions = new Map();

function generateTextTranscript(messages) {
  const ordered = [...messages].sort((a, b) => compareSnowflakes(a.id, b.id));
  const lines = ordered.map((m) => {
    let timestamp = "Unknown Time";
    if (m.createdAt) {
      timestamp =
        m.createdAt instanceof Date
          ? m.createdAt.toISOString()
          : new Date(m.createdAt).toISOString();
    } else if (m.createdTimestamp) {
      timestamp = new Date(m.createdTimestamp).toISOString();
    }
    const authorTag = m.author?.tag || m.author?.username || "Unknown User";
    const authorId = m.author?.id || "unknown";
    const author = `${authorTag} (${authorId})`;
    const content = m.content || "";

    let attachmentsStr = "";
    if (m.attachments && typeof m.attachments.values === "function") {
      const urls = [...m.attachments.values()].map((a) => a.url).filter(Boolean);
      if (urls.length) {
        attachmentsStr = ` [Attachments: ${urls.join(", ")}]`;
      }
    }

    let embedsStr = "";
    if (Array.isArray(m.embeds) && m.embeds.length) {
      const parts = m.embeds
        .map((e) => {
          const p = [];
          if (e.title) p.push(`Title: ${e.title}`);
          if (e.description) p.push(`Desc: ${e.description}`);
          if (e.url) p.push(`URL: ${e.url}`);
          return p.join(", ");
        })
        .filter(Boolean);
      if (parts.length) {
        embedsStr = ` [Embeds: ${parts.join(" | ")}]`;
      }
    }

    return `[${timestamp}] ${author}: ${content}${attachmentsStr}${embedsStr}`;
  });
  return lines.join("\n");
}

async function sendSaveTranscriptChannel(data) {
  const { app, channel, filename, transcriptHtml, user } = data;
  const text = `⚠️ تعذر إرسال الملف في الخاص (DM مغلق)، تم إرساله هنا:\n\n${saveTranscriptText(data)}`;
  const container = new ContainerBuilder()
    .setAccentColor(0x5865f2)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addFileComponents(new FileBuilder().setURL(`attachment://${filename}`));

  try {
    await channel.send({
      flags: MessageFlags.IsComponentsV2,
      components: [container],
      files: [transcriptAttachment(transcriptHtml, filename)],
    });
  } catch (error) {
    app.logger.warn(
      { error, channelId: channel.id },
      "[SaveCommand:ChannelFallback] Components V2 failed",
    );
    await channel.send({
      content: `<@${user.id}>\n${text}`,
      embeds: [fallbackSaveEmbed(data)],
      files: [transcriptAttachment(transcriptHtml, filename)],
    });
  }
}

async function saveChannelTranscript({
  app,
  channel,
  count = SAVE_MESSAGE_LIMIT,
  guild,
  targetMessage = null,
  targetMessageId = null,
  user,
}) {
  const requestedCount = normalizeSaveCount(count);
  ensureSaveChannel(channel);
  ensureSaveBotPermissions(guild, channel);

  const fetchResult = targetMessageId
    ? await fetchMessagesEndingAt(channel, requestedCount, targetMessageId, targetMessage)
    : await fetchRecentMessagesResult(channel, requestedCount);
  if (targetMessage) addCapturedMessage(user.id, channel.id, targetMessage);
  const capturedMessages = fetchResult.limitedByAccess
    ? capturedSessionMessages(user.id, channel.id, requestedCount)
    : [];
  const messages = capturedMessages.length ? capturedMessages : fetchResult.messages;
  if (!messages.length && fetchResult.limitedByAccess) {
    return {
      limitedByAccess: true,
      needsAppsCapture: true,
      requestedCount,
      savedCount: 0,
    };
  }
  if (!messages.length) throw new DomainRuleError("لا توجد رسائل لحفظها في هذه القناة.");

  let transcriptHtml;
  let isHtml = true;
  try {
    transcriptHtml = await generateClearTranscript(messages, channel);
  } catch (error) {
    app.logger.error(
      { error, channelId: channel.id },
      "[SaveCommand:Transcript] HTML generation failed, falling back to plain text",
    );
    try {
      transcriptHtml = generateTextTranscript(messages);
      isHtml = false;
    } catch (textError) {
      app.logger.error(
        { error: textError, channelId: channel.id },
        "[SaveCommand:Transcript] text fallback failed",
      );
      throw new DomainRuleError("تعذر إنشاء ملف الترانسكريبت.");
    }
  }

  const filename = saveTranscriptFilename(channel, isHtml);
  const timestamp = Math.floor(Date.now() / 1000);
  const participants = summarizeParticipants(messages);
  const selectedMessage = targetMessage ?? (targetMessageId ? messages[0] : null);

  try {
    await sendSaveTranscriptDm({
      app,
      channel,
      capturedCount: capturedMessages.length,
      filename,
      limitedByAccess: fetchResult.limitedByAccess,
      messageCount: messages.length,
      participants,
      requestedCount,
      selectedMessage,
      timestamp,
      transcriptHtml,
      user,
    });
  } catch (error) {
    app.logger.warn({ error, userId: user.id }, "[SaveCommand:DM] failed, trying channel fallback");
    if (channel && typeof channel.send === "function" && channel.guild) {
      try {
        await sendSaveTranscriptChannel({
          app,
          channel,
          capturedCount: capturedMessages.length,
          filename,
          limitedByAccess: fetchResult.limitedByAccess,
          messageCount: messages.length,
          participants,
          requestedCount,
          selectedMessage,
          timestamp,
          transcriptHtml,
          user,
        });
      } catch (chanError) {
        app.logger.error(
          { error: chanError, channelId: channel.id },
          "[SaveCommand:ChannelFallback] failed",
        );
        throw new DomainRuleError(
          "لم أستطع إرسال الترانسكريبت في الخاص أو في القناة. يرجى فتح الـ DM أو التحقق من صلاحيات البوت.",
        );
      }
    } else {
      throw new DomainRuleError(
        "لم أستطع إرسال الترانسكريبت في الخاص. يرجى فتح رسائل الـ DM وجرب مرة أخرى.",
      );
    }
  }

  return {
    limitedByAccess: fetchResult.limitedByAccess,
    requestedCount,
    savedCount: messages.length,
    transcriptFile: {
      content: transcriptHtml,
      contentType: isHtml ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
      filename,
    },
  };
}

async function fetchRecentMessagesResult(channel, count) {
  try {
    return { limitedByAccess: false, messages: await fetchRecentMessages(channel, count) };
  } catch (error) {
    if (isMissingAccessError(error)) return { limitedByAccess: true, messages: [] };
    throw error;
  }
}

async function fetchMessagesEndingAt(channel, count, targetMessageId, cachedTargetMessage = null) {
  const targetMessage =
    cachedTargetMessage ?? (await channel.messages.fetch(targetMessageId).catch(() => null));
  if (!targetMessage) throw new DomainRuleError("لم أستطع الوصول للرسالة المحددة.");
  const previous =
    count > 1
      ? await fetchMessagesBefore(channel, count - 1, targetMessage.id)
      : { limitedByAccess: false, messages: [] };
  return {
    limitedByAccess: previous.limitedByAccess,
    messages: [targetMessage, ...previous.messages],
  };
}

async function fetchMessagesBefore(channel, count, before) {
  const messages = [];
  let cursor = before;
  try {
    while (messages.length < count) {
      const limit = Math.min(100, count - messages.length);
      const batch = await channel.messages.fetch({ limit, before: cursor });
      if (!batch.size) break;
      const ordered = [...batch.values()].sort((a, b) => compareSnowflakes(b.id, a.id));
      messages.push(...ordered);
      cursor = ordered[ordered.length - 1]?.id;
      if (!cursor || batch.size < limit) break;
    }
    return { limitedByAccess: false, messages };
  } catch (error) {
    if (isMissingAccessError(error)) return { limitedByAccess: true, messages };
    throw error;
  }
}

async function sendSaveTranscriptDm(data) {
  const { app, filename, transcriptHtml, user } = data;
  const text = saveTranscriptText(data);
  const container = new ContainerBuilder()
    .setAccentColor(0x5865f2)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addFileComponents(new FileBuilder().setURL(`attachment://${filename}`));

  try {
    await user.send({
      flags: MessageFlags.IsComponentsV2,
      components: [container],
      files: [transcriptAttachment(transcriptHtml, filename)],
    });
  } catch (error) {
    app.logger.warn({ error, userId: user.id }, "[SaveCommand:DM] Components V2 failed");
    await user.send({
      embeds: [fallbackSaveEmbed(data)],
      files: [transcriptAttachment(transcriptHtml, filename)],
    });
  }
}

function saveTranscriptText(data) {
  const {
    app,
    capturedCount,
    channel,
    limitedByAccess,
    messageCount,
    participants,
    requestedCount,
    selectedMessage,
    timestamp,
    user,
  } = data;
  const lines = [
    "### 📄 Saved Transcript",
    `> **Channel:** ${channel.toString()}`,
    `> **Channel ID:** \`${channel.id}\``,
    `> **Generated By:** <@${user.id}>`,
    `> **Requested:** \`${requestedCount}\``,
    `> **Messages:** \`${messageCount}\``,
    `> **Time:** <t:${timestamp}:f>`,
  ];
  if (limitedByAccess) {
    lines.push(
      `> **DM Capture:** تم تجميع \`${capturedCount || messageCount}\` رسالة مختارة من هذا الشات.`,
    );
    if (channel.guild) {
      const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${app.client.user.id}&permissions=66560&integration_type=0&scope=bot`;
      lines.push(
        `> 💡 **تنبيه:** البوت ليس لديه صلاحية قراءة الرسائل في هذه القناة. إذا كنت صاحب السيرفر، يمكنك إضافة البوت للسيرفر بشكل كامل وتفعيل صلاحيات قراءة الرسائل عبر هذا الرابط: [إضافة البوت للسيرفر](${inviteUrl})`,
      );
    } else {
      lines.push(
        `> 💡 **تنبيه (في الـ DMs):** ديسكورد يمنع البوتات من قراءة الرسائل السابقة في الخاص مباشرة. الطريقة الوحيدة لحفظ محادثات الخاص هي استخدام **Right Click > Apps > Save Transcript** على كل رسالة تريد حفظها واحدة تلو الأخرى لتجميعها، ثم استخدام أمر \`/save\` لتصديرها.`,
      );
    }
  }
  if (selectedMessage) {
    lines.push("", ...selectedMessageLines(selectedMessage));
  }
  lines.push("", "👥 **المشاركون في الترانسكريبت:**");

  if (participants.length) {
    for (const participant of participants.slice(0, 15)) {
      lines.push(`> <@${participant.userId}> — **${participant.count}** رسالة`);
    }
    if (participants.length > 15) {
      lines.push(`> و ${participants.length - 15} مشاركين آخرين...`);
    }
  } else {
    lines.push("> لا يوجد");
  }

  return lines.join("\n");
}

function fallbackSaveEmbed(data) {
  const {
    app,
    capturedCount,
    channel,
    limitedByAccess,
    messageCount,
    participants,
    requestedCount,
    selectedMessage,
    timestamp,
    user,
  } = data;
  const participantLines = participants.length
    ? participants
        .slice(0, 15)
        .map((participant) => `<@${participant.userId}> — **${participant.count}** رسالة`)
        .join("\n")
    : "لا يوجد";

  const lines = [
    `> **Channel:** ${channel.toString()}`,
    `> **Channel ID:** \`${channel.id}\``,
    `> **Generated By:** <@${user.id}>`,
    `> **Requested:** \`${requestedCount}\``,
    `> **Messages:** \`${messageCount}\``,
    `> **Time:** <t:${timestamp}:f>`,
  ];

  if (limitedByAccess) {
    lines.push(
      `> **DM Capture:** تم تجميع \`${capturedCount || messageCount}\` رسالة مختارة من هذا الشات.`,
    );
    if (channel.guild) {
      const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${app.client.user.id}&permissions=66560&integration_type=0&scope=bot`;
      lines.push(
        `> 💡 **تنبيه:** البوت ليس لديه صلاحية قراءة الرسائل في هذه القناة. إذا كنت صاحب السيرفر، يمكنك إضافة البوت للسيرفر بشكل كامل وتفعيل صلاحيات قراءة الرسائل عبر هذا الرابط: [إضافة البوت للسيرفر](${inviteUrl})`,
      );
    } else {
      lines.push(
        `> 💡 **تنبيه (في الـ DMs):** ديسكورد يمنع البوتات من قراءة الرسائل السابقة في الخاص مباشرة. الطريقة الوحيدة لحفظ محادثات الخاص هي استخدام **Right Click > Apps > Save Transcript** على كل رسالة تريد حفظها واحدة تلو الأخرى لتجميعها، ثم استخدام أمر \`/save\` لتصديرها.`,
      );
    }
  }

  if (selectedMessage) {
    lines.push(selectedMessageLines(selectedMessage).join("\n"));
  }

  lines.push("", "👥 **المشاركون في الترانسكريبت:**", participantLines);

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle("📄 Saved Transcript")
    .setDescription(lines.filter(Boolean).join("\n"))
    .setTimestamp();
}

function transcriptAttachment(transcriptHtml, filename) {
  return new AttachmentBuilder(Buffer.from(transcriptHtml), { name: filename });
}

function addCapturedMessage(userId, channelId, message) {
  cleanupCaptureSessions();
  const key = captureSessionKey(userId, channelId);
  const current = saveCaptureSessions.get(key) ?? { updatedAt: Date.now(), messages: new Map() };
  current.updatedAt = Date.now();
  current.messages.set(message.id, message);

  const ordered = [...current.messages.values()].sort((a, b) => compareSnowflakes(a.id, b.id));
  if (ordered.length > SAVE_MESSAGE_LIMIT) {
    current.messages = new Map(ordered.slice(-SAVE_MESSAGE_LIMIT).map((item) => [item.id, item]));
  }
  saveCaptureSessions.set(key, current);
}

function capturedSessionMessages(userId, channelId, count) {
  cleanupCaptureSessions();
  const session = saveCaptureSessions.get(captureSessionKey(userId, channelId));
  if (!session) return [];
  session.updatedAt = Date.now();
  return [...session.messages.values()].sort((a, b) => compareSnowflakes(a.id, b.id)).slice(-count);
}

function cleanupCaptureSessions() {
  const now = Date.now();
  for (const [key, value] of saveCaptureSessions.entries()) {
    if (now - value.updatedAt > SAVE_CAPTURE_TTL_MS) saveCaptureSessions.delete(key);
  }
}

function captureSessionKey(userId, channelId) {
  return `${userId}:${channelId}`;
}

function selectedMessageLines(message) {
  const lines = [
    "💬 **الرسالة المحددة:**",
    `> **Author:** <@${message.author?.id ?? "unknown"}>`,
    `> **Message ID:** \`${message.id}\``,
  ];
  if (message.createdTimestamp) {
    lines.push(`> **Sent:** <t:${Math.floor(message.createdTimestamp / 1000)}:f>`);
  }

  const content = String(message.content ?? "").trim();
  if (content) {
    lines.push("```", truncateForCodeBlock(content, 1400), "```");
  } else {
    lines.push("> لا يوجد نص مباشر في الرسالة.");
  }

  const attachmentLines = [...(message.attachments?.values?.() ?? [])]
    .slice(0, 5)
    .map((attachment, index) => `> **Attachment ${index + 1}:** ${attachment.url}`);
  if (attachmentLines.length) lines.push(...attachmentLines);

  const embedLines = (message.embeds ?? [])
    .slice(0, 3)
    .map((embed, index) => summarizeEmbed(embed, index + 1))
    .filter(Boolean);
  if (embedLines.length) lines.push(...embedLines);

  return lines;
}

function summarizeEmbed(embed, index) {
  const parts = [];
  if (embed.title) parts.push(`title: ${embed.title}`);
  if (embed.description) parts.push(`description: ${truncateInline(embed.description, 500)}`);
  if (embed.url) parts.push(`url: ${embed.url}`);
  if (embed.image?.url) parts.push(`image: ${embed.image.url}`);
  if (embed.thumbnail?.url) parts.push(`thumbnail: ${embed.thumbnail.url}`);
  return parts.length ? `> **Embed ${index}:** ${parts.join(" | ")}` : null;
}

function truncateForCodeBlock(value, maxLength) {
  return truncateInline(value.replaceAll("```", "'''"), maxLength);
}

function truncateInline(value, maxLength) {
  return value.length > maxLength ? `${value.slice(0, maxLength - 3)}...` : value;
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

function ensureSaveChannel(channel) {
  if (!channel?.isTextBased?.() || !channel.messages?.fetch) {
    throw new DomainRuleError("استخدم هذا الأمر داخل قناة نصية.");
  }
}

function ensureSaveBotPermissions(guild, channel) {
  if (!guild) return;
  const permissions = guild?.members?.me ? channel.permissionsFor(guild.members.me) : null;
  const missing = [
    ["ViewChannel", 1024n],
    ["ReadMessageHistory", 65536n],
  ]
    .filter(([, bit]) => !permissions?.has(bit))
    .map(([name]) => name);

  if (missing.length) {
    throw new PermissionError(`تنقصني صلاحيات في هذه القناة: ${missing.join(", ")}.`);
  }
}

function normalizeSaveCount(count) {
  const parsed = Number.parseInt(String(count ?? SAVE_MESSAGE_LIMIT), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > SAVE_MESSAGE_LIMIT) {
    throw new DomainRuleError(`اكتب عدد من 1 إلى ${SAVE_MESSAGE_LIMIT}.`);
  }
  return parsed;
}

function createSaveModalPayload(targetMessage, userId) {
  if (!targetMessage?.id || !/^\d{17,20}$/.test(String(userId))) {
    throw new PermissionError("هذا الاختيار غير صالح.");
  }
  cleanupSaveContextCache();
  const key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  saveContextCache.set(key, {
    createdAt: Date.now(),
    targetMessage,
    targetMessageId: targetMessage.id,
    userId,
  });
  return `${key}.${userId}`;
}

function decodeSaveModalPayload(payload) {
  const [key, userId] = String(payload ?? "").split(".");
  if (!key || !/^\d{17,20}$/.test(userId ?? "")) {
    throw new PermissionError("هذا المودال غير صالح أو انتهت صلاحيته.");
  }
  const cached = saveContextCache.get(key);
  if (cached && Date.now() - cached.createdAt <= SAVE_CONTEXT_CACHE_TTL_MS) {
    saveContextCache.delete(key);
    return {
      targetMessage: cached.targetMessage,
      targetMessageId: cached.targetMessageId,
      userId: cached.userId,
    };
  }
  if (/^\d{17,20}$/.test(key)) return { targetMessage: null, targetMessageId: key, userId };
  throw new PermissionError("هذا المودال انتهت صلاحيته. افتح الأمر من Apps مرة أخرى.");
}

function cleanupSaveContextCache() {
  const now = Date.now();
  for (const [key, value] of saveContextCache.entries()) {
    if (now - value.createdAt > SAVE_CONTEXT_CACHE_TTL_MS) saveContextCache.delete(key);
  }
}

function isMissingAccessError(error) {
  return error?.code === 50001 || error?.status === 403;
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

function saveTranscriptFilename(channel, isHtml = true) {
  const safeName = String(channel.name ?? channel.id)
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  const ext = isHtml ? "html" : "txt";
  return `save-transcript-${safeName || channel.id}-${Date.now()}.${ext}`;
}

module.exports = {
  SAVE_MESSAGE_LIMIT,
  SAVE_MODAL_INPUT,
  SAVE_MODAL_ROUTE,
  createSaveModalPayload,
  decodeSaveModalPayload,
  normalizeSaveCount,
  saveChannelTranscript,
};
