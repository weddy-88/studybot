const { buildLookupPayload } = require("../../services/ownership-card.service");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "rolemember", action: "cancel" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const roleId = customId.payload;
    const role =
      interaction.guild.roles.cache.get(roleId) ??
      (await interaction.guild.roles.fetch(roleId).catch(() => null));
    if (!role) {
      await interaction.reply({ content: "الرول غير موجود في هذا السيرفر.", flags: 64 });
      return;
    }

    await interaction.guild.members.fetch().catch(() => null);
    const members = [...role.members.values()];

    const record = await app.services.roleOwnerships.roleOwnership(interaction.guildId, role.id);
    const user = record ? await app.services.roleOwnerships.resolveUser(record.userId) : null;
    const payload = await buildLookupPayload(record, user, interaction.guild, role, members);

    await responder.deferUpdate();
    await responder.update(payload);
  },
};
