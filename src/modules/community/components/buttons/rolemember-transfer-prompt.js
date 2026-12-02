const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  TextDisplayBuilder,
  UserSelectMenuBuilder,
} = require("discord.js");
const { buildCustomId } = require("../../../../interactions/custom-id");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "rolemember", action: "transfer_prompt" },
  defaultVisibility: "private",
  async execute({ _app, interaction, customId, responder }) {
    if (!interaction.member.permissions.has("ManageRoles")) {
      await interaction.reply({ content: "ليس لديك صلاحية التحكم في الرولات.", flags: 64 });
      return;
    }

    const roleId = customId.payload;
    const container = new ContainerBuilder()
      .setAccentColor(0x5865f2)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `👑 **نقل ملكية الرول:**\n\nالرجاء اختيار العضو الجديد لنقل ملكية الرول <@&${roleId}> إليه من القائمة أدناه:`,
        ),
      )
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new UserSelectMenuBuilder()
            .setCustomId(
              buildCustomId({
                module: "community",
                feature: "rolemember",
                action: "transfer_select",
                payload: roleId,
              }),
            )
            .setPlaceholder("اختر العضو الجديد لنقل الملكية...")
            .setMinValues(1)
            .setMaxValues(1),
        ),
      )
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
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
