const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder,
} = require("discord.js");
const { buildCustomId } = require("../../../../interactions/custom-id");

module.exports = {
  kind: "select-menu",
  route: { module: "community", feature: "rolemember", action: "transfer_select" },
  defaultVisibility: "private",
  async execute({ _app, interaction, customId, responder }) {
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const roleId = customId.payload;
    const targetUserId = interaction.values[0];

    const container = new ContainerBuilder()
      .setAccentColor(0xfaa61a)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `⚠️ **تأكيد نقل الملكية:**\n\nهل أنت متأكد من رغبتك في نقل ملكية الرول <@&${roleId}> إلى العضو <@${targetUserId}>؟`,
        ),
      )
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(
              buildCustomId({
                module: "community",
                feature: "rolemember",
                action: "transfer_confirm",
                payload: `${roleId}:${targetUserId}`,
              }),
            )
            .setLabel("نعم، نقل الملكية")
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(
              buildCustomId({
                module: "community",
                feature: "rolemember",
                action: "cancel",
                payload: roleId,
              }),
            )
            .setLabel("إلغاء")
            .setStyle(ButtonStyle.Secondary),
        ),
      );

    await responder.deferUpdate();
    await responder.update({
      components: [container],
    });
  },
};
