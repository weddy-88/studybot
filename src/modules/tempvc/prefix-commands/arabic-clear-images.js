"use strict";
const { PermissionFlagsBits } = require("discord.js");
const { DomainRuleError } = require("../../../app/errors/errors");
const { commandMetadata } = require("../../../interactions/contracts");
const { parseLocalizedInteger, runClearMessages } = require("../utils/clear-messages");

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

// ── مسح صور ───────────────────────────────────────────────────────────────────
// Usage: مسح صور [count]
// Deletes [count] messages that contain images
module.exports = {
  kind: "prefix",
  name: "مسح صور",
  description: "مسح الرسائل التي تحتوي على صور فقط. مثال: مسح صور 100",
  allowBare: true,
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

    const count = resolveCount(args[0], app.config?.clearDefaultCount ?? 100);
    if (!count) {
      throw new DomainRuleError(
        `عدد الرسائل غير صالح: \`${args[0]}\`. اكتب رقم من 1 إلى 1000.\nمثال: مسح صور 100`,
      );
    }

    await runClearMessages({
      app,
      interaction,
      responder,
      count,
      mode: "images",
      isPrefix: true,
      commandMessageId: message.id,
    });
  },
};
