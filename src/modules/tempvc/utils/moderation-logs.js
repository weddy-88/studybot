const {
  ContainerBuilder,
  FileBuilder,
  MessageFlags,
  SectionBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} = require("discord.js");

const LOG_TIMEOUT_MS = 4_500;
const MAX_FIELD_LENGTH = 900;
const BLOCKED_UNICODE_REACTIONS = new Set(["🖕", "👆", "🥚", "🏳‍🌈", "🏳‍⚧"]);
const REACTION_LOG_COLORS = Object.freeze({
  blocked: 0xed4245,
  normal: 0x9d581a,
});

async function sendSaveUsageLog({ app, channel, guild, requestedCount, result, source, user }) {
  const { saveLogWebhookUrl } = app.config;
  if (!saveLogWebhookUrl) return false;

  const files = result?.transcriptFile ? [result.transcriptFile] : [];

  return sendLogPayload(app, {
    components: saveLogComponents({
      channel,
      files,
      guild,
      mentionUserId: app.config.modLogMentionUserId,
      requestedCount,
      result,
      source,
      user,
    }),
    files,
    flags: MessageFlags.IsComponentsV2,
    requireWebhook: true,
    webhookUrl: saveLogWebhookUrl,
  });
}

async function classifyReactionForLog(reaction) {
  const emoji = reaction?.emoji;
  const message = reaction?.message;
  if (!emoji || !message?.guild) return null;

  if (!emoji.id && isBlockedUnicodeReaction(emoji.name)) {
    return {
      label: "رياكشن ممنوع",
      reason: "blocked_unicode",
      emoji: emoji.name,
    };
  }

  if (!emoji.id) return null;
  const localEmoji =
    message.guild.emojis.cache.get(emoji.id) ??
    (await message.guild.emojis.fetch(emoji.id).catch(() => null));

  return {
    label: localEmoji ? "إيموجي سيرفر" : "إيموجي خارجي",
    reason: localEmoji ? "server_custom" : "external_custom",
    emoji: formatCustomEmoji(emoji),
    emojiImageUrl: customEmojiImageUrl(emoji),
  };
}

async function sendReactionUsageLog({ app, classification, message, reaction, user }) {
  if (!app.config.reactionLogChannelId) return false;

  return sendLogPayload(app, {
    channelId: app.config.reactionLogChannelId,
    components: reactionLogComponents({ classification, message, reaction, user }),
    flags: MessageFlags.IsComponentsV2,
    mentionUser: false,
  });
}

async function sendLogPayload(
  app,
  {
    channelId,
    components = [],
    embeds = [],
    files = [],
    flags,
    mentionUser = true,
    requireWebhook = false,
    webhookUrl,
  },
) {
  const userId = app.config.modLogMentionUserId;
  const body = compactPayload({
    allowed_mentions: allowedMentions(userId, mentionUser),
    components,
    content: mentionUser && userId && !components.length ? `<@${userId}>` : "",
    embeds,
    flags,
  });

  if (webhookUrl) {
    const sent = await sendWebhook(webhookUrl, body, files);
    if (sent) return true;
    app.logger?.warn?.(
      {
        components: Boolean(body.components?.length),
        files: files.length,
        requireWebhook,
      },
      "moderation log webhook send failed",
    );
  }

  if (requireWebhook) return false;
  if (!channelId || !app.client?.isReady?.()) return false;
  const channel =
    app.client.channels.cache.get(channelId) ??
    (await app.client.channels.fetch(channelId).catch(() => null));
  if (!channel?.send) return false;

  await channel.send(
    compactPayload({
      allowedMentions: body.allowed_mentions,
      components: body.components,
      content: body.content,
      embeds: body.embeds,
      flags: body.flags,
    }),
  );
  return true;
}

async function sendWebhook(webhookUrl, body, files = []) {
  if (files.length) {
    return sendWebhookMultipart(webhookUrl, body, files);
  }

  const response = await fetch(webhookExecuteUrl(webhookUrl, body), {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(LOG_TIMEOUT_MS),
    body: JSON.stringify(body),
  }).catch(() => null);
  return Boolean(response?.ok);
}

async function sendWebhookMultipart(webhookUrl, body, files) {
  const form = new FormData();
  form.append("payload_json", JSON.stringify(body));
  files.forEach((file, index) => {
    form.append(
      `files[${index}]`,
      new Blob([bufferFromContent(file.content)], {
        type: file.contentType || "application/octet-stream",
      }),
      file.filename || `attachment-${index + 1}.txt`,
    );
  });

  const response = await fetch(webhookExecuteUrl(webhookUrl, body), {
    method: "POST",
    signal: AbortSignal.timeout(LOG_TIMEOUT_MS),
    body: form,
  }).catch(() => null);
  return Boolean(response?.ok);
}

function bufferFromContent(content) {
  return Buffer.isBuffer(content) ? content : Buffer.from(String(content ?? ""));
}

function webhookExecuteUrl(webhookUrl, body) {
  if (!body.components?.length) return webhookUrl;
  const url = new URL(webhookUrl);
  url.searchParams.set("with_components", "true");
  return url.toString();
}

function saveLogComponents({
  channel,
  files,
  guild,
  mentionUserId,
  requestedCount,
  result,
  source,
  user,
}) {
  const timestamp = Math.floor(Date.now() / 1000);
  const lines = [
    "### 📄 Save Transcript Log",
    mentionUserId ? `> **تنبيه:** <@${mentionUserId}>` : null,
    `> **الشخص:** <@${user.id}> (${escapeField(user.tag || user.username)})`,
    `> **User ID:** ${code(user.id)}`,
    `> **الروم:** ${channel?.guild ? `<#${channel.id}>` : "DM"} (${escapeField(channel?.name || "Private Channel")})`,
    `> **Channel ID:** ${code(channel?.id)}`,
    `> **السيرفر:** ${guild ? `${escapeField(guild.name)} ${code(guild.id)}` : "DM"}`,
    `> **الأمر:** ${code(source)}`,
    `> **العدد المطلوب:** ${code(requestedCount)}`,
    `> **الرسائل المحفوظة:** ${code(result?.savedCount ?? 0)}`,
    `> **الوقت:** <t:${timestamp}:f>`,
  ].filter(Boolean);

  if (result?.needsAppsCapture) {
    lines.push("> **ملاحظة:** المستخدم يحتاج يجمع رسائل الخاص من Apps قبل التصدير.");
  }

  const container = new ContainerBuilder()
    .setAccentColor(0x5865f2)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join("\n")));

  for (const file of files) {
    container.addFileComponents(new FileBuilder().setURL(`attachment://${file.filename}`));
  }

  return [container.toJSON()];
}

function reactionLogComponents({ classification, message, reaction, user }) {
  const timestamp = Math.floor(Date.now() / 1000);
  const emoji = classification.emoji || reaction.emoji.toString();
  const lines = [
    `### ${classification.reason === "blocked_unicode" ? "🚨" : "🟤"} Reaction Log`,
    `> **الشخص:** ${userLabel(user)}`,
    `> **الرياكشن:** ${truncate(emoji, 256)}`,
    `> **النوع:** ${classification.label}`,
    `> **الروم:** ${message.channel?.guild ? `<#${message.channel.id}>` : "DM"}`,
    `> **الرسالة:** [افتح الرسالة](${messageUrl(message)})`,
    `> **الوقت:** <t:${timestamp}:f>`,
  ].filter(Boolean);

  const content = message.content?.trim();
  if (content) {
    lines.push("", "**محتوى الرسالة:**", truncate(content, MAX_FIELD_LENGTH));
  }

  const container = new ContainerBuilder().setAccentColor(reactionLogAccentColor(classification));

  if (classification.emojiImageUrl) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join("\n")))
        .setThumbnailAccessory(
          new ThumbnailBuilder()
            .setURL(classification.emojiImageUrl)
            .setDescription("Reaction emoji"),
        ),
    );
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join("\n")));
  }

  return [container.toJSON()];
}

function reactionLogAccentColor(classification) {
  return classification.reason === "blocked_unicode"
    ? REACTION_LOG_COLORS.blocked
    : REACTION_LOG_COLORS.normal;
}

function isBlockedUnicodeReaction(value) {
  return BLOCKED_UNICODE_REACTIONS.has(normalizeUnicodeReaction(value));
}

function normalizeUnicodeReaction(value) {
  return [...String(value ?? "").normalize("NFKC")]
    .filter((character) => {
      const codePoint = character.codePointAt(0);
      return (
        codePoint !== 0xfe0e && codePoint !== 0xfe0f && (codePoint < 0x1f3fb || codePoint > 0x1f3ff)
      );
    })
    .join("");
}

function formatCustomEmoji(emoji) {
  if (!emoji?.id) return String(emoji?.name ?? "");
  const animated = emoji.animated ? "a" : "";
  return `<${animated}:${emoji.name || "emoji"}:${emoji.id}>`;
}

function customEmojiImageUrl(emoji) {
  if (!emoji?.id) return null;
  const extension = emoji.animated ? "gif" : "png";
  return `https://cdn.discordapp.com/emojis/${emoji.id}.${extension}?size=96&quality=lossless`;
}

function allowedMentions(userId, enabled = true) {
  return enabled && userId ? { users: [userId] } : { parse: [] };
}

function compactPayload(payload) {
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => {
      if (value === undefined || value === null || value === "") return false;
      if (Array.isArray(value) && !value.length) return false;
      return true;
    }),
  );
}

function messageUrl(message) {
  return `https://discord.com/channels/${message.guildId}/${message.channelId}/${message.id}`;
}

function code(value) {
  return `\`${String(value ?? "غير معروف").replaceAll("`", "'")}\``;
}

function escapeField(value) {
  return String(value ?? "غير معروف").replaceAll("`", "'");
}

function userLabel(user) {
  const name = user?.tag || user?.username || user?.displayName || "Unknown";
  return `${escapeField(name)} ${code(user?.id)}`;
}

function truncate(value, length) {
  const text = String(value ?? "");
  return text.length > length ? `${text.slice(0, length - 3)}...` : text;
}

module.exports = {
  classifyReactionForLog,
  customEmojiImageUrl,
  formatCustomEmoji,
  isBlockedUnicodeReaction,
  normalizeUnicodeReaction,
  reactionLogAccentColor,
  reactionLogComponents,
  saveLogComponents,
  sendReactionUsageLog,
  sendSaveUsageLog,
  webhookExecuteUrl,
};
