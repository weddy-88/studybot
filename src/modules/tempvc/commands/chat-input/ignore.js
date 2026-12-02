const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { tempVoiceCommand } = require("../../utils/legacy-commands");

const definition = new SlashCommandBuilder()
  .setName("ignore")
  .setDescription("تجاهل عضو من الأوامر أو روم من أوامر المسح.")
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addUserOption((option) =>
    option
      .setName("member")
      .setDescription("العضو الذي ترغب في منعه من استخدام الأوامر")
      .setRequired(false),
  )
  .addChannelOption((option) =>
    option
      .setName("channel")
      .setDescription("الروم التي ترغب في منع المسح بداخلها")
      .setRequired(false),
  );

module.exports = tempVoiceCommand(
  definition,
  async ({ app, interaction, responder }) => {
    const member = interaction.options.getUser("member");
    const channel = interaction.options.getChannel("channel");

    if (!member && !channel) {
      await responder.reply({
        content: "❌ يجب عليك اختيار عضو أو روم واحدة على الأقل.",
        visibility: "private",
      });
      return;
    }

    const responseLines = [];

    if (channel) {
      const isIgnored = await app.services.ignoredEntities.isIgnored(
        interaction.guildId,
        channel.id,
        "CHANNEL",
      );
      if (isIgnored) {
        await app.services.ignoredEntities.remove(interaction.guildId, channel.id, "CHANNEL");
        responseLines.push(`✅ تم إزالة الروم <#${channel.id}> من قائمة التجاهل.`);
      } else {
        await app.services.ignoredEntities.add(interaction.guildId, channel.id, "CHANNEL");
        responseLines.push(
          `🔒 تم إضافة الروم <#${channel.id}> إلى قائمة منع المسح. الأوامر العادية ستظل تعمل هناك.`,
        );
      }
    }

    if (member) {
      const isIgnored = await app.services.ignoredEntities.isIgnored(
        interaction.guildId,
        member.id,
        "MEMBER",
      );
      if (isIgnored) {
        await app.services.ignoredEntities.remove(interaction.guildId, member.id, "MEMBER");
        responseLines.push(`✅ تم إزالة العضو <@${member.id}> من قائمة التجاهل.`);
      } else {
        await app.services.ignoredEntities.add(interaction.guildId, member.id, "MEMBER");
        responseLines.push(
          `🚫 تم إضافة العضو <@${member.id}> إلى قائمة التجاهل ولن يستطيع استخدام أوامر البوت العادية.`,
        );
      }
    }

    await responder.reply({
      content: responseLines.join("\n"),
      visibility: "private",
    });
  },
  {
    defaultVisibility: "private",
    requiredUserPermissions: [PermissionFlagsBits.Administrator],
    requiredBotPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
  },
);
