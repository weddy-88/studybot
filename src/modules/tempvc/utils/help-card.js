const path = require("node:path");
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  TextDisplayBuilder,
} = require("discord.js");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const { buildCustomId } = require("../../../interactions/custom-id");

const WIDTH = 1500;
const HEIGHT = 760;
const FONT_DIR = path.resolve(__dirname, "../../../assets/fonts");
GlobalFonts.registerFromPath(path.join(FONT_DIR, "Cairo.ttf"), "TempVCHelpArabic");

const PAGES = new Set(["overview", "tempvc", "admin"]);
const THEME = Object.freeze({
  bg: "#070504",
  bg2: "#160904",
  panel: "#0D0B08",
  stroke: "#74461D",
  accent: "#C97724",
  gold: "#FACC69",
  text: "#F7FAFC",
  muted: "#C5A47A",
  dim: "#765A38",
  blue: "#60A5FA",
});

async function buildHelpPayload({ client, developer, page = "overview" }) {
  const currentPage = normalizeHelpPage(page);
  const bot = client.user;
  const image = await renderHelpImage({
    bot,
    developer,
    page: currentPage,
  });
  const imageName = `tempvc-help-${currentPage}.png`;
  const container = new ContainerBuilder()
    .setAccentColor(0x9d581a)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(helpText(currentPage, bot, developer)),
    )
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${imageName}`)
          .setDescription("TempVC help design"),
      ),
    )
    .addActionRowComponents(helpButtons(currentPage));

  return {
    allowedMentions: { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

async function resolveHelpDeveloper(app, client) {
  const id = app.config.owners?.[0] || ownerIdFromApplication(client);
  if (!id) return { avatarUrl: null, id: null, name: "Developer" };

  const user = await client.users.fetch(id).catch(() => null);
  return {
    avatarUrl: user?.displayAvatarURL?.({ extension: "png", size: 512 }) ?? null,
    id,
    name: user?.globalName || user?.username || `Developer ${id}`,
  };
}

function parseHelpPagePayload(payload) {
  return normalizeHelpPage(payload);
}

function normalizeHelpPage(page) {
  const value = String(page ?? "overview");
  return PAGES.has(value) ? value : "overview";
}

function helpText(page, bot, developer) {
  if (page === "tempvc") return tempVcCommandsText();
  if (page === "admin") return adminCommandsText();
  const developerLine = developer.id
    ? `<@${developer.id}> - \`${developer.name}\` - \`${developer.id}\``
    : `\`${developer.name}\``;
  return [
    `### ${bot.username} Help`,
    "> بوت TempVC كامل لإدارة الرومات المؤقتة، ومعاه أدوات زيادة تسهّل شغل الإدارة اليومي.",
    "> معمول عشان يقلل اللخبطة: روم يتفتح، يتقفل، يتنقل، يتنضف، ويتراجع من مكان واحد.",
    "",
    `**المبرمج:** ${developerLine}`,
    "",
    "اختار من الزرارين تحت: أوامر TempVC أو الأوامر الإدارية.",
  ].join("\n");
}

function tempVcCommandsText() {
  return [
    "### أوامر TempVC",
    "`/setup` يجهز نظام الرومات المؤقتة في الكاتيجوري اللي تختاره.",
    "`/sendsettings` يبعت لوحة التحكم الأساسية في الروم اللي تحدده.",
    "`/panel` يفتح إعدادات شكل لوحة التحكم والأزرار.",
    "`/rename` يغير اسم رومك المؤقت.",
    "`/limit` يحدد عدد الناس اللي تدخل الروم.",
    "`/lock` و `/unlock` يقفلوا ويفتحوا الدخول للروم.",
    "`/hide` و `/show` يخفوا أو يظهروا الروم للناس.",
    "`/permit` و `/reject` يسمحوا أو يمنعوا عضو/رول.",
    "`/invite` يبعت دعوة لشخص ويديله صلاحية دخول.",
    "`/kick` يطلع عضو من الروم.",
    "`/ban` و `/unban` يمنعوا أو يفكوا منع عضو من الروم.",
    "`/claim` تاخد ملكية الروم لو المالك مش موجود.",
    "`/transfer` تنقل ملكية الروم لعضو موجود جواه.",
    "`/bitrate` يغير جودة الصوت حسب حدود السيرفر.",
    "`/save` يحفظ شات الروم كملف HTML.",
  ].join("\n");
}

function adminCommandsText() {
  return [
    "### الأوامر الإدارية",
    "`/clear` يمسح رسائل بعدد ونوع محدد، وبيحفظ لوج HTML.",
    "`/ignore` يمنع عضو من الأوامر أو يمنع المسح داخل روم محددة.",
    "`/stats` أو `!server` يطلع صورة احترافية بإحصائيات السيرفر.",
    "`/staffroles` تحدد رولات الإدارة والمديرين والإيفنت والمعلمين.",
    "`/معلمين` ترفع ملف Excel للمعلمين عشان يبقى هو الأساس.",
    "`/staff` يطلع تصميم للستاف حسب النوع، ومعاه HTML ومنشنات بصفحات.",
    "`/user` يطلع كارت يوضح نوع العضو حسب أعلى رول إداري معاه.",
    "`/info` يعرض حالة نظام TempVC والمالكين والرولات.",
    "`/check` يفحص وضع عضو مع الرومات المؤقتة والصلاحيات.",
    "`/tagrole sync` يزامن رول المكافأة حسب تاج السيرفر.",
  ].join("\n");
}

function helpButtons(page) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(helpPageCustomId("tempvc"))
      .setLabel("أوامر TempVC")
      .setStyle(page === "tempvc" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(page === "tempvc"),
    new ButtonBuilder()
      .setCustomId(helpPageCustomId("admin"))
      .setLabel("الأوامر الإدارية")
      .setStyle(page === "admin" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(page === "admin"),
  );
}

function helpPageCustomId(page) {
  return buildCustomId({
    module: "tempvc",
    feature: "help",
    action: "page",
    payload: page,
  });
}

async function renderHelpImage({ bot, developer, page }) {
  const [botAvatar, developerAvatar] = await Promise.all([
    loadImageFromUrl(bot.displayAvatarURL({ extension: "png", size: 512 })),
    loadImageFromUrl(developer.avatarUrl),
  ]);
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  drawBackground(ctx);
  drawHeroPanel(ctx, bot, developer, botAvatar, developerAvatar, page);
  return encodePng(canvas);
}

function drawBackground(ctx) {
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, THEME.bg);
  bg.addColorStop(0.48, THEME.bg2);
  bg.addColorStop(1, "#2A1004");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawGlow(ctx, 186, 118, 210, "rgba(201,119,36,0.18)");
  drawGlow(ctx, 1190, 612, 320, "rgba(250,204,105,0.10)");
  ctx.strokeStyle = "rgba(250,204,105,0.22)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-80, 168);
  ctx.bezierCurveTo(210, 64, 420, 236, 694, 126);
  ctx.bezierCurveTo(880, 54, 1090, 152, 1540, 72);
  ctx.stroke();
}

function drawHeroPanel(ctx, bot, developer, botAvatar, developerAvatar, page) {
  fillRoundRect(ctx, 54, 58, WIDTH - 108, HEIGHT - 116, 38, "rgba(13,11,8,0.90)", THEME.stroke, 2);
  drawGoldLine(ctx, 54, 58, WIDTH - 108);

  drawAvatar(ctx, botAvatar, 232, 244, 122, bot.username);
  drawAvatar(ctx, developerAvatar, WIDTH - 238, 244, 98, developer.name);
  drawConnector(ctx, 370, 244, WIDTH - 360, 244);

  setLatinFont(ctx, 28, 900);
  ctx.fillStyle = THEME.gold;
  ctx.textAlign = "left";
  ctx.fillText("TEMPVC CONTROL BOT", 118, 472);

  setDisplayFont(ctx, bot.username, 60, 900);
  ctx.fillStyle = THEME.text;
  ctx.fillText(truncate(ctx, bot.username, 570), 118, 538);

  setArabicFont(ctx, 27, 800);
  ctx.fillStyle = THEME.muted;
  ctx.fillText("نظام كامل للرومات المؤقتة ومساعد الإدارة اليومي", 120, 584);

  setArabicFont(ctx, 24, 900);
  ctx.fillStyle = THEME.gold;
  ctx.textAlign = "right";
  ctx.fillText("المبرمج", WIDTH - 116, 472);
  setDisplayFont(ctx, developer.name, 36, 900);
  ctx.fillStyle = THEME.text;
  ctx.fillText(truncate(ctx, developer.name, 420), WIDTH - 116, 522);
  setLatinFont(ctx, 20, 700);
  ctx.fillStyle = THEME.muted;
  ctx.fillText(developer.id ? `ID ${developer.id}` : "Developer", WIDTH - 116, 558);

  const label =
    page === "admin" ? "الأوامر الإدارية" : page === "tempvc" ? "أوامر TempVC" : "دليل البداية";
  fillRoundRect(ctx, 568, 612, 364, 56, 28, "rgba(250,204,105,0.12)", THEME.gold, 2);
  setArabicFont(ctx, 26, 900);
  ctx.fillStyle = THEME.text;
  ctx.textAlign = "center";
  ctx.fillText(label, WIDTH / 2, 650);
}

function drawConnector(ctx, x1, y1, x2, y2) {
  const grad = ctx.createLinearGradient(x1, y1, x2, y2);
  grad.addColorStop(0, "rgba(250,204,105,0.12)");
  grad.addColorStop(0.5, "rgba(250,204,105,0.70)");
  grad.addColorStop(1, "rgba(96,165,250,0.16)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.bezierCurveTo(560, 138, 920, 352, x2, y2);
  ctx.stroke();
}

function drawAvatar(ctx, avatar, cx, cy, radius, fallbackText) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#090806";
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = THEME.gold;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 11, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    coverImage(
      ctx,
      avatar,
      cx - radius + 11,
      cy - radius + 11,
      (radius - 11) * 2,
      (radius - 11) * 2,
    );
  } else {
    ctx.fillStyle = THEME.panel;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    setDisplayFont(ctx, fallbackInitial(fallbackText), radius * 0.92, 900);
    ctx.fillStyle = THEME.gold;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fallbackInitial(fallbackText), cx, cy + radius * 0.08);
  }
  ctx.restore();
}

async function loadImageFromUrl(url) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return loadImage(Buffer.from(await response.arrayBuffer()));
  } catch {
    return null;
  }
}

function ownerIdFromApplication(client) {
  const owner = client.application?.owner;
  return owner?.id ?? owner?.members?.first?.()?.id ?? null;
}

function encodePng(canvas) {
  if (typeof canvas.encode === "function") return canvas.encode("png");
  return canvas.toBuffer("image/png");
}

function drawGlow(ctx, x, y, r, color) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawGoldLine(ctx, x, y, w) {
  const line = ctx.createLinearGradient(x, y, x + w, y);
  line.addColorStop(0, THEME.accent);
  line.addColorStop(0.5, THEME.gold);
  line.addColorStop(1, THEME.accent);
  fillRoundRect(ctx, x, y, w, 8, 4, line);
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 2) {
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function coverImage(ctx, image, x, y, w, h) {
  const scale = Math.max(w / image.width, h / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, x + (w - width) / 2, y + (h - height) / 2, width, height);
}

function truncate(ctx, value, maxWidth) {
  const text = String(value ?? "Unknown");
  if (ctx.measureText(text).width <= maxWidth) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}...`).width <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return `${text.slice(0, low)}...`;
}

function fallbackInitial(value) {
  return (
    String(value ?? "?")
      .trim()
      .charAt(0)
      .toUpperCase() || "?"
  );
}

function hasArabic(value) {
  return /[\u0600-\u06ff]/.test(String(value || ""));
}

function setLatinFont(ctx, size, weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`;
}

function setArabicFont(ctx, size, weight = 700) {
  ctx.font = `${weight} ${size}px "TempVCHelpArabic", "Segoe UI", sans-serif`;
}

function setDisplayFont(ctx, value, size, weight = 700) {
  if (hasArabic(value)) setArabicFont(ctx, size, weight);
  else setLatinFont(ctx, size, weight);
}

module.exports = {
  buildHelpPayload,
  parseHelpPagePayload,
  resolveHelpDeveloper,
};
