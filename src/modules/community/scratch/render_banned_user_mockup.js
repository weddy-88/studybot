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

  // Wave line
  ctx.strokeStyle = "rgba(238,170,77,0.12)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-80, 160);
  ctx.bezierCurveTo(280, 80, 480, 200, 680, 130);
  ctx.bezierCurveTo(860, 66, 1000, 140, 1200, 90);
  ctx.stroke();

  // Header Panel
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  _circleImg(ctx, null, 120, 86, 42, "S");

  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("BANNED USER PROFILE", 186, 60);

  _setFont(ctx, "S&C TempVoice", 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText("S&C TempVoice", 186, 104);

  const cw = 192;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", "#ED4245", 2);
  _setFont(ctx, "محظور", 20, 900);
  ctx.fillStyle = "#ED4245";
  ctx.textAlign = "center";
  ctx.fillText("محظور", cx2 + cw / 2, 80);

  // Content Panel
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);

  // Red border outline for banned user avatar in the center
  const avatarBorderGrad = ctx.createLinearGradient(CANVAS_W / 2 - 88, 303, CANVAS_W / 2 + 88, 303);
  avatarBorderGrad.addColorStop(0, "#DA373C");
  avatarBorderGrad.addColorStop(1, "#5F1214");

  _circleImg(ctx, null, CANVAS_W / 2, 303, 88, "U", avatarBorderGrad);

  // User Name under avatar
  const cleanName = "@KATAI";
  _setFont(ctx, cleanName, 20, 800);
  ctx.textAlign = "center";
  const nameW = ctx.measureText(cleanName).width;
  const nameGrad = ctx.createLinearGradient(
    CANVAS_W / 2 - nameW / 2,
    416,
    CANVAS_W / 2 + nameW / 2,
    416,
  );
  nameGrad.addColorStop(0, "#DA373C");
  nameGrad.addColorStop(1, "#EEAA4D");
  ctx.fillStyle = nameGrad;
  ctx.fillText(cleanName, CANVAS_W / 2, 416);

  // Left column info
  const LX = 100;
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`ID: 597786610331025410`, LX, 208);

  _setFont(ctx, "حالة البان:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("حالة البان:", LX, 252);
  _setFont(ctx, "نشط (Banned)", 17, 800);
  ctx.fillStyle = "#ED4245";
  ctx.fillText("نشط (Banned)", LX + 90, 252);

  _setFont(ctx, "معاد الفك:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("معاد الفك:", LX, 292);
  _setFont(ctx, "16 يوليو 2026", 17, 800);
  ctx.fillStyle = T.text;
  ctx.fillText("16 يوليو 2026", LX + 90, 292);

  _setFont(ctx, "المتبقي:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("المتبقي:", LX, 332);
  _setFont(ctx, "13 يوم", 17, 800);
  ctx.fillStyle = T.text;
  ctx.fillText("13 يوم", LX + 80, 332);

  // Right column info: reason
  const RX = CANVAS_W - 100;
  _setFont(ctx, "سبب البان:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("سبب البان:", RX, 208);

  const reasonRaw = "مخالفة قوانين الدردشة";
  _setFont(ctx, reasonRaw, 20, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText(reasonRaw, RX, 242);

  // Unban reason
  _setFont(ctx, "سبب فك البان:", 17, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("سبب فك البان:", RX, 302);

  const unbanReason = "سلوك غير لائق وتم تقديم اعتذار";
  _setFont(ctx, unbanReason, 16, 700);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText(unbanReason, RX, 328);

  // Proof status
  _setFont(ctx, "دليل فك البان:", 17, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("دليل فك البان:", RX, 362);

  _setFont(ctx, "✓ متوفر ومرفق", 16, 800);
  ctx.fillStyle = T.green;
  ctx.textAlign = "right";
  ctx.fillText("✓ متوفر ومرفق", RX, 388);

  // Save to target path
  const targetDir =
    "C:\\Users\\ttt31\\.gemini\\antigravity\\brain\\d91f088c-72ff-4c2a-ab9a-987ad0db18de";
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const buffer = canvas.toBuffer("image/png");
  fs.writeFileSync(path.join(targetDir, "banned_profile_mockup.png"), buffer);
  console.log("Mockup written successfully!");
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
  ctx.lineWidth = 4;
  ctx.strokeStyle = strokeColor || T.goldHi;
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

renderMockup().catch(console.error);
