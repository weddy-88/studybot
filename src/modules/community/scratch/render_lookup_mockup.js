/* eslint-disable */
"use strict";
const fs = require("fs");
const path = require("path");
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");

const CANVAS_W = 1280;
const CANVAS_H = 460;

GlobalFonts.registerFromPath(
  path.resolve(__dirname, "../../../assets/fonts/Cairo.ttf"),
  "MockupArabic",
);

const T = {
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
};

async function renderMockups() {
  const targetDir =
    "C:\\Users\\ttt31\\.gemini\\antigravity\\brain\\d91f088c-72ff-4c2a-ab9a-987ad0db18de";
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  // ─── 1. Registered Role Mockup ───
  {
    const canvas = createCanvas(CANVAS_W, CANVAS_H);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    _drawBg(ctx);
    _drawHeader(ctx, "S&C TempVoice", "ROLE LOOKUP", "Premium Role", T.goldHi);

    // Content Panel
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 12;
    _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
    ctx.restore();

    // User Avatar placeholder
    _circleImg(ctx, null, 184, 303, 88, "U");

    // Left info
    const LX = 308;
    ctx.font = '600 15px "Segoe UI", sans-serif';
    ctx.fillStyle = T.dim;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`ID: 597786610331025410`, LX, 208);

    _rr(ctx, LX, 218, 186, 36, 18, "rgba(238,170,77,0.10)", T.goldHi, 1.5);
    _setFont(ctx, "Premium", 19, 800);
    ctx.fillStyle = T.text;
    ctx.textAlign = "center";
    ctx.fillText("Premium", LX + 93, 243);

    _setFont(ctx, "المسجل له:", 17, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "left";
    ctx.fillText("المسجل له:", LX, 282);
    ctx.font = '700 17px "Segoe UI", sans-serif';
    ctx.fillStyle = T.text;
    ctx.fillText("@KATAI", LX + 100, 282);

    _setFont(ctx, "بواسطة:", 16, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "left";
    ctx.fillText("بواسطة:", LX, 312);
    ctx.font = '500 15px "Segoe UI", sans-serif';
    ctx.fillStyle = T.dim;
    ctx.fillText("Assigned by Staff", LX + 72, 312);

    // Right column
    const RX = CANVAS_W - 68;
    _setFont(ctx, "الرول المسجل:", 20, 900);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "right";
    ctx.fillText("الرول المسجل:", RX, 208);

    _setFont(ctx, "Premium Role 1", 22, 800);
    ctx.fillStyle = T.goldHi;
    ctx.textAlign = "right";
    ctx.fillText("Premium Role 1", RX, 246);

    _setFont(ctx, `تاريخ تسجيل الرول:`, 16, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "right";
    ctx.fillText(`تاريخ تسجيل الرول:`, RX, 286);

    _setFont(ctx, "16 يوليو 2026", 17, 700);
    ctx.fillStyle = T.text;
    ctx.textAlign = "right";
    ctx.fillText("16 يوليو 2026", RX, 316);

    _setFont(ctx, "الرول نشط ومسجل ✓", 18, 800);
    ctx.fillStyle = T.green;
    ctx.textAlign = "right";
    ctx.fillText("الرول نشط ومسجل ✓", RX, 356);

    fs.writeFileSync(
      path.join(targetDir, "lookup_registered_mockup.png"),
      canvas.toBuffer("image/png"),
    );
  }

  // ─── 2. Unregistered Role Mockup ───
  {
    const canvas = createCanvas(CANVAS_W, CANVAS_H);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    _drawBg(ctx);
    _drawHeader(ctx, "S&C TempVoice", "ROLE LOOKUP", "غير مسجل", "#ED4245");

    // Content Panel
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 12;
    _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
    ctx.restore();

    // Shield/Warning placeholder
    _circleImg(ctx, null, 184, 303, 88, "✗");

    // Left info
    const LX = 308;
    ctx.font = '600 15px "Segoe UI", sans-serif';
    ctx.fillStyle = T.dim;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`ID: 1522513298069782688`, LX, 208);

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
    ctx.fillText("03 يوليو 2026", LX + 108, 282);

    // Right column info
    const RX = CANVAS_W - 68;
    _setFont(ctx, "الرول المستعلم:", 20, 900);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "right";
    ctx.fillText("الرول المستعلم:", RX, 208);

    _setFont(ctx, "Unknown Custom Role", 22, 800);
    ctx.fillStyle = T.goldHi;
    ctx.textAlign = "right";
    ctx.fillText("Unknown Custom Role", RX, 246);

    _setFont(ctx, "الرول غير مسجل في النظام ✗", 18, 800);
    ctx.fillStyle = "#ED4245";
    ctx.textAlign = "right";
    ctx.fillText("الرول غير مسجل في النظام ✗", RX, 296);

    fs.writeFileSync(
      path.join(targetDir, "lookup_unregistered_mockup.png"),
      canvas.toBuffer("image/png"),
    );
  }

  console.log("Mockups generated!");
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

function _drawHeader(ctx, guildName, title, label, chipHex) {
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
  _circleImg(ctx, null, 120, 86, 42, "S");
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(title, 186, 60);
  _setFont(ctx, guildName, guildName.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(guildName, 186, 104);
  const cw = 210;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", chipHex, 2);
  _setFont(ctx, label, 20, 900);
  ctx.fillStyle = chipHex;
  ctx.textAlign = "center";
  ctx.fillText(label, cx2 + cw / 2, 80);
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
  ctx.lineWidth = 4;
  ctx.strokeStyle = T.goldHi;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
  ctx.clip();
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
  ctx.restore();
}

function _setFont(ctx, text, size, weight = 700) {
  const hasAr = /[\u0600-\u06FF]/.test(String(text ?? ""));
  ctx.font = hasAr
    ? `${weight} ${size}px "MockupArabic", "Segoe UI", sans-serif`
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

renderMockups().catch(console.error);
