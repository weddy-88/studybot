"use strict";
const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");

const CANVAS_W = 2100;
const CANVAS_H = 540;

GlobalFonts.registerFromPath(
  path.resolve(__dirname, "../../../assets/fonts/Cairo.ttf"),
  "MockupArabic",
);

async function renderMockup() {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Discord dark theme background
  ctx.fillStyle = "#313338";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Label text at the top
  _setFont(ctx, "DISCORD BANNED PROFILE VIEW (الملف الشخصي وصورة الدليل المرفق)", 18, 900);
  ctx.fillStyle = "#949BA4";
  ctx.textAlign = "left";
  ctx.fillText("DISCORD BANNED PROFILE VIEW (الملف الشخصي وصورة الدليل المرفق)", 40, 30);

  // Load the generated Banned Profile Card image
  const targetDir =
    "C:\\Users\\ttt31\\.gemini\\antigravity\\brain\\d91f088c-72ff-4c2a-ab9a-987ad0db18de";
  const bannedCardPath = path.join(targetDir, "banned_profile_mockup.png");

  if (fs.existsSync(bannedCardPath)) {
    const bannedCard = await loadImage(bannedCardPath);
    ctx.drawImage(bannedCard, 40, 50, 1150, 414); // Scaled slightly to fit nicely
  }

  // Draw the simulated Cloudinary Proof Image on the right (looks like a screenshot/attachment item)
  const proofX = 1220;
  const proofY = 50;
  const proofW = 840;
  const proofH = 414;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 15;
  ctx.shadowOffsetY = 8;

  // Outer frame for the proof image
  _rr(ctx, proofX, proofY, proofW, proofH, 18, "#2B2D31", "#DA373C", 2);
  ctx.restore();

  // Draw a simulated screenshot/warning pattern inside the proof card
  const innerMargin = 16;
  ctx.fillStyle = "#1E1F22";
  _rr(
    ctx,
    proofX + innerMargin,
    proofY + innerMargin,
    proofW - innerMargin * 2,
    proofH - innerMargin * 2,
    10,
    "#1E1F22",
  );

  // Draw a red warning icon/text in the proof card representing a ban screenshot
  ctx.fillStyle = "#DA373C";
  _setFont(ctx, "EVIDENCE / دليل الحظر الموثق", 24, 900);
  ctx.fillText("EVIDENCE / دليل الحظر الموثق", proofX + 40, proofY + 60);

  // Draw some mock log entries in the screenshot
  ctx.fillStyle = "#949BA4";
  _setFont(ctx, "Log ID: 597786610331025410", 14, 500);
  ctx.fillText("Log ID: 597786610331025410", proofX + 40, proofY + 100);

  ctx.fillStyle = "#E3E5E8";
  _setFont(ctx, "الحدث: حظر العضو بسبب الإساءة المتكررة لأعضاء الإدارة", 16, 700);
  ctx.fillText("الحدث: حظر العضو بسبب الإساءة المتكررة لأعضاء الإدارة", proofX + 40, proofY + 140);

  _setFont(ctx, "بواسطة: Staff Admin", 15, 600);
  ctx.fillText("بواسطة: Staff Admin", proofX + 40, proofY + 175);

  _setFont(ctx, "الحالة: دليل الصورة مرفوع بشكل دائم على السحابة", 15, 600);
  ctx.fillText("الحالة: دليل الصورة مرفوع بشكل دائم على السحابة", proofX + 40, proofY + 210);

  // Draw a simulated Cloudinary logo tag at the bottom of the proof card
  _rr(ctx, proofX + 40, proofY + 330, 240, 40, 10, "rgba(71,114,250,0.15)", "#4772FA", 1.5);
  _setFont(ctx, "☁ Cloudinary Secure Host", 14, 800);
  ctx.fillStyle = "#4772FA";
  ctx.fillText("☁ Cloudinary Secure Host", proofX + 55, proofY + 355);

  // Save the gallery mockup image
  fs.writeFileSync(path.join(targetDir, "banned_gallery_mockup.png"), canvas.toBuffer("image/png"));
  console.log("Gallery mockup written successfully!");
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

function _setFont(ctx, text, size, weight = 700) {
  const hasAr = /[\u0600-\u06FF]/.test(String(text ?? ""));
  ctx.font = hasAr
    ? `${weight} ${size}px "MockupArabic", "Segoe UI", sans-serif`
    : `${weight} ${size}px "Segoe UI", sans-serif`;
}

renderMockup().catch(console.error);
