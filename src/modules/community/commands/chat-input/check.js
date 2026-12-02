const { EmbedBuilder, SlashCommandBuilder } = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const { commandMetadata } = require("../../../../interactions/contracts");
const { legacyT } = require("../../../tempvc/utils/panel");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("check")
    .setDescription("Check which temporary voice rooms a user is trusted in")
    .addUserOption((option) =>
      option.setName("user").setDescription("The user to check").setRequired(true),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "moderation",
    module: "community",
    guildOnly: true,
    defaultVisibility: "public",
    tags: ["tempvoice", "staff"],
  }),
  async execute({ app, interaction, responder }) {
    const service = app.services.tempVoice;
    if (
      !(await service.isStaffMember(interaction.member)) &&
      !(await service.isPrivilegedAdmin(interaction))
    ) {
      throw new PermissionError(legacyT(interaction, "commands.check.no_permission"));
    }

    const targetUser = interaction.options.getUser("user", true);
    const rooms = (await service.repository.rooms()).filter(
      (room) =>
        room.trustedUserIds.includes(targetUser.id) &&
        room.guildId === interaction.guildId &&
        interaction.guild.channels.cache.has(room.channelId),
    );
    const isAr = interaction.locale?.startsWith("ar");

    if (rooms.length === 0) {
      const embed = new EmbedBuilder()
        .setColor("#FF4B4B")
        .setThumbnail(targetUser.displayAvatarURL())
        .setTitle(isAr ? "فحص الغرف النشطة" : "Active Room Check")
        .setDescription(
          isAr
            ? "لا توجد غرف ثقة نشطة لهذا المستخدم."
            : "No active trusted rooms found for this user.",
        )
        .setTimestamp()
        .setFooter({
          text: interaction.client.user.username,
          iconURL: interaction.client.user.displayAvatarURL(),
        });
      await responder.reply({ embeds: [embed], visibility: "public" });
      return;
    }

    const lines = [
      isAr
        ? `تم العثور على **${rooms.length}** غرف نشطة يثق بها المستخدم ${targetUser.toString()}:`
        : `Found **${rooms.length}** active rooms where user ${targetUser.toString()} is trusted:`,
      "",
    ];

    for (const room of rooms) {
      const channel = interaction.guild.channels.cache.get(room.channelId);
      lines.push(
        [
          `• 🏠 **${isAr ? "اسم الغرفة" : "Room Name"}:** \`${channel?.name || "Unknown Room"}\``,
          `• 👑 **${isAr ? "المالك" : "Owner"}:** <@${room.ownerId}>`,
          `• 📡 **${isAr ? "الإشارة للغرفة" : "Channel Mention"}:** <#${room.channelId}>`,
          `• 🛡️ **${isAr ? "الحالة" : "Status"}:** \`${isAr ? "ثقة نشطة" : "Active Trust"}\``,
        ].join("\n"),
        "",
      );
    }

    const embed = new EmbedBuilder()
      .setColor("#5865F2")
      .setThumbnail(targetUser.displayAvatarURL())
      .setTitle(isAr ? "فحص الغرف النشطة" : "Active Room Check")
      .setDescription(lines.join("\n").slice(0, 4096))
      .setTimestamp()
      .setFooter({
        text: interaction.client.user.username,
        iconURL: interaction.client.user.displayAvatarURL(),
      });
    await responder.reply({ embeds: [embed], visibility: "public" });
  },
};
