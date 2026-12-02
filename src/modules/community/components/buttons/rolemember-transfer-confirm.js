const { ContainerBuilder, TextDisplayBuilder } = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "rolemember", action: "transfer_confirm" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const [roleId, targetUserId] = customId.payload.split(":");
    const service = app.services.roleOwnerships;
    const collection = await service.collection();

    const record = await collection.findOne({ guild_id: interaction.guildId, role_id: roleId });
    if (record) {
      const oldOwnerId = record.user_id;

      await collection.updateOne(
        { guild_id: interaction.guildId, role_id: roleId },
        { $set: { user_id: targetUserId, updated_at: new Date() } },
      );

      try {
        const oldMember = await interaction.guild.members.fetch(oldOwnerId).catch(() => null);
        const newMember = await interaction.guild.members.fetch(targetUserId).catch(() => null);

        if (oldMember) await oldMember.roles.remove(roleId).catch(() => null);
        if (newMember) await newMember.roles.add(roleId).catch(() => null);
      } catch (error) {
        app.logger.debug({ error }, "Ignored role adjustment error during transfer");
      }
    }

    const container = new ContainerBuilder()
      .setAccentColor(0x57f287)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `✅ **تم نقل الملكية بنجاح:**\n\nتم نقل ملكية الرول <@&${roleId}> إلى العضو <@${targetUserId}> بنجاح وتحديث الصلاحيات.`,
        ),
      );

    await responder.deferUpdate();
    await responder.update({
      components: [container],
      files: [],
    });
  },
};
