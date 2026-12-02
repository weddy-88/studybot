"use strict";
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

// ─── Constants ─────────────────────────────────────────────────────────────────
const CANVAS_W = 1280;
const CANVAS_H = 460;

GlobalFonts.registerFromPath(
  path.resolve(__dirname, "../../../assets/fonts/Cairo.ttf"),
  "OwnershipArabic",
);

const T = Object.freeze({
  bg: "#070504",
  bg2: "#140904",
  panel: "#0D0B08",
  stroke: "#74461D",
  goldHi: "#FACC69",
  goldLo: "#C97724",
  line: "#9D581A",
  text: "#F4F7FB",
  muted: "#B99A73",
  dim: "#6C5233",
  green: "#17B86A",
  blue: "#5865F2",
});

const TYPE_META = Object.freeze({
  PREMIUM: { accentColor: 0xf1c40f, chipHex: "#FACC69", label: "Premium Role" },
  PRIVATE: { accentColor: 0x5865f2, chipHex: "#5865F2", label: "Private Role" },
});

const BOOSTER_LOST_META = Object.freeze({
  booster_lost: { accentColor: 0xed4245, chipHex: "#ED4245", label: "فاقد البوست" },
  extended: { accentColor: 0xfaa61a, chipHex: "#FAA61A", label: "تم التزويد" },
  deleted: { accentColor: 0x7b2cbf, chipHex: "#7B2CBF", label: "تم الحذف" },
});

// ─── Helpers for safe role properties ───────────────────────────────────────
function resolveRoleCreatedAt(role) {
  if (role?.createdAt && !isNaN(new Date(role.createdAt).getTime())) {
    return new Date(role.createdAt);
  }
  if (role?.createdTimestamp && !isNaN(new Date(role.createdTimestamp).getTime())) {
    return new Date(role.createdTimestamp);
  }
  if (role?.id && /^\d{17,20}$/.test(String(role.id))) {
    const timestamp = Number(BigInt(role.id) >> 22n) + 1420070400000;
    return new Date(timestamp);
  }
  return new Date();
}

function resolveRoleHexColor(role, defaultColor = T.goldHi) {
  if (role?.hexColor && role.hexColor !== "#000000") return role.hexColor;
  if (typeof role?.color === "number" && role.color > 0) {
    return `#${role.color.toString(16).padStart(6, "0")}`;
  }
  return defaultColor;
}

// ─── Text content builder ─────────────────────────────────────────────────────
function ownershipText(record, role) {
  const createdDate = resolveRoleCreatedAt(role);
  const createdUnix = Math.floor(createdDate.getTime() / 1000);
  const typeStr = record.type === "PRIVATE" ? "Private Role" : "Premium Role";
  return [
    `### 👑 Role ownership registered`,
    `> **الرول:** <@&${record.roleId}>`,
    `> **النوع:** \`${typeStr}\``,
    `> **المالك:** <@${record.userId}> | ID: \`${record.userId}\``,
    `> **بواسطة:** <@${record.assignedById}>`,
    `> **تاريخ إنشاء الرول:** <t:${createdUnix}:F>`,
  ].join("\n");
}

// ─── Payload builder ──────────────────────────────────────────────────────────
async function buildOwnershipPayload(record, user, guild, role) {
  const meta = TYPE_META[record.type] ?? TYPE_META.PREMIUM;
  const imageName = `ownership-${record.roleId}.png`;

  const [serverIcon, avatar] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
  ]);
  const image = await renderOwnershipCard({ avatar, guild, record, serverIcon, role, user });

  const text = ownershipText(record, role);

  const container = new ContainerBuilder()
    .setAccentColor(meta.accentColor)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${imageName}`)
          .setDescription("Role ownership card"),
      ),
    );

  return {
    allowedMentions: { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

// ─── Canvas rendering ──────────────────────────────────────────────────────────
async function renderOwnershipCard({
  avatar,
  guild,
  record,
  serverIcon,
  role,
  user,
  members = [],
}) {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  _drawBg(ctx);
  _drawHeader(ctx, guild, serverIcon, record.type);
  _drawContent(ctx, record, avatar, role, guild, user, members);

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

function _drawBg(ctx) {
  const g = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  g.addColorStop(0, T.bg);
  g.addColorStop(0.42, T.bg2);
  g.addColorStop(1, "#2A1004");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  _glow(ctx, 180, 110, 200, "rgba(201,119,36,0.14)");
  _glow(ctx, 1080, 350, 230, "rgba(238,170,77,0.08)");
  ctx.strokeStyle = "rgba(238,170,77,0.12)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-80, 160);
  ctx.bezierCurveTo(280, 80, 480, 200, 680, 130);
  ctx.bezierCurveTo(860, 66, 1000, 140, 1200, 90);
  ctx.stroke();
}

function _drawHeader(ctx, guild, serverIcon, type) {
  const meta = TYPE_META[type] ?? TYPE_META.PREMIUM;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  ctx.restore();
  const goldG = ctx.createLinearGradient(44, 28, CANVAS_W - 44, 28);
  goldG.addColorStop(0, T.goldLo);
  goldG.addColorStop(0.5, T.goldHi);
  goldG.addColorStop(1, T.line);
  _rr(ctx, 44, 28, CANVAS_W - 88, 6, 3, goldG);
  _circleImg(ctx, serverIcon, 120, 86, 42, guild.name);
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("ROLE OWNERSHIP", 186, 60);
  const gn = guild.name ?? "Server";
  _setFont(ctx, gn, gn.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, gn, 650), 186, 104);
  const cw = 210;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", meta.chipHex, 2);
  _setFont(ctx, meta.label, 20, 900);
  ctx.fillStyle = meta.chipHex;
  ctx.textAlign = "center";
  ctx.fillText(meta.label, cx2 + cw / 2, 80);
}

function _drawContent(ctx, record, avatar, role, guild, user, members = []) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
  ctx.restore();

  // Colors
  const rColor = resolveRoleHexColor(role, T.goldHi);
  const rLight = _darkenColor(rColor, -30);

  // Gradient border for avatar circle outline
  const borderGrad = ctx.createLinearGradient(184 - 88, 303, 184 + 88, 303);
  borderGrad.addColorStop(0, rColor);
  borderGrad.addColorStop(1, rLight);

  // Avatar
  _circleImg(ctx, avatar, 184, 303, 88, record.userId, borderGrad);

  // Left info
  const LX = 308;
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`ID: ${record.userId}`, LX, 208);

  _rr(
    ctx,
    LX,
    218,
    186,
    36,
    18,
    "rgba(238,170,77,0.10)",
    record.type === "PRIVATE" ? T.blue : T.goldHi,
    1.5,
  );
  _setFont(ctx, record.type === "PRIVATE" ? "Private" : "Premium", 19, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "center";
  ctx.fillText(record.type === "PRIVATE" ? "Private" : "Premium", LX + 93, 243);

  const member = guild?.members?.cache?.get(record.userId);
  const cleanName = getCleanMemberName(user, member);

  _setFont(ctx, "المسجل له:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("المسجل له:", LX, 282);

  _setFont(ctx, cleanName, 17, 700);
  const nameW = ctx.measureText(cleanName).width;
  const nameGrad = ctx.createLinearGradient(LX + 100, 282, LX + 100 + nameW, 282);
  nameGrad.addColorStop(0, rColor);
  nameGrad.addColorStop(1, rLight);
  ctx.fillStyle = nameGrad;
  ctx.fillText(_trunc(ctx, cleanName, 270), LX + 100, 282);

  _setFont(ctx, "بواسطة:", 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("بواسطة:", LX, 312);
  ctx.font = '500 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.fillText(record.assignedById, LX + 72, 312);

  // Right column: role details
  const RX = CANVAS_W - 68;
  _setFont(ctx, "الرول المسجل:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("الرول المسجل:", RX, 208);

  const roleName = normalizeDecoratedText(role.name ?? "غير معروف");
  _setFont(ctx, roleName, 22, 800);
  const roleNameW = ctx.measureText(roleName).width;
  const roleNameGrad = ctx.createLinearGradient(RX - roleNameW, 246, RX, 246);
  roleNameGrad.addColorStop(0, rColor);
  roleNameGrad.addColorStop(1, rLight);
  ctx.fillStyle = roleNameGrad;
  ctx.textAlign = "right";
  ctx.fillText(_trunc(ctx, roleName, 460), RX, 246);

  _setFont(ctx, `تاريخ إنشاء الرول:`, 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText(`تاريخ إنشاء الرول:`, RX, 286);

  const dateStr = _fmtDate(resolveRoleCreatedAt(role));
  _setFont(ctx, dateStr, 17, 700);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText(dateStr, RX, 316);

  _setFont(ctx, "✓ تم التسجيل بنجاح", 18, 800);
  ctx.fillStyle = T.green;
  ctx.textAlign = "right";
  ctx.fillText("✓ تم التسجيل بنجاح", RX, 356);

  if (members && members.length > 0) {
    _setFont(ctx, "الأعضاء في الرول:", 16, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "left";
    ctx.fillText("الأعضاء في الرول:", LX, 342);

    let currentY = 368;
    const maxDraw = 3;
    for (let i = 0; i < Math.min(members.length, maxDraw); i++) {
      const m = members[i];
      const mClean = getCleanMemberName(m.user, m);

      _setFont(ctx, `- ${mClean}`, 15, 600);
      const nameW = ctx.measureText(`- ${mClean}`).width;
      const nameGrad = ctx.createLinearGradient(LX, currentY, LX + nameW, currentY);
      nameGrad.addColorStop(0, rColor);
      nameGrad.addColorStop(1, rLight);

      ctx.fillStyle = nameGrad;
      ctx.textAlign = "left";
      ctx.fillText(_trunc(ctx, `- ${mClean}`, 270), LX, currentY);
      currentY += 22;
    }
    if (members.length > maxDraw) {
      _setFont(ctx, `و ${members.length - maxDraw} آخرين...`, 14, 500);
      ctx.fillStyle = T.dim;
      ctx.textAlign = "left";
      ctx.fillText(`و ${members.length - maxDraw} آخرين...`, LX, currentY);
    }
  }
}

// ─── Canvas helpers ────────────────────────────────────────────────────────────
function _glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function _rr(ctx, x, y, w, h, r, fill, stroke = null, lw = 1.5) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function _circleImg(ctx, img, cx, cy, r, fallback, strokeColor = null) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#090806";
  ctx.fill();
  ctx.lineWidth = Math.max(3, Math.floor(r / 14));
  ctx.strokeStyle = strokeColor || T.goldHi;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    const d = (r - 7) * 2;
    const scale = Math.max(d / img.width, d / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    ctx.drawImage(img, cx - r + 7 + (d - iw) / 2, cy - r + 7 + (d - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = "#12100D";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.font = `900 ${Math.floor(r * 0.85)}px "Segoe UI"`;
    ctx.fillStyle = T.goldHi;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      String(fallback ?? "?")
        .charAt(0)
        .toUpperCase(),
      cx,
      cy,
    );
  }
  ctx.restore();
}

function _setFont(ctx, text, size, weight = 700) {
  const hasAr = /[\u0600-\u06FF]/.test(String(text ?? ""));
  ctx.font = hasAr
    ? `${weight} ${size}px "OwnershipArabic", "Segoe UI", sans-serif`
    : `${weight} ${size}px "Segoe UI", sans-serif`;
}

function _trunc(ctx, text, maxW) {
  const t = String(text ?? "");
  if (ctx.measureText(t).width <= maxW) return t;
  let lo = 0,
    hi = t.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${t.slice(0, mid)}...`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return `${t.slice(0, lo)}...`;
}

function _fmtDate(date) {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) return "غير معروف";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

const imageCache = new Map();

async function loadImageFromUrl(url) {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached && Date.now() - cached.timestamp < 300000) {
    try {
      return await loadImage(cached.buffer);
    } catch {
      imageCache.delete(url);
    }
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    imageCache.set(url, { buffer, timestamp: Date.now() });
    if (imageCache.size > 150) {
      const oldest = imageCache.keys().next().value;
      imageCache.delete(oldest);
    }
    return await loadImage(buffer);
  } catch {
    return null;
  }
}

function userAvatarUrl(user, size = 256) {
  if (!user) return null;
  if (typeof user.displayAvatarURL === "function")
    return user.displayAvatarURL({ extension: "png", size });
  if (typeof user.avatarURL === "function") return user.avatarURL({ extension: "png", size });
  return null;
}

function boosterLostActionRow(recordId, { disabled = false } = {}) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`community:booster_lost:extend_modal:${recordId}`)
      .setLabel("تزويد المدة")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(`community:booster_lost:delete:${recordId}`)
      .setLabel("مسح الرول")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled),
  );
}

function boosterLostText(
  record,
  role,
  state,
  { approvalCount = 0, extensionDays = 0, extensionReason = null } = {},
) {
  const typeStr = record.type === "PRIVATE" ? "Private Role" : "Premium Role";
  const lines = [
    `### ⚠️ Private role booster removed`,
    `> **العضو:** <@${record.userId}> | ID: \`${record.userId}\``,
    `> **الرول:** <@&${record.roleId}>`,
    `> **النوع:** \`${typeStr}\``,
  ];

  if (state === "booster_lost") {
    lines.push(`> **الحالة:** فاقد البوست ❌`);
    lines.push(`> **موافقات مسح الرول:** \`${approvalCount}/1\``);
  } else if (state === "extended") {
    lines.push(`> **الحالة:** تم تزويد المدة لـ \`${extensionDays} يوم\` ✅`);
    if (record.extendedById) {
      lines.push(`> **بواسطة:** <@${record.extendedById}>`);
    }
    if (extensionReason) lines.push(`> **السبب:** ${extensionReason}`);
    if (record.dueAt) {
      const unix = Math.floor(new Date(record.dueAt).getTime() / 1000);
      lines.push(`> **معاد انتهاء الصلاحية الجديد:** <t:${unix}:F>`);
    }
  } else if (state === "deleted") {
    lines.push(`> **الحالة:** تم مسح الرول بنجاح 🗑️`);
  }

  return lines.join("\n");
}

async function buildBoosterLostPayload(
  record,
  user,
  guild,
  role,
  state = "booster_lost",
  { approvalCount = 0, extensionDays = 0, extensionReason = null, disabled = false } = {},
) {
  const meta = BOOSTER_LOST_META[state] ?? BOOSTER_LOST_META.booster_lost;
  const imageName = `boosterlost-${record.id}.png`;
  const isDone = state === "extended" || state === "deleted";

  const [serverIcon, avatar] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
  ]);
  const image = await renderBoosterLostCard({
    avatar,
    guild,
    record,
    serverIcon,
    role,
    state,
    approvalCount,
  });

  const text = boosterLostText(record, role, state, {
    approvalCount,
    extensionDays,
    extensionReason,
  });
  const actionRow = boosterLostActionRow(record.id, { disabled: isDone || disabled });

  const container = new ContainerBuilder()
    .setAccentColor(meta.accentColor)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${imageName}`)
          .setDescription("Booster removed card"),
      ),
    )
    .addActionRowComponents(actionRow);

  return {
    allowedMentions: { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

async function renderBoosterLostCard({
  avatar,
  guild,
  record,
  serverIcon,
  role,
  state,
  approvalCount,
}) {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  _drawBg(ctx);

  // Header
  const meta = BOOSTER_LOST_META[state] ?? BOOSTER_LOST_META.booster_lost;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  ctx.restore();
  const goldG = ctx.createLinearGradient(44, 28, CANVAS_W - 44, 28);
  goldG.addColorStop(0, T.goldLo);
  goldG.addColorStop(0.5, T.goldHi);
  goldG.addColorStop(1, T.line);
  _rr(ctx, 44, 28, CANVAS_W - 88, 6, 3, goldG);
  _circleImg(ctx, serverIcon, 120, 86, 42, guild.name);
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("BOOSTER REMOVED", 186, 60);
  const gn = guild.name ?? "Server";
  _setFont(ctx, gn, gn.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, gn, 650), 186, 104);
  const cw = 210;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", meta.chipHex, 2);
  _setFont(ctx, meta.label, 20, 900);
  ctx.fillStyle = meta.chipHex;
  ctx.textAlign = "center";
  ctx.fillText(meta.label, cx2 + cw / 2, 80);

  // Content Panel
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
  ctx.restore();

  // Avatar
  _circleImg(ctx, avatar, 184, 303, 88, record.userId);

  // Left info
  const LX = 308;
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`ID: ${record.userId}`, LX, 208);

  _rr(ctx, LX, 218, 186, 36, 18, "rgba(238,170,77,0.10)", meta.chipHex, 1.5);
  _setFont(ctx, "Expired Boost", 19, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "center";
  ctx.fillText("Expired Boost", LX + 93, 243);

  _setFont(ctx, "المسجل له:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("المسجل له:", LX, 282);
  ctx.font = '700 17px "Segoe UI", sans-serif';
  ctx.fillStyle = T.text;
  ctx.fillText(`<@${record.userId}>`, LX + 100, 282);

  _setFont(ctx, "تاريخ انتهاء البوست:", 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("تاريخ انتهاء البوست:", LX, 312);
  ctx.font = '700 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.text;
  ctx.fillText(_fmtDate(new Date()), LX + 138, 312);

  // Right column
  const RX = CANVAS_W - 68;
  _setFont(ctx, "الرول البرايفت:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("الرول البرايفت:", RX, 208);

  const roleName = role.name ?? "غير معروف";
  _setFont(ctx, roleName, 22, 800);
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "right";
  ctx.fillText(_trunc(ctx, roleName, 460), RX, 246);

  if (state === "booster_lost") {
    _setFont(ctx, "موافقات مسح الرول:", 16, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "right";
    ctx.fillText("موافقات مسح الرول:", RX, 286);

    _setFont(ctx, `${approvalCount}/1`, 20, 800);
    ctx.fillStyle = "#ED4245";
    ctx.textAlign = "right";
    ctx.fillText(`${approvalCount}/1`, RX, 316);
  } else if (state === "extended") {
    _setFont(ctx, "✓ تم التزويد بنجاح", 18, 800);
    ctx.fillStyle = T.green;
    ctx.textAlign = "right";
    ctx.fillText("✓ تم التزويد بنجاح", RX, 286);
  } else if (state === "deleted") {
    _setFont(ctx, "✗ تم مسح الرول", 18, 800);
    ctx.fillStyle = "#ED4245";
    ctx.textAlign = "right";
    ctx.fillText("✗ تم مسح الرول", RX, 286);
  }

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

function conflictActionRow(oldRoleId, newRoleId, _userId, _newType) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "ownership_conflict",
          action: "delete_old",
          payload: `${oldRoleId}:${newRoleId}`,
        }),
      )
      .setLabel("حذف الرول القديم")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "ownership_conflict",
          action: "transfer",
          payload: `${oldRoleId}:${newRoleId}`,
        }),
      )
      .setLabel("نقل الملكية")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "ownership_conflict",
          action: "delete_new",
          payload: newRoleId,
        }),
      )
      .setLabel("حذف الرول الجديد")
      .setStyle(ButtonStyle.Danger),
  );
}

function conflictText(oldRole, newRole, user) {
  return [
    `### ⚠️ تعارض في ملكية الرول`,
    `العضو <@${user.id}> لديه رول مسجل بالفعل من نفس النوع.`,
    `> **الرول القديم:** <@&${oldRole.id}>`,
    `> **الرول الجديد:** <@&${newRole.id}>`,
    `اختر من الأزرار بالأسفل لحذف الرول القديم وتثبيت الجديد، أو نقل الملكية للرول الجديد دون حذف الرول القديم، أو إلغاء العملية وحذف الجديد.`,
  ].join("\n");
}

async function buildOwnershipConflictPayload(oldRole, newRole, user, guild, newType) {
  const imageName = `conflict-${newRole?.id ?? "unknown"}.png`;

  // Ensure we have safe role objects even if one is missing from cache
  const safeOldRole = oldRole ?? { id: "0", name: "رول غير معروف", hexColor: "#FF007F" };
  const safeNewRole = newRole ?? { id: "0", name: "رول جديد", hexColor: "#00F2FE" };

  const [serverIcon, avatar] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
  ]);
  const image = await renderOwnershipConflictCard({
    avatar,
    guild,
    oldRole: safeOldRole,
    newRole: safeNewRole,
    serverIcon,
    user,
  });

  const text = conflictText(safeOldRole, safeNewRole, user);
  const actionRow = conflictActionRow(safeOldRole.id, safeNewRole.id, user.id, newType);

  const container = new ContainerBuilder()
    .setAccentColor(0xed4245)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${imageName}`)
          .setDescription("Role ownership conflict card"),
      ),
    )
    .addActionRowComponents(actionRow);

  return {
    allowedMentions: { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

async function renderOwnershipConflictCard({ avatar, guild, oldRole, newRole, serverIcon, user }) {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  _drawBg(ctx);

  // Header
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  ctx.restore();
  const goldG = ctx.createLinearGradient(44, 28, CANVAS_W - 44, 28);
  goldG.addColorStop(0, T.goldLo);
  goldG.addColorStop(0.5, T.goldHi);
  goldG.addColorStop(1, T.line);
  _rr(ctx, 44, 28, CANVAS_W - 88, 6, 3, goldG);
  _circleImg(ctx, serverIcon, 120, 86, 42, guild.name);
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("ROLE CONFLICT", 186, 60);
  const gn = guild.name ?? "Server";
  _setFont(ctx, gn, gn.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, gn, 650), 186, 104);
  const cw = 210;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", "#ED4245", 2);
  _setFont(ctx, "تعارض الملكية", 20, 900);
  ctx.fillStyle = "#ED4245";
  ctx.textAlign = "center";
  ctx.fillText("تعارض الملكية", cx2 + cw / 2, 80);

  // Content Panel
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
  ctx.restore();

  // Colors — guard against undefined roles
  const oldColor = oldRole?.hexColor ?? "#FF007F";
  const newColor = newRole?.hexColor ?? "#00F2FE";

  // Gradient border for avatar circle in the center
  const avatarGrad = ctx.createLinearGradient(CANVAS_W / 2 - 88, 303, CANVAS_W / 2 + 88, 303);
  avatarGrad.addColorStop(0, oldColor);
  avatarGrad.addColorStop(1, newColor);

  // User avatar placeholder in the center
  _circleImg(ctx, avatar, CANVAS_W / 2, 303, 88, "U", avatarGrad);

  // Resolve user display name
  const member = guild?.members?.cache?.get(user?.id);
  const cleanName = getCleanMemberName(user, member);

  _setFont(ctx, cleanName, 20, 800);
  ctx.textAlign = "center";
  const textW = ctx.measureText(cleanName).width;

  const textGrad = ctx.createLinearGradient(
    CANVAS_W / 2 - textW / 2,
    416,
    CANVAS_W / 2 + textW / 2,
    416,
  );
  textGrad.addColorStop(0, oldColor);
  textGrad.addColorStop(1, newColor);

  ctx.fillStyle = textGrad;
  ctx.fillText(_trunc(ctx, cleanName, 200), CANVAS_W / 2, 416);

  // --- Old Role (Left) ---
  const LX = 100;
  _drawIconPlaceholder(ctx, LX, 202, 32, oldColor);
  _setFont(ctx, "الرول القديم", 22, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("الرول القديم", LX + 42, 226);

  const oldRoleName = normalizeDecoratedText(oldRole?.name ?? "رول غير معروف");
  _setFont(ctx, oldRoleName, 18, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, oldRoleName, 250), LX, 268);

  // Gradient Box for Old Role
  const oldDark = _darkenColor(oldColor, 60);
  const oldGrad = ctx.createLinearGradient(LX, 290, LX + 200, 290);
  oldGrad.addColorStop(0, oldColor);
  oldGrad.addColorStop(1, oldDark);

  _rr(ctx, LX, 290, 200, 32, 8, oldGrad);
  _setFont(ctx, oldColor, 16, 700);
  ctx.fillStyle = T.dim;
  ctx.fillText(oldColor, LX, 350);

  // --- New Role (Right) ---
  const RX = CANVAS_W - 100;
  _drawIconPlaceholder(ctx, RX - 165, 202, 32, newColor);
  _setFont(ctx, "الرول الجديد", 22, 900);
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.fillText("الرول الجديد", RX - 123, 226);

  const newRoleName = normalizeDecoratedText(newRole?.name ?? "رول جديد");
  _setFont(ctx, newRoleName, 18, 700);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText(_trunc(ctx, newRoleName, 250), RX, 268);

  // Gradient Box for New Role
  const newDark = _darkenColor(newColor, 60);
  const newGrad = ctx.createLinearGradient(RX - 200, 290, RX, 290);
  newGrad.addColorStop(0, newDark);
  newGrad.addColorStop(1, newColor);

  _rr(ctx, RX - 200, 290, 200, 32, 8, newGrad);
  _setFont(ctx, newColor, 16, 700);
  ctx.fillStyle = T.dim;
  ctx.textAlign = "right";
  ctx.fillText(newColor, RX, 350);

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

function _drawIconPlaceholder(ctx, x, y, size, color) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + size / 2, y + size / 4);
  ctx.lineTo(x + size * 0.65, y + size * 0.4);
  ctx.lineTo(x + size * 0.9, y + size * 0.4);
  ctx.lineTo(x + size * 0.7, y + size * 0.6);
  ctx.lineTo(x + size * 0.8, y + size * 0.85);
  ctx.lineTo(x + size / 2, y + size * 0.7);
  ctx.lineTo(x + size * 0.2, y + size * 0.85);
  ctx.lineTo(x + size * 0.3, y + size * 0.6);
  ctx.lineTo(x + size * 0.1, y + size * 0.4);
  ctx.lineTo(x + size * 0.35, y + size * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function _darkenColor(hex, percent) {
  try {
    const num = parseInt(String(hex).replace("#", ""), 16),
      amt = Math.round(2.55 * percent),
      R = (num >> 16) - amt,
      G = ((num >> 8) & 0x00ff) - amt,
      B = (num & 0x0000ff) - amt;
    return (
      "#" +
      (
        0x1000000 +
        (R < 0 ? 0 : R > 255 ? 255 : R) * 0x10000 +
        (G < 0 ? 0 : G > 255 ? 255 : G) * 0x100 +
        (B < 0 ? 0 : B > 255 ? 255 : B)
      )
        .toString(16)
        .slice(1)
    );
  } catch {
    return "#120904";
  }
}

// ─── Lookup Payload Builders ───────────────────────────────────────────────────
async function buildLookupPayload(record, user, guild, role, members = []) {
  const imageName = `lookup-${role.id}.png`;
  const [serverIcon, avatar] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
  ]);

  let image;
  let text;
  let accentColor;

  const roleCreatedAt = resolveRoleCreatedAt(role);
  const createdUnix = Math.floor(roleCreatedAt.getTime() / 1000);

  if (!record) {
    // Unregistered Role
    image = await renderLookupUnregisteredCard({ guild, role, serverIcon });
    text = [
      `### ❌ الرول غير مسجل`,
      `الرول <@&${role.id}> غير مسجل كـ Premium أو Private Role في النظام.`,
      `> **الأعضاء الحاليين في الرول:** ${members.length > 0 ? members.map((m) => `<@${m.id}>`).join(" ") : "لا يوجد أعضاء حالياً"}`,
      `> **ID الرول:** \`${role.id}\``,
      `> **تاريخ الإنشاء:** <t:${createdUnix}:F>`,
    ].join("\n");
    accentColor = 0xed4245;
  } else {
    // Registered Role
    image = await renderOwnershipCard({ avatar, guild, record, serverIcon, role });
    const typeStr = record.type === "PRIVATE" ? "Private Role" : "Premium Role";
    const regUnix = Math.floor(new Date(record.createdAt).getTime() / 1000);

    const lines = [
      `### 👑 معلومات ملكية الرول`,
      `> **الرول:** <@&${record.roleId}>`,
      `> **النوع:** \`${typeStr}\``,
      `> **المالك:** <@${record.userId}>`,
      `> **بواسطة:** <@${record.assignedById}>`,
      `> **تاريخ الإنشاء:** <t:${createdUnix}:F>`,
      `> **تاريخ التسجيل:** <t:${regUnix}:F>`,
    ];
    if (record.dueAt) {
      const dueUnix = Math.floor(new Date(record.dueAt).getTime() / 1000);
      lines.push(`> **ينتهي في:** <t:${dueUnix}:F> | <t:${dueUnix}:R>`);
    }
    text = lines.join("\n");
    accentColor = record.type === "PRIVATE" ? 0x5865f2 : 0xf1c40f;
  }

  const container = new ContainerBuilder()
    .setAccentColor(accentColor)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${imageName}`)
          .setDescription("Role lookup card"),
      ),
    );

  if (record) {
    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "rolemember",
            action: "remove_prompt",
            payload: record.roleId,
          }),
        )
        .setLabel("إزالة الملكية")
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "rolemember",
            action: "transfer_prompt",
            payload: record.roleId,
          }),
        )
        .setLabel("نقل الملكية")
        .setStyle(ButtonStyle.Primary),
    );
    container.addActionRowComponents(actionRow);
  }

  return {
    allowedMentions: { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

async function renderLookupUnregisteredCard({ guild, role, serverIcon }) {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  _drawBg(ctx);

  // Header
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  ctx.restore();
  const goldG = ctx.createLinearGradient(44, 28, CANVAS_W - 44, 28);
  goldG.addColorStop(0, T.goldLo);
  goldG.addColorStop(0.5, T.goldHi);
  goldG.addColorStop(1, T.line);
  _rr(ctx, 44, 28, CANVAS_W - 88, 6, 3, goldG);
  _circleImg(ctx, serverIcon, 120, 86, 42, guild.name);
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("ROLE LOOKUP", 186, 60);
  const gn = guild.name ?? "Server";
  _setFont(ctx, gn, gn.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, gn, 650), 186, 104);
  const cw = 210;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", "#ED4245", 2);
  _setFont(ctx, "غير مسجل", 20, 900);
  ctx.fillStyle = "#ED4245";
  ctx.textAlign = "center";
  ctx.fillText("غير مسجل", cx2 + cw / 2, 80);

  // Content Panel
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
  ctx.restore();

  // Shield/Warning Icon in center
  _circleImg(ctx, null, 184, 303, 88, "✗");

  // Left column info
  const LX = 308;
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`ID: ${role.id}`, LX, 208);

  _rr(ctx, LX, 218, 186, 36, 18, "rgba(238,170,77,0.10)", "#ED4245", 1.5);
  _setFont(ctx, "Unregistered", 19, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "center";
  ctx.fillText("Unregistered", LX + 93, 243);

  _setFont(ctx, "تاريخ الإنشاء:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("تاريخ الإنشاء:", LX, 282);
  ctx.font = '700 17px "Segoe UI", sans-serif';
  ctx.fillStyle = T.text;
  ctx.fillText(_fmtDate(resolveRoleCreatedAt(role)), LX + 108, 282);

  // Right column info
  const RX = CANVAS_W - 68;
  _setFont(ctx, "الرول المستعلم:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("الرول المستعلم:", RX, 208);

  const roleName = normalizeDecoratedText(role.name ?? "غير معروف");
  _setFont(ctx, roleName, 22, 800);
  ctx.fillStyle = resolveRoleHexColor(role, T.goldHi);
  ctx.textAlign = "right";
  ctx.fillText(_trunc(ctx, roleName, 460), RX, 246);

  _setFont(ctx, "الرول غير مسجل في النظام ✗", 18, 800);
  ctx.fillStyle = "#ED4245";
  ctx.textAlign = "right";
  ctx.fillText("الرول غير مسجل في النظام ✗", RX, 296);

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

function getCleanMemberName(user, member = null) {
  const displayName = member?.displayName ?? user?.globalName ?? user?.username ?? "Unknown";
  const cleanRegex =
    /^[\u0020-\u007F\u0600-\u06FF\u00A0-\u00FF\s0-9.,!@#$%^&*()_\-+={}[\];:'",<>/?\\|`~]*$/;
  if (!cleanRegex.test(displayName)) {
    return user?.username ?? displayName;
  }
  return displayName;
}

function normalizeDecoratedText(str) {
  if (!str) return "";
  let result = "";
  for (const char of str) {
    const cp = char.codePointAt(0);
    if (cp >= 0x1d400 && cp <= 0x1d7ff) {
      let found = false;
      const blocks = [
        { start: 0x1d400, asciiStart: 65 },
        { start: 0x1d41a, asciiStart: 97 },
        { start: 0x1d434, asciiStart: 65 },
        { start: 0x1d44e, asciiStart: 97 },
        { start: 0x1d468, asciiStart: 65 },
        { start: 0x1d482, asciiStart: 97 },
        { start: 0x1d49c, asciiStart: 65 },
        { start: 0x1d4b6, asciiStart: 97 },
        { start: 0x1d4d0, asciiStart: 65 },
        { start: 0x1d4ea, asciiStart: 97 },
        { start: 0x1d504, asciiStart: 65 },
        { start: 0x1d51e, asciiStart: 97 },
        { start: 0x1d538, asciiStart: 65 },
        { start: 0x1d552, asciiStart: 97 },
        { start: 0x1d56c, asciiStart: 65 },
        { start: 0x1d586, asciiStart: 97 },
        { start: 0x1d5a0, asciiStart: 65 },
        { start: 0x1d5ba, asciiStart: 97 },
        { start: 0x1d5d4, asciiStart: 65 },
        { start: 0x1d5ee, asciiStart: 97 },
        { start: 0x1d608, asciiStart: 65 },
        { start: 0x1d622, asciiStart: 97 },
        { start: 0x1d63c, asciiStart: 65 },
        { start: 0x1d656, asciiStart: 97 },
        { start: 0x1d670, asciiStart: 65 },
        { start: 0x1d68a, asciiStart: 97 },
      ];
      for (const block of blocks) {
        if (cp >= block.start && cp < block.start + 26) {
          result += String.fromCharCode(block.asciiStart + (cp - block.start));
          found = true;
          break;
        }
      }
      if (!found) result += char;
    } else {
      result += char;
    }
  }
  return result;
}

function buildPrivateRoleBoosterConfirmationPayload({ guild, role, targetUser }) {
  const roleName = role?.name ?? "الرول المحدد";
  const roleId = role?.id ?? "0";
  const targetId = targetUser?.id ?? "0";

  const actionRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "private_role",
          action: "confirm",
          payload: `${roleId}:${targetId}`,
        }),
      )
      .setLabel("تأكيد الإضافة")
      .setStyle(ButtonStyle.Success)
      .setEmoji("✅"),
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "private_role",
          action: "cancel",
          payload: `${roleId}:${targetId}`,
        }),
      )
      .setLabel("إلغاء العملية")
      .setStyle(ButtonStyle.Danger)
      .setEmoji("❌"),
  );

  const text = [
    `### ⚠️ تأكيد تسجيل رول خاص (Private Role)`,
    `> **العضو المستهدف:** <@${targetId}> (\`${targetId}\`)`,
    `> **الرول المطلوب:** <@&${roleId}> (\`${roleName}\`)`,
    `> **تنبيه:** ⚠️ هذا العضو **ليس مفعلاً لديه اشتراك البوست (Server Boost)** في السيرفر حالياً.`,
    ``,
    `هل أنت متأكد من رغبتك في إضافة هذا العضو وتسجيله في الرول الخاص (Private Role)؟`,
  ].join("\n");

  const container = new ContainerBuilder()
    .setAccentColor(0xfaa61a)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addActionRowComponents(actionRow);

  return {
    allowedMentions: { parse: [] },
    components: [container],
    flags: MessageFlags.IsComponentsV2,
  };
}

module.exports = {
  buildOwnershipPayload,
  buildBoosterLostPayload,
  buildOwnershipConflictPayload,
  buildLookupPayload,
  buildPrivateRoleBoosterConfirmationPayload,
};
