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

const CANVAS_W = 1280;
const CANVAS_H = 460;

GlobalFonts.registerFromPath(
  path.resolve(__dirname, "../../../assets/fonts/Cairo.ttf"),
  "BlacklistArabic",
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
  red: "#DA373C",
});

function getBlacklistMeta(status) {
  if (status === "ACTIVE") {
    return { accentColor: 0xed4245, chipHex: "#DA373C", label: "بلاك ليست نشط" };
  }
  return { accentColor: 0x57f287, chipHex: "#17B86A", label: "منتهي" };
}

function blacklistText(record, state, _guild = null) {
  const typeLabels = {
    images: "بلاك ليست صور",
    links: "بلاك ليست لينكات",
    both: "بلاك ليست صور ولينكات",
    teacher: "بلاك ليست معلم",
  };
  const typeStr = typeLabels[record.type] ?? record.type;

  const isPerm = record.isPermanent || new Date(record.dueAt).getFullYear() > 5000;
  const dueUnix = Math.floor(new Date(record.dueAt).getTime() / 1000);
  const statusStr = state === "ACTIVE" ? "نشط ❌" : "منتهي ✅";

  const lines = [
    `### 🚫 ${state === "ACTIVE" ? "تسجيل بلاك ليست جديد" : "انتهاء مدة البلاك ليست"}`,
    `> **العضو:** <@${record.userId}>`,
    `> **User ID:** \`${record.userId}\``,
    `> **النوع:** \`${typeStr}\``,
    `> **المدة:** \`${record.durationText}\``,
    `> **الحالة:** ${statusStr}`,
  ];

  if (state === "ACTIVE") {
    if (isPerm) {
      lines.push(`> **تاريخ الانتهاء:** \`دائم\``);
    } else {
      lines.push(`> **تاريخ الانتهاء:** <t:${dueUnix}:F> | <t:${dueUnix}:R>`);
    }
  } else {
    if (isPerm) {
      lines.push(`> **انتهى بتاريخ:** \`دائم\``);
    } else {
      lines.push(`> **انتهى بتاريخ:** <t:${dueUnix}:F>`);
    }
  }

  if (record.reason) {
    lines.push(`> **السبب:** ${record.reason}`);
  }

  const proofUrlsArr = record.proofUrls ?? [];
  if (proofUrlsArr.length === 1) {
    lines.push(`> **الدليل:** [رابط الدليل](${proofUrlsArr[0]})`);
  } else if (proofUrlsArr.length > 1) {
    lines.push(`> **الأدلة:** ${proofUrlsArr.map((u, i) => `[دليل ${i + 1}](${u})`).join(" • ")}`);
  }

  lines.push(`> **بواسطة:** <@${record.requestedById}>`);

  if (state === "ACTIVE") {
    const approvals = record.removeApprovals ?? [];
    if (approvals.length > 0) {
      lines.push(`> **موافقات إزالة البلاك ليست:** \`${approvals.length}/3\``);
    }
  }

  return lines.join("\n");
}

async function buildBlacklistPayload(record, user, guild, state) {
  const meta = getBlacklistMeta(state);
  const imageName = `blacklist-${record.id}.png`;

  const proofUrls = record.proofUrls ?? [];
  const [serverIcon, avatar, ...proofImgs] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
    ...proofUrls.slice(0, 9).map((u) => loadImageFromUrl(u)),
  ]);

  const image = await renderBlacklistCard({ avatar, guild, record, serverIcon, state, proofImgs });
  const text = blacklistText(record, state, guild);

  const gallery = new MediaGalleryBuilder().addItems(
    new MediaGalleryItemBuilder()
      .setURL(`attachment://${imageName}`)
      .setDescription("Blacklist notification card"),
  );

  const container = new ContainerBuilder()
    .setAccentColor(meta.accentColor)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(gallery);

  if (state === "ACTIVE") {
    const buttons = [
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "blacklist",
            action: "edit_reason_prompt",
            payload: record.id,
          }),
        )
        .setLabel("تعديل السبب")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "blacklist",
            action: "edit_duration_prompt",
            payload: record.id,
          }),
        )
        .setLabel("تعديل المدة")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "blacklist",
            action: "edit_proof_prompt",
            payload: record.id,
          }),
        )
        .setLabel("تعديل الأدلة")
        .setStyle(ButtonStyle.Secondary),
    ];

    if (proofUrls.length > 0) {
      buttons.push(
        new ButtonBuilder()
          .setCustomId(
            buildCustomId({
              module: "community",
              feature: "blacklist",
              action: "view_proofs",
              payload: record.id,
            }),
          )
          .setLabel("عرض الأدلة")
          .setStyle(ButtonStyle.Secondary),
      );
    }

    buttons.push(
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "blacklist",
            action: "remove",
            payload: record.id,
          }),
        )
        .setLabel("إزالة البلاك ليست")
        .setStyle(ButtonStyle.Danger),
    );

    const actionRow = new ActionRowBuilder().addComponents(...buttons);
    container.addActionRowComponents(actionRow);
  }

  return {
    allowedMentions: {
      users: [record.userId, record.requestedById],
    },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

async function renderBlacklistCard({ avatar, guild, record, serverIcon, state, proofImgs = [] }) {
  const count = proofImgs.filter(Boolean).length;
  let proofSectionH = 0;
  if (count === 1) proofSectionH = 490;
  else if (count >= 2 && count <= 3) proofSectionH = 290;
  else if (count >= 4 && count <= 6) proofSectionH = 520;
  else if (count >= 7) proofSectionH = 750;

  const cardH = count > 0 ? CANVAS_H + proofSectionH : CANVAS_H;
  const canvas = createCanvas(CANVAS_W, cardH);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  _drawBg(ctx);
  _drawHeader(ctx, guild, serverIcon, state);
  _drawContent(ctx, record, avatar, state, guild);

  if (count > 0) {
    _drawProofGrid(ctx, proofImgs, CANVAS_H - 10, CANVAS_W - 88, proofSectionH);
  }

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

function _drawBg(ctx) {
  const h = ctx.canvas.height;
  const g = ctx.createLinearGradient(0, 0, CANVAS_W, h);
  g.addColorStop(0, T.bg);
  g.addColorStop(0.42, T.bg2);
  g.addColorStop(1, "#2A1004");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, h);
  _glow(ctx, 180, 110, 200, "rgba(201,119,36,0.14)");
  _glow(ctx, 1080, 350, 230, "rgba(238,170,77,0.08)");
  if (h > 500) {
    _glow(ctx, CANVAS_W / 2, 650, 250, "rgba(218,55,60,0.08)");
  }
  ctx.strokeStyle = "rgba(238,170,77,0.12)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-80, 160);
  ctx.bezierCurveTo(280, 80, 480, 200, 680, 130);
  ctx.bezierCurveTo(860, 66, 1000, 140, 1200, 90);
  ctx.stroke();
}

function _drawHeader(ctx, guild, serverIcon, state) {
  const meta = getBlacklistMeta(state);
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
  ctx.fillText("BLACKLIST CARD", 186, 60);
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

function _drawContent(ctx, record, avatar, state, guild = null) {
  const meta = getBlacklistMeta(state);
  const isPerm = record.isPermanent || new Date(record.dueAt).getFullYear() > 5000;
  const dueStr = isPerm ? "دائم" : _fmtDate(new Date(record.dueAt));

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
  _setFont(ctx, record.durationText, 19, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "center";
  ctx.fillText(record.durationText, LX + 93, 243);

  _setFont(ctx, "تاريخ الانتهاء:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("تاريخ الانتهاء:", LX, 282);
  ctx.font = '700 17px "Segoe UI", sans-serif';
  ctx.fillStyle = T.text;
  ctx.fillText(dueStr, LX + 130, 282);

  _setFont(ctx, "بواسطة:", 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("بواسطة:", LX, 312);
  ctx.font = '500 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;

  let modName = record.requestedById;
  if (guild) {
    const member = guild.members.cache.get(record.requestedById);
    if (member) modName = member.displayName || member.user.username;
  }
  ctx.fillText(_trunc(ctx, modName, 270), LX + 72, 312);

  // Right column: details
  const RX = CANVAS_W - 68;
  _setFont(ctx, "السبب:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("السبب:", RX, 208);

  const reasonRaw = record.reason ?? "لا يوجد سبب";
  _setFont(ctx, reasonRaw, 20, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText(_trunc(ctx, reasonRaw, 460), RX, 242);

  _setFont(ctx, "نوع البلاك ليست:", 17, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("نوع البلاك ليست:", RX, 292);

  const typeLabels = { images: "صور", links: "لينكات", both: "صور ولينكات", teacher: "معلم" };
  const typeText = typeLabels[record.type] ?? record.type;
  _setFont(ctx, typeText, 18, 800);
  ctx.fillStyle = T.goldHi;
  ctx.fillText(typeText, RX, 322);

  if (record.proofUrls?.length) {
    _setFont(ctx, "✓ دليل مرفق", 16, 800);
    ctx.fillStyle = T.green;
    ctx.textAlign = "right";
    ctx.fillText("✓ دليل مرفق", RX, 362);
  }
}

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

function _circleImg(ctx, img, cx, cy, r, fallback) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#090806";
  ctx.fill();
  ctx.lineWidth = Math.max(3, Math.floor(r / 14));
  ctx.strokeStyle = T.goldHi;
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
    ? `${weight} ${size}px "BlacklistArabic", "Segoe UI", sans-serif`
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
  if (!date) return "غير معروف";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function _drawProofGrid(ctx, imgs, startY, width, height) {
  const count = imgs.length;
  const gap = 16;
  const paddingX = 44;

  ctx.save();
  ctx.font = '900 18px "Segoe UI", sans-serif';
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText(`الأدلة المرفقة (${count}) :`, CANVAS_W - paddingX, startY + 30);
  ctx.restore();

  const gridY = startY + 54;
  const gridH = height - 74;

  if (count === 1) {
    _drawProofImg(ctx, imgs[0], paddingX, gridY, width, gridH);
    return;
  }

  let rows = 1;
  let cols = count;
  if (count >= 4 && count <= 6) {
    rows = 2;
    cols = 3;
  } else if (count >= 7) {
    rows = 3;
    cols = 3;
  }

  const w = (width - gap * (cols - 1)) / cols;
  const h = (gridH - gap * (rows - 1)) / rows;

  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = paddingX + c * (w + gap);
    const y = gridY + r * (h + gap);
    _drawProofImg(ctx, imgs[i], x, y, w, h);
  }
}

function _drawProofImg(ctx, img, x, y, w, h) {
  ctx.save();
  _rr(ctx, x, y, w, h, 14, "#0B0A08", T.stroke, 1);
  ctx.beginPath();
  ctx.rect(x + 2, y + 2, w - 4, h - 4);
  ctx.clip();
  if (img) {
    const scale = Math.max(w / img.width, h / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  ctx.restore();
}

async function loadImageFromUrl(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });
    if (!res.ok) return null;
    return loadImage(Buffer.from(await res.arrayBuffer()));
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

module.exports = {
  buildBlacklistPayload,
  renderBlacklistCard,
};
