const {
  buildHelpPayload,
  parseHelpPagePayload,
  resolveHelpDeveloper,
} = require("../../utils/help-card");

module.exports = {
  kind: "button",
  route: { module: "tempvc", feature: "help", action: "page" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    await responder.deferUpdate();

    const developer = await resolveHelpDeveloper(app, interaction.client);
    const payload = await buildHelpPayload({
      client: interaction.client,
      developer,
      page: parseHelpPagePayload(customId.payload),
    });

    await responder.update({ ...payload, attachments: [] });
  },
};
