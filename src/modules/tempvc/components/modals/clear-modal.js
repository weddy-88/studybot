const { PermissionError } = require("../../../../app/errors/errors");
const {
  CLEAR_MODAL_INPUT,
  CLEAR_MODAL_ROUTE,
  decodeClearModalPayload,
  resolveAfterMessage,
  resolveClearTargetUser,
  runClearMessages,
} = require("../../utils/clear-messages");

module.exports = {
  kind: "modal",
  route: CLEAR_MODAL_ROUTE,
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const { mode, count, userId } = decodeClearModalPayload(customId.payload);
    if (userId !== interaction.user.id) {
      throw new PermissionError("هذا المودال ليس مخصصاً لك.");
    }

    await responder.defer("private");

    const rawTarget = interaction.fields.getTextInputValue(CLEAR_MODAL_INPUT);
    if (mode === "user") {
      const { targetUserId, targetUser } = await resolveClearTargetUser(interaction, rawTarget);
      await runClearMessages({
        app,
        interaction,
        responder,
        count,
        mode,
        extra: { targetUserId, targetUser },
      });
      return;
    }

    const { afterMessageId, afterMessageLink } = await resolveAfterMessage(interaction, rawTarget);
    await runClearMessages({
      app,
      interaction,
      responder,
      count,
      mode,
      extra: { afterMessageId, afterMessageLink },
    });
  },
};
