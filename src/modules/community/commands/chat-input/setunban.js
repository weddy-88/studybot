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
    .setName("setunban")
    .setDescription("Schedule an unban notification after a number of days")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((option) =>
      option.setName("id").setDescription("User ID to remind staff about").setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName("days")
        .setDescription("Duration in days, up to 365")
        .setMinValue(1)
        .setMaxValue(365)
        .setRequired(false),
    )
    .addBooleanOption((option) =>
      option
        .setName("perm")
        .setDescription("Is the ban permanent? / هل البان دائم؟")
        .setRequired(false),
    )
    .addStringOption((option) =>
      option.setName("reason").setDescription("Reason for unban").setRequired(false),
    )
    .addAttachmentOption((option) =>
      option.setName("proof").setDescription("Proof image or attachment").setRequired(false),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "moderation",
    module: "community",
    guildOnly: true,
    defaultVisibility: "private",
    cooldownSeconds: 3,
    requiredUserPermissions: [PermissionFlagsBits.BanMembers],
    requiredBotPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
    tags: ["ban", "unban", "schedule"],
  }),
  async execute({ app, interaction, responder }) {
    const userId = snowflakeFrom(interaction.options.getString("id", true));
    const days = interaction.options.getInteger("days");
    const perm = interaction.options.getBoolean("perm") ?? false;
    const reason = interaction.options.getString("reason");
    const proofAttachment = interaction.options.getAttachment("proof");
    let proofUrl = null;
    if (proofAttachment) {
      const { uploadToCloudinary } = require("../../services/cloudinary.service");
      proofUrl = await uploadToCloudinary(proofAttachment.url);
    }

    if (!userId) throw new DomainRuleError("اكتب ID العضو بشكل صحيح.");
    if (!days && !perm) {
      throw new DomainRuleError("يجب تحديد عدد الأيام (days) أو اختيار البان دائم (perm: true).");
    }

    const { record } = await app.services.scheduledUnbans.scheduleAndPost({
      days: perm ? 0 : days,
      guild: interaction.guild,
      requestedById: interaction.user.id,
      userId,
      reason,
      proofUrl,
      isPermanent: perm,
    });

    const text = [
      "### ✅ تم تسجيل جدول فك البان",
      `> **العضو:** <@${userId}>`,
      `> **User ID:** \`${userId}\``,
      `> **المدة:** \`${perm ? "دائم" : `${record.durationDays} يوم`}\``,
    ];
    if (!perm) {
      const dueUnix = Math.floor(record.dueAt.getTime() / 1000);
      text.push(`> **معاد الفك:** <t:${dueUnix}:F>`);
    }
    text.push(`> تم إرسال البطاقة في روم فك البان.`);

    const container = new ContainerBuilder()
      .setAccentColor(perm ? 0xed4245 : 0x57f287)
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(text.join("\n")));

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
