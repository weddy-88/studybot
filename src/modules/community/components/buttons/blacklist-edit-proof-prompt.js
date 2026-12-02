"use strict";

const { ContainerBuilder, TextDisplayBuilder, MessageFlags } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { isDev } = require("../../../../interactions/policies");

const REQUIRED_ROLE_ID = "1477355302704910396";

module.exports = {
  kind: "button",
  route: { module: "community", feature: "blacklist", action: "edit_proof_prompt" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    const userId = interaction.user.id;
    if (!isDev(userId, app) && !interaction.member?.roles?.cache?.has(REQUIRED_ROLE_ID)) {
      throw new PermissionError(
        "لا يمكنك استخدام هذا الزر، هذا الإجراء مخصص لإدارة البلاك ليست فقط.",
      );
    }

    const recordId = customId.payload;
    const col = await app.mongo.collection("blacklists");
    const doc = await col.findOne({ _id: recordId });
    if (!doc) {
      await interaction.reply({ content: "سجل البلاك ليست غير موجود أو تم حذفه.", flags: 64 });
      return;
    }

    app.pendingProofUploads = app.pendingProofUploads || new Map();
    app.pendingProofUploads.set(interaction.user.id, {
      recordId,
      type: "blacklist",
      channelId: interaction.channelId,
      expiresAt: Date.now() + 120000,
    });

    const container = new ContainerBuilder()
      .setAccentColor(0x5865f2)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          "ابعتلي يمعلم الدليل او سبب البلاك ليست برحتك وانا هتصرف\n\n❌ لإلغاء العملية اكتب `إلغاء`",
        ),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      ephemeral: true,
    });
  },
};
