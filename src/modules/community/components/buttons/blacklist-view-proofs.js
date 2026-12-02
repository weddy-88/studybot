"use strict";

const { AttachmentBuilder } = require("discord.js");

module.exports = {
  kind: "button",
  route: { module: "community", feature: "blacklist", action: "view_proofs" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId }) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const recordId = customId.payload;
      const col = await app.mongo.collection("blacklists");
      const doc = await col.findOne({ _id: recordId });

      if (!doc) {
        await interaction.editReply("سجل البلاك ليست غير موجود أو تم حذفه.");
        return;
      }

      const proofUrls = doc.proof_urls ?? (doc.proof_url ? [doc.proof_url] : []);
      if (proofUrls.length === 0) {
        await interaction.editReply("لا توجد أدلة مرفقة في هذا سجل البلاك ليست.");
        return;
      }

      const files = [];
      for (const url of proofUrls) {
        try {
          const response = await fetch(url);
          if (response.ok) {
            const buffer = Buffer.from(await response.arrayBuffer());
            const filename = `proof_${files.length + 1}_${Date.now()}.png`;
            files.push(new AttachmentBuilder(buffer, { name: filename }));
          }
        } catch (err) {
          app.logger.warn({ err, url }, "Failed to download blacklist proof image for view_proofs");
        }
      }

      if (files.length === 0) {
        await interaction.editReply("فشل في تحميل الصور/الأدلة الخاصة بهذا الحظر.");
        return;
      }

      await interaction.editReply({ files });
    } catch (error) {
      app.logger.error({ error }, "Error while viewing blacklist proofs");
      await interaction.editReply("حدث خطأ أثناء محاولة عرض الأدلة.").catch(() => null);
    }
  },
};
