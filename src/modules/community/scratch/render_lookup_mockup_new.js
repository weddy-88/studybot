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
  ctx.fillText("ROLE LOOKUP", 186, 60);

  _setFont(ctx, "S&C TempVoice", 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText("S&C TempVoice", 186, 104);

  const cw = 210;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", "#FACC69", 2);
  _setFont(ctx, "Premium Role", 20, 900);
  ctx.fillStyle = "#FACC69";
  ctx.textAlign = "center";
  ctx.fillText("Premium Role", cx2 + cw / 2, 80);

  // Content Panel
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);

  const rColor = "#FF007F";
  const rLight = "#00F2FE";

  // Gradient border for avatar circle outline
  const borderGrad = ctx.createLinearGradient(184 - 88, 303, 184 + 88, 303);
  borderGrad.addColorStop(0, rColor);
  borderGrad.addColorStop(1, rLight);

  // User Avatar
  _circleImg(ctx, null, 184, 303, 88, "U", borderGrad);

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

  // OWNER NAME
  _setFont(ctx, "المسجل له:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("المسجل له:", LX, 282);

  const cleanName = "@KATAI"; // Simulated user name
  _setFont(ctx, cleanName, 17, 700);
  const nameW = ctx.measureText(cleanName).width;
  const nameGrad = ctx.createLinearGradient(LX + 100, 282, LX + 100 + nameW, 282);
  nameGrad.addColorStop(0, rColor);
  nameGrad.addColorStop(1, rLight);
  ctx.fillStyle = nameGrad;
  ctx.fillText(cleanName, LX + 100, 282);

  _setFont(ctx, "بواسطة:", 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("بواسطة:", LX, 312);
  ctx.font = '500 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.fillText("Staff Admin", LX + 72, 312);

  // Members list holding the role
  _setFont(ctx, "الأعضاء في الرول:", 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("الأعضاء في الرول:", LX, 342);

  const m1 = "- Member 1";
  _setFont(ctx, m1, 15, 600);
  const m1W = ctx.measureText(m1).width;
  const m1Grad = ctx.createLinearGradient(LX, 368, LX + m1W, 368);
  m1Grad.addColorStop(0, rColor);
  m1Grad.addColorStop(1, rLight);
  ctx.fillStyle = m1Grad;
  ctx.fillText(m1, LX, 368);

  const m2 = "- Member 2";
  _setFont(ctx, m2, 15, 600);
  const m2W = ctx.measureText(m2).width;
  const m2Grad = ctx.createLinearGradient(LX, 390, LX + m2W, 390);
  m2Grad.addColorStop(0, rColor);
  m2Grad.addColorStop(1, rLight);
  ctx.fillStyle = m2Grad;
  ctx.fillText(m2, LX, 390);

  // Right column: role details
  const RX = CANVAS_W - 68;
  _setFont(ctx, "الرول المسجل:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("الرول المسجل:", RX, 208);

  // Role Name
  const roleName = "Premium Role 1";
  _setFont(ctx, roleName, 22, 800);
  const roleNameW = ctx.measureText(roleName).width;
  const roleNameGrad = ctx.createLinearGradient(RX - roleNameW, 246, RX, 246);
  roleNameGrad.addColorStop(0, rColor);
  roleNameGrad.addColorStop(1, rLight);
  ctx.fillStyle = roleNameGrad;
  ctx.textAlign = "right";
  ctx.fillText(roleName, RX, 246);

  _setFont(ctx, `تاريخ إنشاء الرول:`, 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText(`تاريخ إنشاء الرول:`, RX, 286);

  _setFont(ctx, "03 يوليو 2026", 17, 700);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText("03 يوليو 2026", RX, 316);

  _setFont(ctx, "تم التسجيل بنجاح ✓", 18, 800);
  ctx.fillStyle = T.green;
  ctx.textAlign = "right";
  ctx.fillText("✓ تم التسجيل بنجاح", RX, 356);

  // Save to target path
  const targetDir =
    "C:\\Users\\ttt31\\.gemini\\antigravity\\brain\\d91f088c-72ff-4c2a-ab9a-987ad0db18de";
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const buffer = canvas.toBuffer("image/png");
  fs.writeFileSync(path.join(targetDir, "lookup_registered_mockup_new.png"), buffer);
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

renderMockup().catch(console.error);
