"use strict";

const { MessageFlags } = require("discord.js");
const { DomainRuleError, PermissionError } = require("../../../../app/errors/errors");
const { isDev } = require("../../../../interactions/policies");

module.exports = {
  kind: "modal",
  route: { module: "community", feature: "studychamp", action: "edit_submit" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    if (!isDev(interaction.user.id, app)) {
      throw new PermissionError("الزرار ده للمطورين بس.");
    }

    const service = app.services.studyChamp;
    const boardId = customId.payload;
    let prepared;
    try {
      prepared = await service.prepareEdit({
        boardId,
        input: interaction.fields.getTextInputValue("ids"),
      });
    } catch (error) {
      if (!(error instanceof DomainRuleError)) throw error;
      await interaction.reply({ content: error.message, flags: MessageFlags.Ephemeral });
      return;
    }

    await responder.deferUpdate();
    await service.applyEdit({
      interaction,
      boardId,
      doc: prepared.doc,
      ranking: prepared.ranking,
    });
  },
};
