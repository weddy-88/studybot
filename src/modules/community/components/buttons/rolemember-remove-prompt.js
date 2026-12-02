const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder,
} = require("discord.js");
const { buildCustomId } = require("../../../../interactions/custom-id");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "rolemember", action: "remove_prompt" },
  defaultVisibility: "private",
  async execute({ _app, interaction, customId, responder }) {
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const roleId = customId.payload;
    const container = new ContainerBuilder()
      .setAccentColor(0xed4245)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `⚠️ **تأكيد إزالة الملكية:**\n\nهل أنت متأكد من رغبتك في إزالة ملكية الرول <@&${roleId}> وحذفه من نظام الملكية؟`,
        ),
      )
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(
              buildCustomId({
                module: "community",
                feature: "rolemember",
                action: "remove_confirm",
                payload: roleId,
              }),
            )
            .setLabel("نعم، تأكيد الإزالة")
            .setStyle(ButtonStyle.Danger),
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
