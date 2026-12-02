"use strict";

const { PermissionFlagsBits, SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("top-staff")
    .setDescription("Display the most active staff members")
    .setDefaultMemberPermissions(PermissionFlagsBits.ViewAuditLog)
    .toJSON(),
  metadata: commandMetadata({
    category: "information",
    module: "community",
    guildOnly: true,
    defaultVisibility: "public",
    cooldownSeconds: 8,
    requiredUserPermissions: [PermissionFlagsBits.ViewAuditLog],
    requiredBotPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
    tags: ["staff", "leaderboard", "stats"],
  }),
  async execute({ app, interaction, responder }) {
    await responder.defer("public");

    const stats = await app.services.moderatorStats.getTopStaff(interaction.guildId, 15);
    if (!stats || stats.length === 0) {
      await responder.reply({
        content: "❌ لا توجد إحصائيات متوفرة للمشرفين حالياً في هذا السيرفر.",
        visibility: "public",
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle("🏆 لوحة صدارة المشرفين الأكثر نشاطاً")
      .setColor("#faa61a")
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
      .setFooter({
        text: "Study and Chill • إحصائيات الإدارة",
        iconURL: interaction.client.user.displayAvatarURL(),
      })
      .setTimestamp();

    const lines = [];
    for (let i = 0; i < stats.length; i++) {
      const row = stats[i];
      const rankEmoji = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `\`#${i + 1}\``;
      const lastAction = row.last_action_at
        ? `<t:${Math.floor(new Date(row.last_action_at).getTime() / 1000)}:R>`
        : "لا يوجد";
      lines.push(
        `${rankEmoji} <@${row.moderator_id}> • **${row.action_count}** نقطة نشاط (آخر إجراء: ${lastAction})`,
      );
    }

    embed.setDescription(lines.join("\n"));

    await responder.reply({
      embeds: [embed],
      visibility: "public",
    });
  },
};
