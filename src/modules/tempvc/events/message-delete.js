"use strict";
const {
  AttachmentBuilder,
  AuditLogEvent,
  EmbedBuilder,
  Events,
  WebhookClient,
} = require("discord.js");

module.exports = {
  kind: "event",
  event: Events.MessageDelete,
  async execute(app, message) {
    if (!message.guild) return; // Guild only
    if (message.channelId === "1432792589953794148") return; // Ignore private-history deletions

    const cached = app.messageCache?.get(message.id);
    const content = message.content || cached?.content;
    const embeds =
      message.embeds && message.embeds.length > 0 ? message.embeds : cached?.embeds || [];
    const attachments =
      message.attachments && message.attachments.size > 0
        ? [...message.attachments.values()]
        : cached?.attachments || [];

    let authorId = message.author?.id || cached?.author?.id;
    let isBot = message.author?.bot ?? cached?.author?.bot;

    // Clean up the cache entry
    if (app.messageCache) {
      app.messageCache.delete(message.id);
    }

    // Wait a brief moment to allow audit logs to populate
    await new Promise((resolve) => setTimeout(resolve, 800));

    // Fetch the audit log to determine who deleted the message
    const auditLogs = await message.guild
      .fetchAuditLogs({
        limit: 1,
        type: AuditLogEvent.MessageDelete,
      })
      .catch(() => null);

    const entry = auditLogs?.entries?.first();
    let executor = message.author || cached?.author; // Default
    let resolvedAuthor = message.author || cached?.author;

    if (entry) {
      const { target, executor: entryExecutor, createdAt, extra } = entry;
      const timeDiff = Date.now() - createdAt.getTime();

      const channelIdFromExtra = extra?.channel?.id || extra?.channel;
      const channelMatches = !channelIdFromExtra || channelIdFromExtra === message.channelId;

      // Ensure the deletion happened recently (within 10 seconds)
      if (timeDiff < 10000 && channelMatches) {
        executor = entryExecutor;
        if (target) {
          resolvedAuthor = target;
          authorId = target.id;
          isBot = target.bot;
        }
      }
    }

    const targetCategoryIdOrChannelId = "1382776647484182708";
    const isSpecialChannel =
      message.channelId === targetCategoryIdOrChannelId ||
      message.channelId.startsWith(targetCategoryIdOrChannelId) ||
      message.channel.parentId === targetCategoryIdOrChannelId ||
      message.channel.parentId?.startsWith(targetCategoryIdOrChannelId);

    // Ignore bot messages unless deleted inside the special log channel
    if (isBot && !isSpecialChannel) return;

    // Reconstruct information if the deleted message belongs to this bot (log cards, unbans, etc.)
    let extraDescription = "";
    if (authorId === message.client.user.id) {
      try {
        // 1. Blacklists
        const blacklistCol = await app.mongo.collection("blacklists");
        const blacklistRecord = await blacklistCol.findOne({ notification_message_id: message.id });
        if (blacklistRecord) {
          extraDescription = `\n**نوع اللوج:** \`بطاقة بلاك ليست\`\n**العضو المعني:** <@${blacklistRecord.user_id}> (\`${blacklistRecord.user_id}\`)\n**المدة:** \`${blacklistRecord.duration_text}\`\n**الحالة:** \`${blacklistRecord.status}\``;
        } else {
          // 2. Unbans
          const unbanCol = await app.mongo.collection("scheduled_unbans");
          const unbanRecord = await unbanCol.findOne({ notification_message_id: message.id });
          if (unbanRecord) {
            extraDescription = `\n**نوع اللوج:** \`بطاقة إلغاء بان (Unban Card)\`\n**العضو المعني:** <@${unbanRecord.user_id}> (\`${unbanRecord.user_id}\`)`;
          } else {
            // 3. Role ownerships
            const ownershipCol = await app.mongo.collection("role_ownerships");
            const ownershipRecord = await ownershipCol.findOne({
              notification_message_id: message.id,
            });
            if (ownershipRecord) {
              extraDescription = `\n**نوع اللوج:** \`سحب رول بوستر\`\n**العضو المعني:** <@${ownershipRecord.user_id}> (\`${ownershipRecord.user_id}\`)`;
            }
          }
        }
      } catch (err) {
        app.logger.warn(
          { err, messageId: message.id },
          "Failed to fetch matching record for deleted bot message",
        );
      }
    }

    const embed = new EmbedBuilder()
      .setTitle("🗑️ حذف الرسالة")
      .setColor("#7c4dff")
      .addFields(
        {
          name: "الروم المرسل فيه",
          value: `<#${message.channelId}> ( #${message.channel.name || message.channelId} )`,
          inline: false,
        },
        {
          name: "المؤلف",
          value: resolvedAuthor
            ? `<@${resolvedAuthor.id}> (${resolvedAuthor.username}) (${resolvedAuthor.id})`
            : authorId
              ? `<@${authorId}> (\`${authorId}\`)`
              : "غير معروف (مسح يدوي)",
          inline: false,
        },
      )
      .setThumbnail(message.client.user.displayAvatarURL({ dynamic: true }))
      .setFooter({
        text: "Study and Chill",
        iconURL: message.client.user.displayAvatarURL({ dynamic: true }),
      })
      .setTimestamp();

    if (executor) {
      embed.addFields({
        name: "المنفذ",
        value: `<@${executor.id}> (${executor.username}) (${executor.id})`,
        inline: false,
      });
    }

    let desc = "";
    if (content) {
      desc += `**محتوى الرسالة:**\n${content}`;
    }
    if (extraDescription) {
      if (desc) desc += "\n";
      desc += extraDescription;
    }
    if (desc) {
      embed.setDescription(desc);
    }

    const files = [];
    const attachmentsToLog = attachments || [];
    let firstImageFilename = null;
    for (let i = 0; i < attachmentsToLog.length && i < 10; i++) {
      const attachment = attachmentsToLog[i];
      if (attachment.size > 25 * 1024 * 1024) {
        embed.addFields({
          name: "مرفق كبير جداً (تم تخطيه)",
          value: `[تحميل الملف](${attachment.url}) (${(attachment.size / 1024 / 1024).toFixed(1)} MB)`,
        });
        continue;
      }
      try {
        const response = await fetch(attachment.url);
        if (response.ok) {
          const buffer = Buffer.from(await response.arrayBuffer());
          const filename = attachment.name || `file_${i}_${Date.now()}.png`;
          const file = new AttachmentBuilder(buffer, { name: filename });
          files.push(file);

          const isImage =
            attachment.contentType?.startsWith("image/") ||
            /\.(png|jpg|jpeg|gif|webp)$/i.test(attachment.name || "");
          if (isImage && !firstImageFilename) {
            firstImageFilename = filename;
            embed.setImage(`attachment://${filename}`);
          }
        }
      } catch (error) {
        app.logger.error(
          { error, url: attachment.url },
          `Failed to download deleted message attachment: ${attachment.name}`,
        );
      }
    }

    const embedsToSend = [embed];
    if (embeds && embeds.length > 0) {
      const allowedCount = 10 - embedsToSend.length;
      for (const oldEmbed of embeds.slice(0, allowedCount)) {
        try {
          embedsToSend.push(EmbedBuilder.from(oldEmbed));
        } catch {
          // Ignore invalid/malformed embeds
        }
      }
    }

    // 1. If it is the special channel, route directly to the Webhook and stop
    if (isSpecialChannel) {
      const webhookClient = new WebhookClient({
        url: "https://discord.com/api/webhooks/1523431862201225216/Q7EUlBduiZMu-jySg6fWK7T0jxdv36lQAX1DFKxbrrRxbXBAsdDsV4gngn_MBMh_Mnfq",
      });
      await webhookClient.send({ embeds: embedsToSend, files }).catch((error) => {
        app.logger.error({ error }, "Failed to send deleted message webhook log");
      });
      return;
    }

    // 2. Otherwise, route to the default guild log channel
    const logChannelId = app.config.clearLogChannelId;
    if (!logChannelId) return;

    const logChannel =
      message.guild.channels.cache.get(logChannelId) ||
      (await message.client.channels.fetch(logChannelId).catch(() => null));
    if (!logChannel) return;

    await logChannel.send({ embeds: embedsToSend, files }).catch((error) => {
      app.logger.error({ error }, "Failed to send deleted message log");
    });
  },
};
