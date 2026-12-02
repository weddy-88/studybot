const { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require("discord.js");
const { buildCustomId } = require("../../../../interactions/custom-id");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "booster_lost", action: "extend_modal" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    const service = app.services.roleOwnerships;
    service.assertCanManage(interaction.member);

    const modal = new ModalBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "booster_lost",
          action: "extend_submit",
          payload: customId.payload,
        }),
      )
      .setTitle("تزويد مدة البرايفت رول")
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("days")
            .setLabel("المدة الإضافية بالأيام")
            .setPlaceholder("مثال: 30")
            .setRequired(true)
            .setStyle(TextInputStyle.Short),
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("reason")
            .setLabel("السبب")
            .setPlaceholder("مثال: دفع اشتراك أو استثناء خاص")
            .setRequired(true)
            .setStyle(TextInputStyle.Paragraph)
            .setMaxLength(300),
        ),
      );

    await interaction.showModal(modal);
  },
};
