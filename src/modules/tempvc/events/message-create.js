const { AttachmentBuilder, Events } = require("discord.js");
const { generateClearTranscript } = require("../utils/clear-messages");

module.exports = {
  kind: "event",
  event: Events.MessageCreate,
  async execute(app, message) {
    if (message.author.bot) return;
    if (message.guild) return; // Only process in DMs

    const htmlAttachment = [...message.attachments.values()].find(
      (a) => a.name && a.name.endsWith(".html"),
    );
    if (!htmlAttachment) return;

    const statusMessage = await message.reply(
      "🔄 جاري تحميل وقراءة ملف الـ HTML وتنسيقه بالتصميم الخاص بالبوت...",
    );

    try {
      const response = await fetch(htmlAttachment.url);
      if (!response.ok) throw new Error("Failed to download attachment");
      const html = await response.text();

      const parsedMessages = parseExporterHtml(html, message.channel);
      if (!parsedMessages.length) {
        await statusMessage.edit(
          "❌ لم يتم العثور على أي رسائل متوافقة داخل ملف الـ HTML المرفوع.",
        );
        return;
      }

      let transcriptContent;
      let isHtml = true;
      try {
        transcriptContent = await generateClearTranscript(parsedMessages, message.channel);
      } catch (error) {
        app.logger.error(
          { error },
          "Failed to generate clear transcript from uploaded HTML, falling back to text",
        );
        transcriptContent = generateTextTranscript(parsedMessages);
        isHtml = false;
      }

      const filename = `formatted-${htmlAttachment.name.replace(".html", isHtml ? ".html" : ".txt")}`;
      const attachment = new AttachmentBuilder(Buffer.from(transcriptContent), { name: filename });

      await statusMessage.edit({
        content: `✅ تم معالجة وتنسيق \`${parsedMessages.length}\` رسالة بنجاح وإعادة تصميمها!`,
        files: [attachment],
      });
    } catch (error) {
      app.logger.error({ error }, "Error parsing uploaded HTML transcript");
      await statusMessage.edit("❌ حدث خطأ أثناء قراءة ملف الـ HTML أو إعادة تنسيقه.");
    }
  },
};

function parseExporterHtml(html, channel) {
  const messages = [];
  const groups = html.split('class="chatlog__message-group"');
  for (const group of groups.slice(1)) {
    const authorMatch =
      group.match(/class="chatlog__author"\s+title="([^"]+)"\s+data-user-id="(\d+)"/) ||
      group.match(/class="chatlog__author"[^>]*title="([^"]+)"[^>]*data-user-id="(\d+)"/);
    if (!authorMatch) continue;
    const authorTag = authorMatch[1];
    const authorId = authorMatch[2];
    const authorNameMatch = group.match(/class="chatlog__author"[^>]*>([^<]+)<\/span>/);
    const authorName = authorNameMatch ? authorNameMatch[1].trim() : authorTag;

    const avatarMatch = group.match(/class="chatlog__author-avatar"\s+src="([^"]+)"/);
    const avatarUrl = avatarMatch ? avatarMatch[1] : null;

    const messageBlocks = group.split('class="chatlog__message"');
    for (const block of messageBlocks.slice(1)) {
      const idMatch = block.match(/data-message-id="(\d+)"/);
      if (!idMatch) continue;
      const messageId = idMatch[1];

      const contentMatch = block.match(/class="chatlog__markdown-preserve">([\s\S]*?)<\/span>/);
      let content = contentMatch ? contentMatch[1] : "";
      content = content
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&amp;", "&")
        .replaceAll("&quot;", '"')
        .replaceAll("&#39;", "'");

      const timestampMatch =
        block.match(/class="chatlog__timestamp">([^<]+)<\/span>/) ||
        group.match(/class="chatlog__timestamp">([^<]+)<\/span>/);
      const timestampStr = timestampMatch ? timestampMatch[1].trim() : "";

      const attachments = [];
      const attachmentMatches = block.matchAll(
        /class="chatlog__attachment-link"\s+href="([^"]+)"/g,
      );
      for (const match of attachmentMatches) {
        attachments.push({ url: match[1] });
      }

      const attachmentsMap = new Map(attachments.map((a, i) => [i, a]));
      attachmentsMap.some = (fn) => [...attachmentsMap.values()].some(fn);
      attachmentsMap.every = (fn) => [...attachmentsMap.values()].every(fn);
      attachmentsMap.map = (fn) => [...attachmentsMap.values()].map(fn);
      attachmentsMap.filter = (fn) => [...attachmentsMap.values()].filter(fn);

      messages.push({
        id: messageId,
        content,
        createdAt: timestampStr ? new Date(timestampStr) : new Date(),
        createdTimestamp: timestampStr ? Date.parse(timestampStr) : Date.now(),
        channel,
        guild: null,
        member: null,
        author: {
          id: authorId,
          tag: authorTag,
          username: authorName,
          avatarURL: () => avatarUrl,
          displayAvatarURL: () => avatarUrl,
        },
        attachments: attachmentsMap,
        embeds: [],
      });
    }
  }
  return messages;
}

function generateTextTranscript(messages) {
  const ordered = [...messages].sort((a, b) => {
    try {
      return BigInt(a.id) > BigInt(b.id) ? 1 : -1;
    } catch {
      return a.id.localeCompare(b.id);
    }
  });
  const lines = ordered.map((m) => {
    const timestamp =
      m.createdAt instanceof Date
        ? m.createdAt.toISOString()
        : new Date(m.createdTimestamp).toISOString();
    const author = `${m.author.tag} (${m.author.id})`;
    const content = m.content || "";
    const attachments = m.attachments?.size
      ? ` [Attachments: ${[...m.attachments.values()].map((a) => a.url).join(", ")}]`
      : "";
    return `[${timestamp}] ${author}: ${content}${attachments}`;
  });
  return lines.join("\n");
}
