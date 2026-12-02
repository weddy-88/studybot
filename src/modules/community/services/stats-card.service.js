const path = require("node:path");
const {
  AttachmentBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
} = require("discord.js");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");

const WIDTH = 1280;
const HEIGHT = 900;
const FLOW_DAYS = 7;
const VOICE_CHANNEL_TYPES = new Set([2, 13]);

const THEME = Object.freeze({
  bg: "#070504",
  bg2: "#140904",
  panel: "#0D0B08",
  panel2: "#12100D",
  stroke: "#74461D",
  line: "#9D581A",
  accent: "#C97724",
  gold: "#EEAA4D",
  goldHi: "#FACC69",
  joined: "#17B86A",
  left: "#A33A3A",
  text: "#F4F7FB",
  muted: "#B99A73",
  dim: "#6C5233",
});

const FONT_DIR = path.resolve(__dirname, "../../../assets/fonts");
GlobalFonts.registerFromPath(path.join(FONT_DIR, "Cairo.ttf"), "TempVCPanelArabic");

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

function formatDate(date) {
  if (!date) return "غير معروف";
  return new Intl.DateTimeFormat("ar-EG", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(date);
}

function formatAge(date, now = new Date()) {
  if (!date) return "غير معروف";
  const days = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 86_400_000));
  if (days < 30) return `${days || 1} يوم`;
  if (days < 365) return `${Math.floor(days / 30)} شهر`;
  return `${Math.floor(days / 365)} سنة`;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

function shortNumber(value) {
  const number = Number(value || 0);
  const absolute = Math.abs(number);
  if (absolute >= 1_000_000) return `${trimDecimal(number / 1_000_000)}M`;
  if (absolute >= 1_000) return `${trimDecimal(number / 1_000)}K`;
  return formatNumber(number);
}

function trimDecimal(value) {
  return value.toFixed(Math.abs(value) >= 10 ? 0 : 1).replace(/\.0$/, "");
}

function hasArabic(value) {
  return /[\u0600-\u06FF]/.test(String(value || ""));
}

function safeRatio(value, total) {
  const safeTotal = Math.max(Number(total) || 0, 1);
  return Math.max(0, Math.min(1, Number(value || 0) / safeTotal));
}

function numberFont(value, base, medium, small, tiny = small) {
  const length = formatNumber(value).length;
  if (length >= 9) return tiny;
  if (length >= 7) return small;
  if (length >= 6) return medium;
  return base;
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

async function collectStats(guild) {
  const members = await fetchFreshMembers(guild);
  const channels = await fetchFreshChannels(guild);

  let owner = null;
  try {
    owner = await guild.fetchOwner();
  } catch {
    owner = guild.ownerId ? guild.members.cache.get(guild.ownerId) : null;
  }

  const roles = guild.roles.cache;
  const emojis = guild.emojis.cache;
  const humans = members.filter((member) => !member.user.bot).size;
  const bots = members.filter((member) => member.user.bot).size;
  const voiceMembers = countHumansInVoiceRooms(channels, members);

  return {
    serverName: guild.name,
    serverId: guild.id,
    serverIcon: guild.iconURL({ extension: "png", size: 512 }),
    totalMembers: guild.memberCount || members.size,
    humans,
    bots,
    voiceMembers,
    totalChannels: channels.size,
    textChannels: channels.filter((channel) => channel.type === 0).size,
    voiceChannels: channels.filter((channel) => channel.type === 2).size,
    categories: channels.filter((channel) => channel.type === 4).size,
    roles: Math.max(roles.size - 1, 0),
    emojis: emojis.size,
    boostLevel: guild.premiumTier || 0,
    boostCount: guild.premiumSubscriptionCount || 0,
    ownerName:
      owner?.nickname ||
      owner?.displayName ||
      owner?.user?.globalName ||
      owner?.user?.username ||
      owner?.user?.tag ||
      "غير متاح",
    createdAt: guild.createdAt,
    generatedAt: new Date(),
  };
}

async function fetchFreshMembers(guild) {
  let members = guild.members.cache;
  try {
    members = await guild.members.fetch({ withPresences: false });
  } catch {
    try {
      members = await guild.members.fetch();
    } catch {
      members = guild.members.cache;
    }
  }
  return members || guild.members.cache;
}

async function fetchFreshChannels(guild) {
  let channels = guild.channels.cache;
  try {
    channels = await guild.channels.fetch();
  } catch {
    channels = guild.channels.cache;
  }
  return channels || guild.channels.cache;
}

function collectionValues(collection) {
  if (!collection) return [];
  if (typeof collection.values === "function") return Array.from(collection.values());
  return Array.isArray(collection) ? collection : [];
}

function isVoiceRoom(channel) {
  return VOICE_CHANNEL_TYPES.has(channel?.type);
}

function memberKey(member) {
  return member?.id || member?.user?.id || null;
}

function countHumansInVoiceRooms(channels, members) {
  const memberIds = new Set();
  for (const channel of collectionValues(channels)) {
    if (!isVoiceRoom(channel)) continue;
    for (const member of collectionValues(channel.members)) {
      if (member?.user?.bot) continue;
      const key = memberKey(member);
      if (key) memberIds.add(key);
    }
  }

  for (const member of collectionValues(members)) {
    if (member?.user?.bot) continue;
    const channelId = member?.voice?.channelId || member?.voice?.channel?.id;
    const channel = channels?.get?.(channelId) || member?.voice?.channel;
    if (!isVoiceRoom(channel)) continue;
    const key = memberKey(member);
    if (key) memberIds.add(key);
  }

  return memberIds.size;
}

async function memberFlowFor(guildId, auditLogs, now) {
  if (auditLogs?.memberFlowByDay) {
    try {
      return await auditLogs.memberFlowByDay(guildId, { days: FLOW_DAYS, now });
    } catch {
      return emptyMemberFlow(now);
    }
  }
  return emptyMemberFlow(now);
}

function emptyMemberFlow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return Array.from({ length: FLOW_DAYS }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(date.getUTCDate() - (FLOW_DAYS - 1 - index));
    return {
      date: date.toISOString().slice(0, 10),
      joined: 0,
      left: 0,
    };
  });
}

function flowDateLabel(date) {
  return String(date || "").slice(5);
}

async function renderStatsCard(guild, _client, options = {}) {
  const stats = await collectStats(guild);
  const memberFlow = await memberFlowFor(guild.id, options.auditLogs, stats.generatedAt);
  const serverIcon = await loadImageFromUrl(stats.serverIcon);
  return renderFullStatsCard(stats, memberFlow, serverIcon);
}

async function buildStatsCardPayload(guild, client, options = {}) {
  const image = await renderStatsCard(guild, client, options);
  const fileName = `server-stats-${guild.id}.png`;
  const container = new ContainerBuilder()
    .setAccentColor(0x9d581a)
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${fileName}`)
          .setDescription("Server stats card"),
      ),
    );

  return {
    allowedMentions: { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: fileName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

function renderFullStatsCard(stats, memberFlow, serverIcon) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  drawBackground(ctx);
  drawHeader(ctx, stats, serverIcon);
  drawMainStats(ctx, stats);
  drawMetricCard(
    ctx,
    454,
    214,
    236,
    132,
    "في الرومات",
    stats.voiceMembers,
    "أعضاء بدون بوتات",
    THEME.goldHi,
  );
  drawMetricCard(
    ctx,
    714,
    214,
    236,
    132,
    "الرومات",
    stats.totalChannels,
    `${formatNumber(stats.textChannels)} كتابي | ${formatNumber(stats.voiceChannels)} صوتي`,
    THEME.accent,
  );
  drawMetricCard(ctx, 454, 374, 236, 132, "الرتب", stats.roles, "رتبة", THEME.line);
  drawMetricCard(ctx, 714, 374, 236, 132, "الإيموجي", stats.emojis, "داخل السيرفر", "#C58C4A");
  drawBoostCard(ctx, stats);
  drawFlowChart(ctx, memberFlow, stats.generatedAt);

  if (typeof canvas.encode === "function") return canvas.encode("png");
  return canvas.toBuffer("image/png");
}

function setLatinFont(ctx, size, weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`;
}

function setArabicFont(ctx, size, weight = 700) {
  ctx.font = `${weight} ${size}px "TempVCPanelArabic", "Segoe UI", sans-serif`;
}

function setDisplayFont(ctx, value, size, weight = 700) {
  if (hasArabic(value)) setArabicFont(ctx, size, weight);
  else setLatinFont(ctx, size, weight);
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

function drawBackground(ctx) {
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, THEME.bg);
  bg.addColorStop(0.42, THEME.bg2);
  bg.addColorStop(1, "#2A1004");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  drawGlow(ctx, 170, 108, 190, "rgba(201,119,36,0.16)");
  drawGlow(ctx, 1100, 680, 250, "rgba(238,170,77,0.09)");
  ctx.strokeStyle = "rgba(238,170,77,0.18)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-80, 178);
  ctx.bezierCurveTo(180, 88, 318, 222, 546, 142);
  ctx.bezierCurveTo(766, 66, 928, 154, 1138, 98);
  ctx.bezierCurveTo(1238, 72, 1306, 56, 1390, 74);
  ctx.stroke();
  ctx.strokeStyle = "rgba(157,88,26,0.18)";
  ctx.beginPath();
  ctx.moveTo(-70, 610);
  ctx.bezierCurveTo(190, 500, 350, 668, 592, 560);
  ctx.bezierCurveTo(790, 472, 958, 548, 1190, 502);
  ctx.bezierCurveTo(1286, 484, 1348, 454, 1410, 468);
  ctx.stroke();
}

function drawGlow(ctx, x, y, r, color) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawPanel(ctx, x, y, w, h, r = 30) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 15;
  fillRoundRect(ctx, x, y, w, h, r, THEME.panel, THEME.stroke, 2);
  ctx.restore();
}

function drawGoldTop(ctx, x, y, w) {
  const line = ctx.createLinearGradient(x, y, x + w, y);
  line.addColorStop(0, THEME.accent);
  line.addColorStop(0.5, THEME.goldHi);
  line.addColorStop(1, THEME.line);
  fillRoundRect(ctx, x, y, w, 7, 4, line);
}

function drawHeader(ctx, stats, serverIcon) {
  drawPanel(ctx, 44, 42, 1192, 138, 30);
  drawGoldTop(ctx, 44, 42, 1192);

  ctx.save();
  ctx.translate(124, 111);
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.fillStyle = "#090806";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = THEME.goldHi;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.clip();
  if (serverIcon) {
    coverImage(ctx, serverIcon, -54, -54, 108, 108);
  } else {
    ctx.fillStyle = THEME.panel2;
    ctx.fillRect(-54, -54, 108, 108);
    setLatinFont(ctx, 58, "bold");
    ctx.fillStyle = THEME.goldHi;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      String(stats.serverName || "?")
        .trim()
        .charAt(0)
        .toUpperCase() || "?",
      0,
      4,
    );
  }
  ctx.restore();

  ctx.fillStyle = THEME.goldHi;
  setLatinFont(ctx, 21, "bold");
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("SERVER CARD", 212, 86);

  setDisplayFont(ctx, stats.serverName, stats.serverName.length > 21 ? 39 : 46, 700);
  ctx.fillStyle = THEME.text;
  ctx.fillText(truncate(ctx, stats.serverName, 630), 212, 130);
  setLatinFont(ctx, 22, 500);
  ctx.fillStyle = THEME.muted;
  ctx.fillText(`ID ${stats.serverId}`, 214, 160);

  fillRoundRect(ctx, 884, 73, 300, 78, 22, THEME.panel2, THEME.stroke, 2);
  setArabicFont(ctx, 20, 800);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText("المالك", 1162, 101);
  setDisplayFont(ctx, stats.ownerName, 26, 700);
  ctx.fillStyle = THEME.text;
  ctx.fillText(truncate(ctx, stats.ownerName, 260), 1162, 134);
}

function coverImage(ctx, image, x, y, w, h) {
  const scale = Math.max(w / image.width, h / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, x + (w - width) / 2, y + (h - height) / 2, width, height);
}

function drawMainStats(ctx, stats) {
  drawPanel(ctx, 44, 214, 378, 292, 30);
  setArabicFont(ctx, 27, 900);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText("الأعضاء", 384, 262);

  setLatinFont(ctx, numberFont(stats.totalMembers, 82, 66, 58, 52), 700);
  ctx.fillStyle = THEME.text;
  ctx.fillText(formatNumber(stats.totalMembers), 384, 332);

  setArabicFont(ctx, 20, 800);
  ctx.fillStyle = THEME.muted;
  ctx.fillText(`${formatNumber(stats.humans)} شخص`, 384, 384);
  ctx.fillText(`${formatNumber(stats.bots)} بوت`, 384, 414);
  ctx.fillStyle = THEME.dim;
  ctx.fillText(`تأسس ${formatDate(stats.createdAt)}`, 384, 462);

  const ratio = safeRatio(stats.humans, stats.totalMembers);
  const cx = 128;
  const cy = 395;
  const r = 58;
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#21150B";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  const ring = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  ring.addColorStop(0, THEME.accent);
  ring.addColorStop(0.55, THEME.goldHi);
  ring.addColorStop(1, THEME.line);
  ctx.strokeStyle = ring;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
  ctx.stroke();
  ctx.lineCap = "butt";
  setLatinFont(ctx, 27, "bold");
  ctx.fillStyle = THEME.text;
  ctx.textAlign = "center";
  ctx.fillText(`${Math.round(ratio * 100)}%`, cx, cy - 6);
  setArabicFont(ctx, 17, 800);
  ctx.fillStyle = THEME.muted;
  ctx.fillText("بشر", cx, cy + 24);
}

function drawMetricCard(ctx, x, y, w, h, label, value, detail, accent) {
  drawPanel(ctx, x, y, w, h, 24);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x + 34, y + 34, 10, 0, Math.PI * 2);
  ctx.fill();
  setArabicFont(ctx, 23, 800);
  ctx.textAlign = "right";
  ctx.fillStyle = THEME.muted;
  ctx.fillText(label, x + w - 24, y + 42);
  setLatinFont(ctx, numberFont(value, 48, 43, 38, 34), 700);
  ctx.fillStyle = THEME.text;
  ctx.fillText(formatNumber(value), x + w - 24, y + 92);
  setArabicFont(ctx, 20, 700);
  ctx.fillStyle = THEME.muted;
  ctx.fillText(detail, x + w - 24, y + 118);
}

function drawBoostCard(ctx, stats) {
  drawPanel(ctx, 982, 214, 254, 292, 30);
  setArabicFont(ctx, 26, 900);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText("البوستات", 1198, 262);
  setLatinFont(ctx, numberFont(stats.boostCount, 74, 66, 58, 52), 700);
  ctx.fillStyle = THEME.text;
  ctx.fillText(formatNumber(stats.boostCount), 1198, 335);
  setLatinFont(ctx, 25, 700);
  ctx.fillStyle = THEME.goldHi;
  ctx.fillText(`Level ${stats.boostLevel}`, 1198, 371);
  fillRoundRect(ctx, 1024, 410, 166, 14, 7, "#1B120B");
  const fill = ctx.createLinearGradient(1024, 410, 1190, 410);
  fill.addColorStop(0, THEME.accent);
  fill.addColorStop(0.52, THEME.goldHi);
  fill.addColorStop(1, THEME.line);
  fillRoundRect(ctx, 1024, 410, Math.round(166 * safeRatio(stats.boostLevel, 3)), 14, 7, fill);
  setArabicFont(ctx, 22, 800);
  ctx.fillStyle = THEME.muted;
  ctx.fillText(`العمر ${formatAge(stats.createdAt, stats.generatedAt)}`, 1198, 464);
}

function drawFlowChart(ctx, flow, generatedAt) {
  drawPanel(ctx, 44, 542, 1192, 310, 30);
  setArabicFont(ctx, 30, 900);
  ctx.fillStyle = THEME.text;
  ctx.textAlign = "right";
  ctx.fillText("دخول وخروج الأعضاء", 1198, 586);
  setArabicFont(ctx, 20, 800);
  ctx.fillStyle = THEME.muted;
  ctx.fillText("آخر 7 أيام", 1198, 617);

  ctx.fillStyle = THEME.joined;
  ctx.beginPath();
  ctx.arc(112, 584, 7, 0, Math.PI * 2);
  ctx.fill();
  setArabicFont(ctx, 19, 800);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "left";
  ctx.fillText("دخلوا", 128, 591);
  ctx.fillStyle = THEME.left;
  ctx.beginPath();
  ctx.arc(204, 584, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = THEME.muted;
  ctx.fillText("خرجوا", 220, 591);

  const maxValue = Math.max(...flow.flatMap((day) => [day.joined, day.left]), 1);
  const x = 88;
  const w = 1104;
  const baseline = 774;
  const chartTop = 632;
  const barMaxHeight = baseline - chartTop;
  const groupWidth = w / FLOW_DAYS;
  const barWidth = 34;
  const barGap = 8;

  ctx.strokeStyle = "#2A1A0D";
  ctx.lineWidth = 1;
  for (const ratio of [0.25, 0.5, 0.75, 1]) {
    const y = baseline - barMaxHeight * ratio;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.stroke();
  }
  ctx.strokeStyle = THEME.stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, baseline);
  ctx.lineTo(x + w, baseline);
  ctx.stroke();

  flow.forEach((day, index) => {
    const center = x + groupWidth * index + groupWidth / 2;
    const joinedHeight = Math.max(8, Math.round((day.joined / maxValue) * barMaxHeight));
    const leftHeight = Math.max(8, Math.round((day.left / maxValue) * barMaxHeight));
    const joinedX = center - barWidth - barGap / 2;
    const leftX = center + barGap / 2;
    const joinedY = baseline - joinedHeight;
    const leftY = baseline - leftHeight;
    fillRoundRect(ctx, joinedX, joinedY, barWidth, joinedHeight, 8, THEME.joined);
    fillRoundRect(ctx, leftX, leftY, barWidth, leftHeight, 8, THEME.left);
    setLatinFont(ctx, maxValue >= 1_000 ? 15 : 17, 700);
    ctx.fillStyle = THEME.text;
    ctx.textAlign = "center";
    ctx.fillText(
      shortNumber(day.joined),
      joinedX + barWidth / 2,
      joinedY + Math.min(28, joinedHeight - 4),
    );
    ctx.fillText(shortNumber(day.left), leftX + barWidth / 2, leftY + Math.min(28, leftHeight - 4));
    setLatinFont(ctx, 18, 700);
    ctx.fillStyle = THEME.dim;
    ctx.fillText(flowDateLabel(day.date), center, baseline + 26);
  });

  setArabicFont(ctx, 20, 800);
  ctx.fillStyle = THEME.dim;
  ctx.textAlign = "left";
  ctx.fillText(`آخر تحديث: ${formatDate(generatedAt)}`, 88, 828);
}

module.exports = { buildStatsCardPayload, renderStatsCard };
