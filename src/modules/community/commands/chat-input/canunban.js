const {
  ContainerBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextDisplayBuilder,
} = require("discord.js");
const { DomainRuleError } = require("../../../../app/errors/errors");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("canunban")
    .setDescription("Request an early unban review for a banned user")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((option) =>
      option.setName("id").setDescription("Banned user ID").setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Why should this ban be reviewed early?")
        .setMaxLength(1000)
        .setRequired(false),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "moderation",
    module: "community",
    guildOnly: true,
    defaultVisibility: "private",
    cooldownSeconds: 5,
    requiredUserPermissions: [PermissionFlagsBits.BanMembers],
    requiredBotPermissions: [
      PermissionFlagsBits.BanMembers,
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
    ],
    tags: ["ban", "unban", "request"],
  }),
  async execute({ app, interaction, responder }) {
    const userId = snowflakeFrom(interaction.options.getString("id", true));
    if (!userId) throw new DomainRuleError("اكتب ID العضو بشكل صحيح.");

    const request = await app.services.scheduledUnbans.createCanUnbanRequest({
      guild: interaction.guild,
      reason: interaction.options.getString("reason", false),
      requestedById: interaction.user.id,
      userId,
    });

    const text = [
      "### ✅ تم إرسال طلب تسريع فك البان",
      `> **العضو:** <@${request.userId}>`,
      `> **Request ID:** \`${request.id}\``,
      `> تم إرسال الطلب في روم فك البان - يحتاج **3 موافقات** من الإدارة.`,
    ].join("\n");

    const container = new ContainerBuilder()
      .setAccentColor(0x57f287)
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(text));

    await responder.reply({
      allowedMentions: { parse: [] },
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      visibility: "private",
    });
  },
};

function snowflakeFrom(value) {
  const match = String(value ?? "")
    .trim()
    .match(/^(?:<@!?(\d{17,20})>|(\d{17,20}))$/);
  return match?.[1] ?? match?.[2] ?? null;
}
