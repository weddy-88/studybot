"use strict";
const { PermissionFlagsBits } = require("discord.js");
const { DomainRuleError } = require("../../../app/errors/errors");
const { commandMetadata } = require("../../../interactions/contracts");
const {
  parseLocalizedInteger,
  resolveClearTargetUser,
  runClearMessages,
} = require("../utils/clear-messages");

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

function resolveCount(raw, fallback = 100) {
  if (!raw) return fallback >= 1 && fallback <= 1000 ? fallback : null;
  const word = String(raw).trim().toLowerCase();
  if (ARABIC_NUMBER_WORDS[word] !== undefined) {
    const v = ARABIC_NUMBER_WORDS[word];
    return v >= 1 && v <= 1000 ? v : null;
  }
  const n = parseLocalizedInteger(raw);
  if (!Number.isInteger(n) || n < 1 || n > 1000) return null;
  return n;
}

function buildInteractionShim(message) {
  return {
    channel: message.channel,
    channelId: message.channelId,
    client: message.client,
    guild: message.guild,
    guildId: message.guildId,
    member: message.member,
    memberPermissions: message.member?.permissions,
    user: message.author,
  };
}

function buildResponder(message) {
  const { convertToConcert } = require("../../../interactions/interaction-responder");
  return {
    defer: async () => undefined,
    reply: async (payload) => {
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
}

// ── مسح @شخص ─────────────────────────────────────────────────────────────────
// Usage: مسح @mention [count]  OR  مسح <userID> [count]
// Deletes the last [count] messages from the specified user
module.exports = {
  kind: "prefix",
  name: "مسح مستخدم",
  description: "مسح رسائل شخص معين. مثال: مسح مستخدم @فلان 100",
  allowBare: false,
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
    const interaction = buildInteractionShim(message);
    const responder = buildResponder(message);

    // args[0] = @mention or user ID, args[1] = optional count
    const userArg = args[0];
    if (!userArg) {
      throw new DomainRuleError("اكتب المنشن أو ID العضو بعد الأمر.\nمثال: مسح مستخدم @فلان 100");
    }

    const count = resolveCount(args[1], 100);
    if (!count) {
      throw new DomainRuleError(`عدد الرسائل غير صالح: \`${args[1]}\`. اكتب رقم من 1 إلى 1000.`);
    }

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
  },
};
