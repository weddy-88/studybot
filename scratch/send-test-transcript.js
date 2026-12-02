const { Client, GatewayIntentBits, AttachmentBuilder, ContainerBuilder, TextDisplayBuilder, FileBuilder, MessageFlags } = require("discord.js");
const { loadEnv } = require("../src/app/env/env");
const { generateFromMessages, ExportReturnType } = require("discord-html-transcripts");

async function main() {
  const env = loadEnv();
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
  });

  client.once("ready", async () => {
    console.log(`Logged in as ${client.user.tag}`);
    const logChannelId = "1525987874170994688";
    
    try {
      const logChannel = client.channels.cache.get(logChannelId) ||
                         await client.channels.fetch(logChannelId).catch(() => null);

      if (!logChannel) {
        console.error(`Could not find channel with ID ${logChannelId}`);
        process.exit(1);
      }

      console.log(`Found channel: ${logChannel.name}`);

      // Fetch real messages from this channel to make a beautiful, real transcript
      const batch = await logChannel.messages.fetch({ limit: 10 });
      const messages = [...batch.values()];
      
      if (messages.length === 0) {
        console.error("No messages in the channel to generate transcript from");
        process.exit(1);
      }

      const sortedMessages = [...messages].sort((a, b) => a.createdTimestamp - b.createdTimestamp);

      const sanitizedMessages = sortedMessages.map((msg) => {
        if (!msg.author) {
          const cloned = Object.create(msg);
          cloned.author = {
            id: "000000000000000000",
            username: "Unknown User",
            discriminator: "0000",
            tag: "Unknown User#0000",
            bot: false,
            avatar: null,
            displayAvatarURL: () => "https://discord.com/assets/c09a1f0564344d9f7092.png",
            avatarURL: () => "https://discord.com/assets/c09a1f0564344d9f7092.png",
          };
          return cloned;
        }
        return msg;
      });

      console.log("Generating transcript using discord-html-transcripts...");
      const transcriptHtml = await generateFromMessages(sanitizedMessages, logChannel, {
        returnType: ExportReturnType.String,
        poweredBy: false,
        saveImages: true,
        hydrate: true,
        footerText: "Exported {number} room message{s}.",
      });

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

      const textLines = [
        "### 📄 Room Transcript (Real Theme Test)",
        `> **Channel:** 🔊 تيمب تيست (<#${logChannel.id}>)`,
        `> **Channel ID:** \`${logChannel.id}\``,
        `> **Messages:** \`${sortedMessages.length}\``,
        `> **Time:** <t:${Math.floor(Date.now() / 1000)}:f>`,
        "",
        "👥 **المشاركون في الترانسكريبت:**",
        ...pLines
      ];

      const text = textLines.join("\n");
      const transcriptBuffer = Buffer.from(transcriptHtml, "utf-8");
      const attachmentName = `room-log-test-${Date.now()}.html`;
      const transcriptAttachment = new AttachmentBuilder(transcriptBuffer, {
        name: attachmentName
      });

      const container = new ContainerBuilder()
        .setAccentColor(0x5865f2)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
        .addFileComponents(new FileBuilder().setURL(`attachment://${attachmentName}`));

      await logChannel.send({
        flags: MessageFlags.IsComponentsV2,
        components: [container],
        files: [transcriptAttachment]
      });

      console.log("Successfully sent beautiful test transcript log!");
      process.exit(0);
    } catch (error) {
      console.error("Failed to send beautiful test transcript log", error);
      process.exit(1);
    }
  });

  await client.login(env.DISCORD_TOKEN);
}

main().catch(err => {
  console.error("Execution failed", err);
  process.exit(1);
});
