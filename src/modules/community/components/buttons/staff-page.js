const { DomainRuleError } = require("../../../../app/errors/errors");
const {
  buildStaffCardPayload,
  parseStaffPagePayload,
} = require("../../services/staff-card.service");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "staff", action: "page" },
  defaultVisibility: "public",
  async execute({ app, interaction, customId, responder }) {
    if (!interaction.guild) throw new DomainRuleError("هذا الزر يعمل داخل السيرفر فقط.");

    await responder.deferUpdate();

    const { mentionPage, mode, page } = parseStaffPagePayload(customId.payload);
    const roleConfig = await app.services.communityStaffRoles?.config(interaction.guildId);
    const rosterConfig = await app.services.communityStaffRoles?.rosterConfig(interaction.guildId);
    const payload = await buildStaffCardPayload(interaction.guild, mode, roleConfig, rosterConfig, {
      mentionPage,
      page,
    });

    await responder.update({ ...payload, attachments: [] });
  },
};
