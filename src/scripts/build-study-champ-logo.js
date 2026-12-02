"use strict";

const path = require("node:path");
const sharp = require("sharp");

// Gradient stops from the study-champ logo spec: luminance -> amber ramp.
const STOPS = [
  [0, [44, 20, 11]],
  [0.35, [110, 54, 24]],
  [0.62, [214, 140, 64]],
  [0.82, [246, 205, 140]],
  [1, [255, 240, 214]],
];

function mapLuminance(luminance) {
  const value = Math.min(1, Math.max(0, luminance));
  for (let i = 1; i < STOPS.length; i += 1) {
    const [stop, color] = STOPS[i];
    const [previousStop, previousColor] = STOPS[i - 1];
    if (value <= stop) {
      const t = (value - previousStop) / (stop - previousStop);
      return previousColor.map((channel, index) =>
        Math.round(channel + (color[index] - channel) * t),
      );
    }
  }
  return STOPS[STOPS.length - 1][1];
}

async function buildLogo() {
  const source = path.join(__dirname, "../assets/study-champ/logo.png");
  const target = path.join(__dirname, "../assets/study-champ/logo_amber.png");
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;

  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * channels;
      if (data[offset + 3] === 0) continue;
      const luminance =
        (0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2]) / 255;
      const [r, g, b] = mapLuminance(luminance);
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }

  if (right < left || bottom < top) throw new Error("logo.png has no visible pixels");

  const cropWidth = right - left + 1;
  const cropHeight = bottom - top + 1;
  await sharp(data, { raw: { width, height, channels } })
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .png()
    .toFile(target);

  console.log(`Wrote ${target} (${cropWidth}x${cropHeight})`);
}

buildLogo().catch((error) => {
  console.error("Could not build study-champ logo", error);
  process.exitCode = 1;
});
