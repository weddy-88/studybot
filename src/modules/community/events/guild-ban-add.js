"use strict";

const { Events, AttachmentBuilder, EmbedBuilder, PermissionFlagsBits } = require("discord.js");

const BAN_TRANSCRIPT_LOG_CHANNEL_ID = "1382776647484182708";

module.exports = {
  event: Events.GuildBanAdd,
  async execute(app, ban) {
    const guild = ban.guild;
    if (!guild) return;
    const user = ban.user;
    if (!user) return;

    app.logger.info(
      { userId: user.id, guildId: guild.id },
      "GuildBanAdd event detected, fetching message history...",
    );

    try {
      // 1. Fetch all channels to make sure we have the latest list
      const channels = await guild.channels.fetch().catch(() => guild.channels.cache);

      // Filter for text-based channels where the bot can read history
      const textChannels = [...channels.values()].filter((c) => {
        try {
          return (
            c.isTextBased() &&
            c
              .permissionsFor(guild.members.me)
              ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])
          );
        } catch {
          return false;
        }
      });

      const limit24h = Date.now() - 24 * 60 * 60 * 1000;
      const targetChannels = [];
      const individualMessages = [];

      // Fetch messages from channels in chunks of 15 concurrently to avoid rate limit spikes
      const chunkSize = 15;
      for (let i = 0; i < textChannels.length; i += chunkSize) {
        const chunk = textChannels.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map(async (channel) => {
            try {
              const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
              if (!messages) return null;

              const userMsgsIn24h = [...messages.values()].filter(
                (m) => m.author?.id === user.id && m.createdAt.getTime() > limit24h,
              );

              if (userMsgsIn24h.length > 0) {
                return { channel, has24h: true };
              }

              const olderUserMsgs = [...messages.values()].filter((m) => m.author?.id === user.id);
              return { channel, has24h: false, olderUserMsgs };
            } catch {
              return null;
            }
          }),
        );

        for (const res of results) {
          if (!res) continue;
          if (res.has24h) {
            targetChannels.push(res.channel);
          } else if (res.olderUserMsgs && res.olderUserMsgs.length > 0) {
            individualMessages.push(...res.olderUserMsgs);
          }
        }
      }

      const grouped = {};
      let totalMessageCount = 0;

      if (targetChannels.length > 0) {
        // Fetch up to 500 messages of the chat for each qualifying channel
        for (const channel of targetChannels) {
          try {
            const channelMsgs = await fetch500Messages(channel);
            grouped[channel.id] = {
              channelName: channel.name ?? `قناة-${channel.id}`,
              messages: channelMsgs,
            };
            totalMessageCount += channelMsgs.length;
          } catch (err) {
            app.logger.warn(
              { err, channelId: channel.id },
              "Failed to fetch 500 messages for channel",
            );
          }
        }
      } else {
        // Fallback: send only the individual's normal messages
        for (const msg of individualMessages.slice(0, 1000)) {
          if (!grouped[msg.channelId]) {
            grouped[msg.channelId] = {
              channelName: msg.channel?.name ?? `قناة-${msg.channelId}`,
              messages: [],
            };
          }
          grouped[msg.channelId].messages.push(msg);
          totalMessageCount++;
        }
      }

      // Sort messages in each channel chronologically (oldest first)
      for (const cid of Object.keys(grouped)) {
        grouped[cid].messages.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      }

      // Generate HTML content
      const htmlContent = generateBannedUserHtml(user, guild, grouped, totalMessageCount);
      const buffer = Buffer.from(htmlContent, "utf-8");
      const attachment = new AttachmentBuilder(buffer, {
        name: `banned-${user.id}-transcript.html`,
      });

      // Save HTML transcript to database
      const dbCollection = await app.mongo.collection("banned_user_transcripts");
      await dbCollection
        .insertOne({
          userId: user.id,
          guildId: guild.id,
          html: htmlContent,
          createdAt: new Date(),
        })
        .catch((err) => {
          app.logger.warn(
            { err, userId: user.id },
            "Failed to save banned user transcript to MongoDB",
          );
        });

      // Resolve the log channel
      const targetChannelId = BAN_TRANSCRIPT_LOG_CHANNEL_ID || app.config.clearLogChannelId;
      if (!targetChannelId) return;

      const logChannel =
        guild.channels.cache.get(targetChannelId) ??
        (await guild.channels.fetch(targetChannelId).catch(() => null));

      if (logChannel?.send) {
        const embed = new EmbedBuilder()
          .setTitle("📋 سجل رسائل العضو المحظور (Banned User Transcript)")
          .setDescription(
            `تم استخراج أرشيف رسائل العضو المحظور <@${user.id}> خلال الـ 24 ساعة الماضية.\n\n` +
              `**تفاصيل:**\n` +
              `> **اسم العضو:** \`${user.tag}\`\n` +
              `> **ID العضو:** \`${user.id}\`\n` +
              `> **عدد الرسائل المؤرشفة:** \`${totalMessageCount}\` رسالة`,
          )
          .setColor("#ffa726") // Orange
          .setTimestamp();

        await logChannel.send({
          embeds: [embed],
          files: [attachment],
        });

        app.logger.info(
          { userId: user.id },
          "Successfully sent ban message transcript to log channel.",
        );
      }
    } catch (error) {
      app.logger.error({ error, userId: user.id }, "Failed to generate ban transcript");
    }
  },
};

function generateBannedUserHtml(user, guild, groupedMessages, totalCount) {
  let sectionsHtml = "";

  for (const [, data] of Object.entries(groupedMessages)) {
    let msgsHtml = "";
    for (const msg of data.messages) {
      const timeStr = msg.createdAt
        ? new Date(msg.createdAt).toLocaleTimeString("ar-EG", {
            hour: "2-digit",
            minute: "2-digit",
          })
        : "غير معروف";
      const dateStr = msg.createdAt
        ? new Date(msg.createdAt).toLocaleDateString("ar-EG")
        : "غير معروف";
      const msgAuthor = msg.author || user;
      const isTarget = msgAuthor.id === user.id;
      const messageClass = isTarget ? "message highlight" : "message";
      const avatarUrl =
        typeof msgAuthor.displayAvatarURL === "function"
          ? msgAuthor.displayAvatarURL({ extension: "png", size: 64 })
          : "https://discord.com/assets/c09a1f0564344d9f7092.png";

      let attachmentsHtml = "";
      if (msg.attachments && msg.attachments.size > 0) {
        for (const attachment of msg.attachments.values()) {
          if (attachment.contentType?.startsWith("image/")) {
            attachmentsHtml += `<img class="message-image" src="${attachment.url}" alt="Attachment" />`;
          } else {
            attachmentsHtml += `<a class="attachment-link" href="${attachment.url}" target="_blank">📎 ${attachment.name || "ملف مرفق"}</a>`;
          }
        }
      }

      msgsHtml += `
        <div class="${messageClass}">
          <div class="message-avatar-container">
            <img class="message-avatar" src="${avatarUrl}" alt="Avatar" />
          </div>
          <div class="message-content">
            <div class="message-meta">
              <span class="message-author">${escapeHtml(msgAuthor.tag || msgAuthor.username || "عضو")}</span>
              <span class="message-time">${dateStr} ${timeStr}</span>
            </div>
            <div class="message-text">${escapeHtml(msg.content || "")}</div>
            ${attachmentsHtml}
          </div>
        </div>
      `;
    }

    sectionsHtml += `
      <div class="channel-section">
        <div class="channel-header">
          <span class="channel-icon">#</span>
          <span class="channel-name">${escapeHtml(data.channelName)}</span>
          <span class="channel-count">(${data.messages.length} رسالة)</span>
        </div>
        <div class="channel-messages">
          ${msgsHtml}
        </div>
      </div>
    `;
  }

  return `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>سجل رسائل العضو المحظور - ${escapeHtml(user.username)}</title>
      <style>
        :root {
          --bg-color: #313338;
          --panel-bg: #2b2d31;
          --header-bg: #1e1f22;
          --text-color: #dbdee1;
          --text-muted: #949ba4;
          --accent-color: #ff9800; /* Orange */
          --border-color: #3f4147;
          --link-color: #00a8fc;
        }
        body {
          margin: 0;
          padding: 24px;
          background-color: var(--bg-color);
          color: var(--text-color);
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          direction: rtl;
        }
        .container {
          max-width: 1000px;
          margin: 0 auto;
        }
        .main-header {
          background-color: var(--header-bg);
          padding: 24px;
          border-radius: 12px;
          border-left: 6px solid var(--accent-color);
          margin-bottom: 24px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        }
        .main-title {
          margin: 0 0 8px 0;
          font-size: 24px;
          color: #fff;
        }
        .main-meta {
          margin: 0;
          font-size: 14px;
          color: var(--text-muted);
          line-height: 1.6;
        }
        .channel-section {
          background-color: var(--panel-bg);
          border-radius: 12px;
          border: 1px solid var(--border-color);
          margin-bottom: 24px;
          overflow: hidden;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
        }
        .channel-header {
          background-color: rgba(0, 0, 0, 0.2);
          padding: 16px 20px;
          border-bottom: 1px solid var(--border-color);
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .channel-icon {
          color: var(--text-muted);
          font-size: 20px;
          font-weight: bold;
        }
        .channel-name {
          font-size: 18px;
          font-weight: 600;
          color: #fff;
        }
        .channel-count {
          color: var(--text-muted);
          font-size: 14px;
        }
        .channel-messages {
          padding: 20px;
        }
        .message {
          display: flex;
          gap: 16px;
          margin-bottom: 20px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.03);
          padding-bottom: 16px;
        }
        .message.highlight {
          background-color: rgba(255, 152, 0, 0.08);
          border-right: 4px solid var(--accent-color);
          padding-right: 8px;
        }
        .message:last-child {
          margin-bottom: 0;
          border-bottom: none;
          padding-bottom: 0;
        }
        .message-avatar {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background-color: #2b2d31;
          object-fit: cover;
        }
        .message-content {
          flex: 1;
        }
        .message-meta {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 6px;
        }
        .message-author {
          font-weight: 600;
          color: #fff;
          font-size: 15px;
        }
        .message-time {
          font-size: 12px;
          color: var(--text-muted);
        }
        .message-text {
          font-size: 15px;
          line-height: 1.5;
          white-space: pre-wrap;
          word-break: break-word;
        }
        .message-image {
          max-width: 100%;
          max-height: 350px;
          border-radius: 8px;
          margin-top: 10px;
          display: block;
          border: 1px solid var(--border-color);
        }
        .attachment-link {
          display: inline-block;
          margin-top: 8px;
          color: var(--link-color);
          text-decoration: none;
          font-size: 14px;
          background-color: rgba(0, 168, 252, 0.1);
          padding: 6px 12px;
          border-radius: 6px;
          transition: background-color 0.2s;
        }
        .attachment-link:hover {
          background-color: rgba(0, 168, 252, 0.2);
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="main-header">
          <h1 class="main-title">📋 سجل رسائل العضو المحظور (آخر 24 ساعة)</h1>
          <p class="main-meta">
            <strong>العضو:</strong> ${escapeHtml(user.tag)} (${user.id})<br>
            <strong>تاريخ الحظر:</strong> ${new Date().toLocaleString("ar-EG")}<br>
            <strong>إجمالي الرسائل المؤرشفة:</strong> ${totalCount} رسالة
          </p>
        </div>
        ${sectionsHtml || '<div class="main-header"><p class="main-meta" style="text-align:center;">لم يرسل العضو أي رسائل خلال الـ 24 ساعة الماضية.</p></div>'}
      </div>
    </body>
    </html>
  `;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function fetch500Messages(channel) {
  const allMessages = [];
  let lastId = null;
  for (let i = 0; i < 5; i++) {
    const options = { limit: 100 };
    if (lastId) options.before = lastId;
    const chunk = await channel.messages.fetch(options).catch(() => null);
    if (!chunk || chunk.size === 0) break;
    allMessages.push(...chunk.values());
    lastId = chunk.lastKey();
    if (chunk.size < 100) break;
  }
  return allMessages;
}
