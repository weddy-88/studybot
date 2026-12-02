const { EmbedBuilder, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("info")
    .setDescription("Show full system dashboard for TempVC + Panel system")
    .toJSON(),
  metadata: commandMetadata({
    category: "information",
    module: "community",
    guildOnly: true,
    defaultVisibility: "public",
    tags: ["tempvoice", "dashboard"],
  }),
  async execute({ app, interaction, responder }) {
    const service = app.services.tempVoice;
    const isAr = interaction.locale?.startsWith("ar");
    const globalConfig = await service.globalConfig();
    const owners = globalConfig.ownerIds || [];
    const staffRoles = globalConfig.staffRoleIds || [];
    const roomsCount = (await service.repository.rooms()).length;

    let usersCount = 0;
    for (const guild of interaction.client.guilds.cache.values()) {
      for (const channel of guild.channels.cache.values()) {
        if (!channel.isVoiceBased?.()) continue;
        for (const member of channel.members.values()) {
          if (!member.user.bot) usersCount += 1;
        }
      }
    }

    const noneText = isAr ? "لا يوجد" : "None";
    const embed = new EmbedBuilder()
      .setColor("#5865F2")
      .setTitle(isAr ? "📊 لوحة تحكم النظام" : "📊 System Dashboard")
      .setThumbnail(interaction.client.user.displayAvatarURL())
      .addFields(
        {
          name: isAr ? "👑 ملاك لوحة التحكم" : "👑 Panel Owners",
          value: owners.length ? owners.map((id) => `<@${id}>`).join(", ") : noneText,
          inline: false,
        },
        {
          name: isAr ? "🛡️ رتب الإدارة" : "🛡️ Staff Roles",
          value: staffRoles.length ? staffRoles.map((id) => `<@&${id}>`).join(", ") : noneText,
          inline: false,
        },
        {
          name: isAr ? "🎧 عدد الغرف المؤقتة" : "🎧 TempVC Rooms Count",
          value: `\`${roomsCount}\``,
          inline: true,
        },
        {
          name: isAr ? "👥 المستخدمين المتصلين" : "👥 Users in TempVC",
          value: `\`${usersCount}\` (No Bots)`,
          inline: true,
        },
        {
          name: isAr ? "📡 حالة النظام" : "📡 System Status",
          value: isAr ? "🟢 متصل ونشط" : "🟢 Online & Active",
          inline: true,
        },
      )
      .setTimestamp()
      .setFooter({
        text: `${interaction.client.user.username} | room:${interaction.channelId}`,
        iconURL: interaction.client.user.displayAvatarURL(),
      });

    await responder.reply({ embeds: [embed], visibility: "public" });
  },
};
