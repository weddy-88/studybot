const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { DomainRuleError } = require("../../../../app/errors/errors");
const { commandMetadata } = require("../../../../interactions/contracts");
const { parseTeacherRosterWorkbook } = require("../../services/teacher-roster.service");

const XLSX_CONTENT_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/octet-stream",
]);
const MAX_WORKBOOK_BYTES = 8 * 1024 * 1024;

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("معلمين")
    .setDescription("Upload the teacher roster XLSX used by /staff")
    .addAttachmentOption((option) =>
      option.setName("file").setDescription("XLSX file with teacher Discord IDs").setRequired(true),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "configuration",
    module: "community",
    guildOnly: true,
    defaultVisibility: "private",
    cooldownSeconds: 5,
    requiredUserPermissions: [PermissionFlagsBits.ManageGuild],
    requiredBotPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
    tags: ["teachers", "staff", "xlsx"],
  }),
  async execute({ app, interaction, responder }) {
    const file = interaction.options.getAttachment("file", true);
    validateWorkbookAttachment(file);

    const response = await fetch(file.url);
    if (!response.ok) throw new DomainRuleError("لم أستطع تحميل ملف الإكسيل من ديسكورد.");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_WORKBOOK_BYTES) {
      throw new DomainRuleError("ملف الإكسيل كبير جدًا. الحد الأقصى 8MB.");
    }

    const result = await parseTeacherRosterWorkbook(buffer);
    if (!result.userIds.length) {
      throw new DomainRuleError("لم أجد أي Discord ID صحيح داخل ملف الإكسيل.");
    }

    await app.services.communityStaffRoles.setRoster(
      interaction.guildId,
      interaction.guild.name,
      "teacher",
      result.userIds,
    );

    await responder.reply({
      allowedMentions: { parse: [] },
      content: teacherUploadText(result),
      visibility: "private",
    });
  },
};

function validateWorkbookAttachment(file) {
  const name = String(file.name ?? "").toLowerCase();
  const contentType = String(file.contentType ?? "");
  const isXlsx = name.endsWith(".xlsx") || XLSX_CONTENT_TYPES.has(contentType);
  if (!isXlsx) throw new DomainRuleError("ارفع ملف Excel بصيغة .xlsx.");
  if (file.size && file.size > MAX_WORKBOOK_BYTES) {
    throw new DomainRuleError("ملف الإكسيل كبير جدًا. الحد الأقصى 8MB.");
  }
}

function teacherUploadText(result) {
  const lines = [
    "### تم تحديث ملف المعلمين",
    `> **IDs محفوظة:** \`${result.userIds.length}\``,
    `> **Rows scanned:** \`${result.rowsScanned}\``,
  ];
  if (result.unsafeNumericValues.length) {
    lines.push(
      "",
      "⚠️ بعض الـ IDs كانت مكتوبة كأرقام داخل Excel وتم تجاهلها لأن Excel ممكن يقرّب الرقم.",
      "خلي عمود الـ Discord ID بصيغة Text قبل الحفظ.",
      `> **Unsafe numeric cells:** \`${result.unsafeNumericValues.length}\``,
    );
  }
  lines.push("", "استخدم `/staff mode:معلم` لمراجعة أي معلم عليه رول ومش موجود في الملف.");
  return lines.join("\n");
}
