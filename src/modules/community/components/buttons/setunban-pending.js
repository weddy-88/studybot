const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require("discord.js");
const { buildCustomId } = require("../../../../interactions/custom-id");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "setunban_pending", action: "select" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    const parts = customId.payload.split(":");
    const recordId = parts[1] || customId.payload;

    const service = app.services.scheduledUnbans;
    service.assertCanUseActions(interaction.member);

    const collection = await app.mongo.collection("scheduled_unbans");
    const record = await collection.findOne({ _id: recordId });

    if (!record) {
      await interaction.reply({
        content: "هذا السجل لم يعد موجوداً أو تم حذفه بالفعل.",
        ephemeral: true,
      });
      return;
    }

    const modal = new ModalBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "setunban_pending",
          action: "submit",
          payload: recordId,
        }),
      )
      .setTitle("تحديد مدة العقوبة")
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("duration_input")
            .setLabel("المدة المطلوبة للبان")
            .setPlaceholder("مثال: يوم، 2d، اسبوع، 14 يوم، دائم")
            .setRequired(true)
            .setStyle(TextInputStyle.Short),
        ),
      );

    await interaction.showModal(modal);
  },
};
