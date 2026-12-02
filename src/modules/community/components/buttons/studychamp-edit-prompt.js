"use strict";

const { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { isDev } = require("../../../../interactions/policies");
const { buildCustomId } = require("../../../../interactions/custom-id");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "studychamp", action: "edit_prompt" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    if (!isDev(interaction.user.id, app)) {
      throw new PermissionError("الزرار ده للمطورين بس.");
    }

    const boardId = customId.payload;
    const collection = await app.mongo.collection("study_champ_boards");
    const board = await collection.findOne({ _id: boardId });
    if (!board) {
      await interaction.reply({ content: "بورد تحدي المذاكرة مش موجود أو اتمسح.", flags: 64 });
      return;
    }

    const modal = new ModalBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "studychamp",
          action: "edit_submit",
          payload: boardId,
        }),
      )
      .setTitle("تعديل أبطال التحدي");

    const idsInput = new TextInputBuilder()
      .setCustomId("ids")
      .setLabel("الـ IDs بالترتيب (ID في كل سطر)")
      .setStyle(TextInputStyle.Paragraph)
      .setValue((board.top_ids ?? []).join("\n"))
      .setRequired(true)
      .setMaxLength(400);

    modal.addComponents(new ActionRowBuilder().addComponents(idsInput));

    await interaction.showModal(modal);
  },
};
