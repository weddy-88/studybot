const { ContainerBuilder, TextDisplayBuilder } = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "rolemember", action: "remove_confirm" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const roleId = customId.payload;
    const service = app.services.roleOwnerships;
    const collection = await service.collection();

    const record = await collection.findOne({ guild_id: interaction.guildId, role_id: roleId });
    if (record) {
      await collection.deleteOne({ guild_id: interaction.guildId, role_id: roleId });
    }

    const container = new ContainerBuilder()
      .setAccentColor(0xed4245)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `✅ **تمت الإزالة بنجاح:**\n\nتم إزالة ملكية الرول <@&${roleId}> وحذفه من النظام بنجاح.`,
        ),
      );

    await responder.deferUpdate();
    await responder.update({
      components: [container],
      files: [],
    });
  },
};
