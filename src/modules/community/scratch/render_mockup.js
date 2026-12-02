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
};

// Helper to darken a hex color
function darkenColor(hex, percent) {
  const num = parseInt(hex.replace("#", ""), 16),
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
}

async function renderMockup() {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Background
  const g = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  g.addColorStop(0, T.bg);
  g.addColorStop(0.42, T.bg2);
  g.addColorStop(1, "#2A1004");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Glows
  _glow(ctx, 180, 110, 200, "rgba(201,119,36,0.14)");
  _glow(ctx, 1080, 350, 230, "rgba(238,170,77,0.08)");

  // Wave line
  ctx.strokeStyle = "rgba(238,170,77,0.12)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-80, 160);
  ctx.bezierCurveTo(280, 80, 480, 200, 680, 130);
  ctx.bezierCurveTo(860, 66, 1000, 140, 1200, 90);
  ctx.stroke();

  // Header Panel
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

  // Server icon placeholder
  _circleImg(ctx, null, 120, 86, 42, "S");

  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("ROLE CONFLICT", 186, 60);

  _setFont(ctx, "S&C TempVoice", 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText("S&C TempVoice", 186, 104);

  // Chip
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

  // User avatar placeholder in the center
  _circleImg(ctx, null, CANVAS_W / 2, 303, 88, "U");

  // --- Old Role (Left) ---
  const LX = 100;
  // Role Icon placeholder + Title
  _drawIconPlaceholder(ctx, LX, 202, 32, "#FF007F");
  _setFont(ctx, "الرول القديم", 22, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("الرول القديم", LX + 42, 226);

  _setFont(ctx, "Premium Role 1", 18, 700);
  ctx.fillStyle = T.text;
  ctx.fillText("Premium Role 1", LX, 268);

  // Individual Gradient box for Old Role (fading from hex to darker hex)
  const oldColor = "#FF007F";
  const oldDark = darkenColor(oldColor, 60);
  const oldGrad = ctx.createLinearGradient(LX, 290, LX + 200, 290);
  oldGrad.addColorStop(0, oldColor);
  oldGrad.addColorStop(1, oldDark);

  _rr(ctx, LX, 290, 200, 32, 8, oldGrad);
  _setFont(ctx, oldColor, 16, 700);
  ctx.fillStyle = T.dim;
  ctx.fillText(oldColor, LX, 350);

  // --- New Role (Right) ---
  const RX = CANVAS_W - 100;
  // Role Icon placeholder + Title (aligned right)
  _drawIconPlaceholder(ctx, RX - 165, 202, 32, "#00F2FE");
  _setFont(ctx, "الرول الجديد", 22, 900);
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.fillText("الرول الجديد", RX - 123, 226);

  _setFont(ctx, "Premium Role 2", 18, 700);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText("Premium Role 2", RX, 268);

  // Individual Gradient box for New Role (fading from hex to darker hex)
  const newColor = "#00F2FE";
  const newDark = darkenColor(newColor, 60);
  const newGrad = ctx.createLinearGradient(RX - 200, 290, RX, 290);
  newGrad.addColorStop(0, newDark);
  newGrad.addColorStop(1, newColor);

  _rr(ctx, RX - 200, 290, 200, 32, 8, newGrad);
  _setFont(ctx, newColor, 16, 700);
  ctx.fillStyle = T.dim;
  ctx.textAlign = "right";
  ctx.fillText(newColor, RX, 350);

  // Save to target path
  const targetDir =
    "C:\\Users\\ttt31\\.gemini\\antigravity\\brain\\d91f088c-72ff-4c2a-ab9a-987ad0db18de";
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const buffer = canvas.toBuffer("image/png");
  fs.writeFileSync(path.join(targetDir, "conflict_mockup.png"), buffer);
  console.log("Mockup written successfully!");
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

function _drawIconPlaceholder(ctx, x, y, size, color) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.stroke();

  // Draw a star/crown placeholder shape inside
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

renderMockup().catch(console.error);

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

renderMockup().catch(console.error);
