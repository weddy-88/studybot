const { PermissionFlagsBits } = require("discord.js");
const { DomainRuleError } = require("../../../app/errors/errors");
const { commandMetadata } = require("../../../interactions/contracts");
const {
  parseLocalizedInteger,
  resolveClearTargetUser,
  runClearMessages,
} = require("../utils/clear-messages");

// Arabic number words → integer
const ARABIC_NUMBER_WORDS = {
  واحد: 1,
  اثنين: 2,
  اتنين: 2,
  ثلاثة: 3,
  تلاتة: 3,
  اربعة: 4,
  اربعه: 4,
  خمسة: 5,
  خمسه: 5,
  ستة: 6,
  سته: 6,
  سبعة: 7,
  سبعه: 7,
  ثمانية: 8,
  تمانية: 8,
  تسعة: 9,
  تسعه: 9,
  عشرة: 10,
  عشره: 10,
  عشرين: 20,
  ثلاثين: 30,
  تلاتين: 30,
  اربعين: 40,
  خمسين: 50,
  ستين: 60,
  سبعين: 70,
  ثمانين: 80,
  تمانين: 80,
  تسعين: 90,
  مية: 100,
  مائة: 100,
  ميه: 100,
  مئة: 100,
  مايه: 100,
  مائتين: 200,
  ميتين: 200,
  خمسمية: 500,
  خمسمائة: 500,
  الف: 1000,
  ألف: 1000,
};

function resolveCount(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const word = String(raw).trim().toLowerCase();
  if (ARABIC_NUMBER_WORDS[word] !== undefined) {
    const v = ARABIC_NUMBER_WORDS[word];
    return v >= 1 && v <= 1000 ? v : null;
  }
  const n = parseLocalizedInteger(raw);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : null;
}

function resolveClearCount(args, defaultCount) {
  const { countArg } = parseArgs(args ?? []);
  const cleanCount = String(countArg ?? "").trim();
  const raw = cleanCount !== "" ? countArg : defaultCount;
  if (raw === null || raw === undefined || String(raw).trim() === "") return null;
  return resolveCount(raw);
}

function isUserArg(token) {
  if (!token) return false;
  return /^<@!?\d{17,20}>$/.test(token) || /^\d{17,20}$/.test(token);
}

// Parse args to find optional user, mode, and count.
// Supports any order: مسح 100, مسح @شخص 100, مسح 100 @شخص, مسح صور 100, مسح بوت 50, etc.
function parseArgs(args) {
  let userArg = null;
  let countArg = null;
  let mode = "all";

  for (const token of args) {
    const cleanToken = String(token).trim().toLowerCase();
    if (cleanToken === "صور" || cleanToken === "images") {
      mode = "images";
    } else if (cleanToken === "بوت" || cleanToken === "bots") {
      mode = "bots";
    } else if (isUserArg(token)) {
      if (!userArg) {
        userArg = token;
        mode = "user";
      }
    } else {
      if (countArg === null) {
        countArg = token;
      }
    }
  }

  return { userArg, countArg, mode };
}

module.exports = {
  kind: "prefix",
  name: "مسح",
  description: "مسح رسائل. مثال: مسح 100 | مسح @شخص 100 | مسح صور 50 | مسح بوت 20",
  allowBare: true,
  resolveClearCount,
  metadata: commandMetadata({
    category: "moderation",
    module: "tempvc",
    guildOnly: true,
    cooldownSeconds: 3,
    requiredUserPermissions: [PermissionFlagsBits.ManageMessages],
    requiredBotPermissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.AttachFiles,
    ],
    defaultVisibility: "private",
    tags: ["moderation", "clear"],
  }),
  async execute({ app, message, args }) {
    const { userArg, countArg, mode } = parseArgs(args);

    const count = resolveCount(countArg ?? app.config?.clearDefaultCount ?? "100");
    if (!count) {
      throw new DomainRuleError(
        mode === "user"
          ? `اكتب عدد الرسائل بعد المنشن. مثال: مسح @شخص 100`
          : `اكتب عدد من 1 إلى 1000. مثال: مسح 100`,
      );
    }

    const interaction = {
      channel: message.channel,
      channelId: message.channelId,
      client: message.client,
      guild: message.guild,
      guildId: message.guildId,
      member: message.member,
      memberPermissions: message.member?.permissions,
      user: message.author,
    };
    const responder = {
      defer: async () => undefined,
      reply: async (payload) => {
        const { convertToConcert } = require("../../../interactions/interaction-responder");
        const converted = convertToConcert(payload);
        return message.channel.send({
          allowedMentions: converted.allowedMentions ?? { parse: [] },
          content: converted.content,
          files: converted.files,
          components: converted.components,
          flags: converted.flags,
        });
      },
    };

    if (mode === "user" && userArg) {
      const { targetUserId, targetUser } = await resolveClearTargetUser(interaction, userArg);
      await runClearMessages({
        app,
        interaction,
        responder,
        count,
        mode: "user",
        extra: { targetUserId, targetUser },
        isPrefix: true,
        commandMessageId: message.id,
      });
    } else {
      await runClearMessages({
        app,
        interaction,
        responder,
        count,
        mode,
        isPrefix: true,
        commandMessageId: message.id,
      });
    }
  },
};
