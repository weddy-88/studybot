"use strict";

const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { isDev } = require("../../../../interactions/policies");
const { buildCustomId } = require("../../../../interactions/custom-id");

const REQUIRED_ROLE_ID = "1477355302704910396";

module.exports = {
  kind: "button",
  route: { module: "community", feature: "blacklist", action: "edit_reason_prompt" },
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

    const modal = new ModalBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "blacklist",
          action: "edit_reason_submit",
          payload: recordId,
        }),
      )
      .setTitle("تعديل سبب البلاك ليست");

    const reasonInput = new TextInputBuilder()
      .setCustomId("reason")
      .setLabel("السبب الجديد")
      .setStyle(TextInputStyle.Paragraph)
      .setValue(doc.reason || "")
      .setPlaceholder("اكتب سبب البلاك ليست الجديد هنا...")
      .setRequired(true)
      .setMaxLength(1000);

    modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));

    await interaction.showModal(modal);
  },
};
