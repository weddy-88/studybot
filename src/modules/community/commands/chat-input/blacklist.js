"use strict";

const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("blacklist")
    .setDescription("Blacklist a member from sending images, links, or both.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ViewAuditLog)
    .addUserOption((option) =>
      option
        .setName("member")
        .setDescription("العضو المستهدف (اختر العضو أو اكتب الـ ID)")
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("duration")
        .setDescription("مدة البلاك ليست (مثال: شهر، يومين، 30 يوم، دائم)")
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("type")
        .setDescription("نوع البلاك ليست (صور، لينكات، أو الاثنين)")
        .setRequired(true)
        .addChoices(
          { name: "بلاك ليست صور (شطب رول الصور)", value: "images" },
          { name: "بلاك ليست لينكات (شطب رول اللينكات)", value: "links" },
          { name: "الاثنين (شطب رول الصور واللينكات)", value: "both" },
          { name: "معلم (شطب رول المعلم)", value: "teacher" },
        ),
    )
    .addStringOption((option) =>
      option.setName("reason").setDescription("سبب البلاك ليست").setRequired(false),
    )
    .addAttachmentOption((option) =>
      option.setName("proof").setDescription("دليل البلاك ليست (1)").setRequired(false),
    )
    .addAttachmentOption((option) =>
      option.setName("proof2").setDescription("دليل البلاك ليست (2)").setRequired(false),
    )
    .addAttachmentOption((option) =>
      option.setName("proof3").setDescription("دليل البلاك ليست (3)").setRequired(false),
    )
    .addAttachmentOption((option) =>
      option.setName("proof4").setDescription("دليل البلاك ليست (4)").setRequired(false),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "moderation",
    module: "community",
    guildOnly: true,
    defaultVisibility: "private",
    cooldownSeconds: 5,
    requiredUserPermissions: [PermissionFlagsBits.ViewAuditLog],
    requiredBotPermissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.ManageRoles,
    ],
    tags: ["blacklist", "moderation", "roles"],
  }),
  async execute({ app, interaction, responder }) {
    await responder.defer("private");

    const targetUser = interaction.options.getUser("member", true);
    const durationText = interaction.options.getString("duration", true);
    const type = interaction.options.getString("type", true);
    const reason = interaction.options.getString("reason", false);
    const proofAttachment = interaction.options.getAttachment("proof", false);
    const proofAttachment2 = interaction.options.getAttachment("proof2", false);
    const proofAttachment3 = interaction.options.getAttachment("proof3", false);
    const proofAttachment4 = interaction.options.getAttachment("proof4", false);

    const proofUrlsRaw = [
      proofAttachment?.url,
      proofAttachment2?.url,
      proofAttachment3?.url,
      proofAttachment4?.url,
    ].filter(Boolean);

    const { uploadToCloudinary } = require("../../services/cloudinary.service");
    const uploaded = await Promise.all(
      proofUrlsRaw.map((url) => uploadToCloudinary(url).catch(() => null)),
    );
    const proofUrls = uploaded.filter(Boolean);

    try {
      const record = await app.services.blacklist.addBlacklist({
        actorId: interaction.user.id,
        guild: interaction.guild,
        targetUser,
        durationText,
        type,
        reason,
        proofUrls,
      });

      // Log to moderation logs and increment moderator stats
      await app.services.moderationLogs.logAction({
        guildId: interaction.guild.id,
        actorId: interaction.user.id,
        targetId: targetUser.id,
        actionType: "BLACKLIST_ADD",
        details: {
          type,
          duration_text: durationText,
          reason,
          proof_count: proofUrls.length,
        },
      });
      await app.services.moderatorStats.increment(interaction.guild.id, interaction.user.id, 1);

      const dueUnix = Math.floor(record.dueAt.getTime() / 1000);
      await responder.reply({
        content: `✅ تم إضافة العضو <@${targetUser.id}> إلى البلاك ليست بنجاح حتى: <t:${dueUnix}:F>`,
        visibility: "private",
      });
    } catch (error) {
      app.logger.warn({ error, userId: targetUser.id }, "Failed to execute blacklist command");
      await responder.reply({
        content: `❌ فشل إضافة البلاك ليست: ${error.message}`,
        visibility: "private",
      });
    }
  },
};
