const { DomainRuleError } = require("../../../../app/errors/errors");
const {
  buildStaffCardPayload,
  parseStaffMentionPagePayload,
} = require("../../services/staff-card.service");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "staff", action: "mentions" },
  defaultVisibility: "public",
  async execute({ app, interaction, customId, responder }) {
    if (!interaction.guild) throw new DomainRuleError("هذا الزر يعمل داخل السيرفر فقط.");

    await responder.deferUpdate();

    const { mode, page, staffPage } = parseStaffMentionPagePayload(customId.payload);
    const roleConfig = await app.services.communityStaffRoles?.config(interaction.guildId);
    const rosterConfig = await app.services.communityStaffRoles?.rosterConfig(interaction.guildId);
    const payload = await buildStaffCardPayload(interaction.guild, mode, roleConfig, rosterConfig, {
      mentionPage: page,
      page: staffPage,
    });

    await responder.update({ ...payload, attachments: [] });
  },
};
