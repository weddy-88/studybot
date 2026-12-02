"use strict";

const { AttachmentBuilder, AuditLogEvent, Events, WebhookClient } = require("discord.js");
const { generateFromMessages, ExportReturnType } = require("discord-html-transcripts");

const WEBHOOK_URL =
  "https://discord.com/api/webhooks/1523431862201225216/Q7EUlBduiZMu-jySg6fWK7T0jxdv36lQAX1DFKxbrrRxbXBAsdDsV4gngn_MBMh_Mnfq";
const targetCategoryIdOrChannelId = "1382776647484182708";

module.exports = {
  kind: "event",
  event: Events.MessageBulkDelete,
  async execute(app, messages) {
    const firstMessage = messages.first();
    if (!firstMessage || !firstMessage.guild) return;
    if (firstMessage.channelId === "1432792589953794148") return; // Ignore private-history deletions
    if (app.ignoredBulkDeletes && app.ignoredBulkDeletes.has(firstMessage.channelId)) {
      return;
    }

    const isSpecialChannel =
      firstMessage.channelId === targetCategoryIdOrChannelId ||
      firstMessage.channelId.startsWith(targetCategoryIdOrChannelId) ||
      firstMessage.channel.parentId === targetCategoryIdOrChannelId ||
      firstMessage.channel.parentId?.startsWith(targetCategoryIdOrChannelId);

    const logChannelId = isSpecialChannel ? null : app.config.clearLogChannelId;

    if (!isSpecialChannel && !logChannelId) return;

    const logChannel = logChannelId
      ? firstMessage.guild.channels.cache.get(logChannelId) ||
        (await firstMessage.guild.channels.fetch(logChannelId).catch(() => null))
      : null;

    if (!isSpecialChannel && !logChannel) return;

    // Wait a brief moment to allow audit logs to populate
    await new Promise((resolve) => setTimeout(resolve, 800));

    // Fetch the audit log to determine who deleted the messages
    const auditLogs = await firstMessage.guild
      .fetchAuditLogs({
        limit: 1,
        type: AuditLogEvent.MessageBulkDelete,
      })
      .catch(() => null);

    const entry = auditLogs?.entries?.first();
    let executor = null;
    if (entry) {
      const { target, executor: entryExecutor, createdAt } = entry;
      const timeDiff = Date.now() - createdAt.getTime();
      if (target?.id === firstMessage.channelId && timeDiff < 8000) {
        executor = entryExecutor;
      }
    }

    if (executor?.id === firstMessage.client.user.id) {
      return;
    }

    // Sort messages chronologically (oldest first) and filter out bot messages if not in special channel
    const sortedMessages = [...messages.values()]
      .filter((msg) => (isSpecialChannel ? true : !msg.author?.bot))
      .sort((a, b) => a.createdTimestamp - b.createdTimestamp);

    if (sortedMessages.length === 0) return;

    // Collect attachments from all deleted messages (up to 10)
    const files = [];
    let imageCount = 0;
    const skippedAttachments = [];

    for (const msg of sortedMessages) {
      if (files.length >= 10) break;
      for (const attachment of msg.attachments.values()) {
        if (files.length >= 10) break;
        if (attachment.size > 25 * 1024 * 1024) {
          skippedAttachments.push(
            `> ⚠️ **مرفق كبير جداً (تم تخطيه):** [${attachment.name || "ملف"}](${attachment.url}) (${(attachment.size / 1024 / 1024).toFixed(1)} MB)`,
          );
          continue;
        }
        try {
          const response = await fetch(attachment.url);
          if (response.ok) {
            const buffer = Buffer.from(await response.arrayBuffer());
            const filename =
              attachment.name || `deleted_bulk_file_${files.length}_${Date.now()}.png`;
            const file = new AttachmentBuilder(buffer, { name: filename });
            files.push(file);
            imageCount++;
          }
        } catch (error) {
          app.logger.error(
            { error, url: attachment.url },
            `Failed to download deleted message attachment: ${attachment.name}`,
          );
        }
      }
    }

    // Sanitize messages to make sure msg.author is never null for discord-html-transcripts
    const {
      sanitizeMessagesForTranscript,
      injectDecorationsAndOwner,
    } = require("../utils/transcript-enhancer");
    const sanitizedMessages = sanitizeMessagesForTranscript(sortedMessages);

    const polyfilled = polyfillComponentsV2ForTranscript(sanitizedMessages);

    let transcriptHtml;
    try {
      // Generate the beautiful, standard Discord-themed HTML transcript
      const rawHtml = await generateFromMessages(polyfilled, firstMessage.channel, {
        returnType: ExportReturnType.String,
        poweredBy: false,
        saveImages: false,
        hydrate: true,
        footerText: "Exported {number} cleared message{s}.",
      });
      transcriptHtml = await injectDecorationsAndOwner(
        app,
        firstMessage.guild,
        polyfilled,
        rawHtml,
      );
    } catch (error) {
      app.logger.error(
        { error, channelId: firstMessage.channelId },
        "[MessageDeleteBulk:Transcript] failed",
      );
      return;
    }

    const transcriptBuffer = Buffer.from(transcriptHtml, "utf-8");
    const safeChannelName = String(firstMessage.channel.name || firstMessage.channelId)
      .replace(/[^a-z0-9_-]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50);
    const attachmentName = `clear-log-${safeChannelName || firstMessage.channelId}-${Date.now()}.html`;

    const transcriptAttachment = new AttachmentBuilder(transcriptBuffer, {
      name: attachmentName,
    });
    files.push(transcriptAttachment);

    // Summarize participants
    const counts = new Map();
    for (const message of sortedMessages) {
      const authorId = message.author?.id;
      if (authorId) {
        const current = counts.get(authorId) ?? 0;
        counts.set(authorId, current + 1);
      }
    }
    const participants = Array.from(counts.entries())
      .map(([userId, count]) => ({ userId, count }))
      .sort((a, b) => b.count - a.count);

    const pLines = [];
    if (participants.length) {
      for (const p of participants.slice(0, 15)) {
        pLines.push(`> <@${p.userId}> — **${p.count}** رسالة`);
      }
      if (participants.length > 15) {
        pLines.push(`> و ${participants.length - 15} مشاركين آخرين...`);
      }
    } else {
      pLines.push("> لا يوجد");
    }

    const executorId = executor ? executor.id : "غير معروف";

    const textLines = [
      "### 📄 Clear Transcript",
      `> **Channel:** <#${firstMessage.channelId}>`,
      `> **Channel ID:** \`${firstMessage.channelId}\``,
      `> **Moderator:** ${executor ? `<@${executor.id}>` : "`غير معروف`"}`,
      `> **Moderator ID:** \`${executorId}\``,
      `> **Mode:** \`bulk delete\``,
      `> **Matched:** \`${sortedMessages.length}\``,
      `> **Deleted:** \`${sortedMessages.length}\``,
    ];

    if (imageCount > 0) {
      textLines.push(`> **Images/Files:** \`${imageCount}\``);
    }
    textLines.push(`> **Time:** <t:${Math.floor(Date.now() / 1000)}:f>`, "");
    if (skippedAttachments.length > 0) {
      textLines.push(...skippedAttachments, "");
    }
    textLines.push("👥 **المشاركون في الترانسكريبت:**", ...pLines);

    const text = textLines.join("\n");

    const {
      ContainerBuilder,
      TextDisplayBuilder,
      FileBuilder,
      MessageFlags,
    } = require("discord.js");
    const container = new ContainerBuilder()
      .setAccentColor(0x5865f2)
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
      .addFileComponents(new FileBuilder().setURL(`attachment://${transcriptAttachment.name}`));

    // Send the log card using Components V2
    if (isSpecialChannel) {
      const webhookClient = new WebhookClient({ url: WEBHOOK_URL });
      await webhookClient
        .send({
          flags: MessageFlags.IsComponentsV2,
          components: [container],
          files,
        })
        .catch(async (error) => {
          app.logger.warn({ error }, "Failed to send webhook using Components V2, falling back");
          await webhookClient.send({ content: text, files }).catch((err) => {
            app.logger.error({ err }, "Webhook fallback also failed");
          });
        });
    } else if (logChannel) {
      await logChannel
        .send({
          flags: MessageFlags.IsComponentsV2,
          components: [container],
          files,
        })
        .catch(async (error) => {
          app.logger.warn(
            { error },
            "Failed to send channel log using Components V2, falling back",
          );
          await logChannel.send({ content: text, files }).catch((err) => {
            app.logger.error({ err }, "Channel log fallback also failed");
          });
        });
    }
  },
};

const { MessageFlags: DiscordMessageFlags } = require("discord.js");

function hasComponentsV2Flag(message) {
  try {
    const isV2 = DiscordMessageFlags.IsComponentsV2 || 131072;
    if (typeof message.flags?.has === "function") return message.flags.has(isV2);
    return Boolean(Number(message.flags?.bitfield ?? message.flags ?? 0) & isV2);
  } catch {
    return false;
  }
}

function extractComponentsV2Text(message) {
  if (!hasComponentsV2Flag(message)) return "";
  const lines = [];
  const visit = (component) => {
    if (!component || typeof component !== "object") return;
    if (component.type === 21 && typeof component.content === "string") {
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

function polyfillComponentsV2ForTranscript(messages) {
  return messages.map((message) => {
    try {
      const text = extractComponentsV2Text(message);
      if (!text) return message;

      let imageUrl = null;
      const findImage = (component) => {
        if (!component || typeof component !== "object") return;
        if (component.type === 22 && Array.isArray(component.items)) {
          for (const item of component.items) {
            if (item.url) {
              imageUrl = item.url;
              break;
            }
          }
        }
        if (Array.isArray(component.components)) {
          for (const child of component.components) findImage(child);
        }
        if (component.accessory) findImage(component.accessory);
      };
      for (const component of message.components ?? []) findImage(component);

      const fakeEmbed = {
        title: "Components V2 Text",
        description: text.slice(0, 4096),
        fields: [],
        hexColor: "#5865F2",
        author: null,
        footer: null,
        image: imageUrl ? { url: imageUrl } : null,
        thumbnail: null,
        timestamp: null,
        url: null,
      };

      return new Proxy(message, {
        get(target, property, receiver) {
          if (property === "embeds") return [...(target.embeds ?? []), fakeEmbed];
          return Reflect.get(target, property, receiver);
        },
      });
    } catch {
      return message;
    }
  });
}
