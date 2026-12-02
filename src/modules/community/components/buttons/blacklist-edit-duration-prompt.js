"use strict";

const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { isDev } = require("../../../../interactions/policies");
const { buildCustomId } = require("../../../../interactions/custom-id");

const REQUIRED_ROLE_ID = "1477355302704910396";

module.exports = {
  kind: "button",
  route: { module: "community", feature: "blacklist", action: "edit_duration_prompt" },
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
          action: "edit_duration_submit",
          payload: recordId,
        }),
      )
      .setTitle("تعديل مدة البلاك ليست");

    const durationInput = new TextInputBuilder()
      .setCustomId("duration")
      .setLabel("المدة الجديدة (مثال: شهر، 15d، دائم)")
      .setStyle(TextInputStyle.Short)
      .setValue(doc.duration_text || "")
      .setPlaceholder("اكتب المدة الجديدة هنا...")
      .setRequired(true)
      .setMaxLength(100);

    modal.addComponents(new ActionRowBuilder().addComponents(durationInput));

    await interaction.showModal(modal);
  },
};
