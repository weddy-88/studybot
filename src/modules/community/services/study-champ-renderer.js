"use strict";

/* global document */

const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const TEMPLATE_PATH = path.join(__dirname, "../../../assets/study-champ/template.html");
const LOGO_PATH = path.join(__dirname, "../../../assets/study-champ/logo_amber.png");
const VIEWPORT = { width: 1920, height: 1080 };
const DEVICE_SCALE_FACTOR = 2;
const MAX_PNG_BYTES = 9.5 * 1024 * 1024;
const FONT_CHECKS = [
  { spec: '700 44px "Readex Pro"', family: "Readex Pro", weight: "700" },
  { spec: '900 76px "Big Shoulders Display"', family: "Big Shoulders Display", weight: "900" },
  { spec: '400 104px "Lalezar"', family: "Lalezar", weight: "400" },
];

let browserPromise = null;
let renderQueue = Promise.resolve();
let templateSource = null;
let logoDataUri = null;

async function renderStudyChamp({ datesEn, entries }) {
  if (typeof datesEn !== "string" || datesEn.length === 0) {
    throw new Error("renderStudyChamp requires datesEn");
  }
  if (!Array.isArray(entries) || entries.length !== 10) {
    throw new Error("renderStudyChamp requires exactly 10 entries");
  }
  const job = renderQueue.then(() => renderBoard({ datesEn, entries }));
  renderQueue = job.catch(() => undefined);
  return job;
}

async function renderBoard(input) {
  let png = await renderAt(input, DEVICE_SCALE_FACTOR);
  if (png.length <= MAX_PNG_BYTES) return png;

  const sharp = require("sharp");
  png = await sharp(png).png({ compressionLevel: 9 }).toBuffer();
  if (png.length <= MAX_PNG_BYTES) return png;

  console.warn(
    `[study-champ] render still ${(png.length / (1024 * 1024)).toFixed(2)} MB after re-encode; retrying at deviceScaleFactor 1.5`,
  );
  return renderAt(input, 1.5);
}

async function renderAt(input, deviceScaleFactor) {
  const browser = await getBrowser();
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor });
  const tempFile = path.join(
    os.tmpdir(),
    `study-champ-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.html`,
  );
  try {
    await fsp.writeFile(tempFile, await buildHtml(input), "utf8");
    await page.goto(pathToFileURL(tempFile).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await assertFonts(page);
    await page.waitForTimeout(600);
    return await page.screenshot({ type: "png" });
  } finally {
    await fsp.rm(tempFile, { force: true }).catch(() => null);
    await page.close().catch(() => null);
  }
}

async function getBrowser() {
  if (browserPromise) {
    try {
      const browser = await browserPromise;
      if (browser.isConnected()) return browser;
      await browser.close().catch(() => null);
    } catch {
      // fall through and relaunch
    }
    browserPromise = null;
  }
  const launch = (async () => {
    const { chromium } = require("playwright");
    return chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  })();
  browserPromise = launch;
  try {
    return await launch;
  } catch (error) {
    browserPromise = null;
    throw error;
  }
}

async function closeStudyChampRenderer() {
  const pending = browserPromise;
  browserPromise = null;
  if (!pending) return;
  const browser = await pending.catch(() => null);
  await browser?.close().catch(() => null);
}

async function buildHtml({ datesEn, entries }) {
  const template = await loadTemplate();
  const logo = await loadLogo();
  const data = entries.map((entry) => [entry.nameHtml, entry.minutes, entry.avatarSrc ?? null]);
  const dataBlock =
    `const DATES_EN=${JSON.stringify(datesEn)};\nconst data=${JSON.stringify(data)};`.replace(
      /<\/script>/gi,
      "<\\/script>",
    );
  return template
    .replace(
      /href="node_modules\/@fontsource\/([a-z0-9-]+)\/(\d+)\.css"/g,
      (_match, packageName, weight) =>
        `href="${pathToFileURL(require.resolve(`@fontsource/${packageName}/${weight}`)).href}"`,
    )
    .replace("__LOGO_SRC__", logo)
    .replace("/*__DATA__*/", dataBlock);
}

async function loadTemplate() {
  if (!templateSource) templateSource = await fsp.readFile(TEMPLATE_PATH, "utf8");
  return templateSource;
}

async function loadLogo() {
  if (!logoDataUri) {
    const logo = await fsp.readFile(LOGO_PATH);
    logoDataUri = `data:image/png;base64,${logo.toString("base64")}`;
  }
  return logoDataUri;
}

async function assertFonts(page) {
  const results = await page.evaluate((checks) => {
    return checks.map(({ spec, family, weight }) => ({
      spec,
      loaded: document.fonts.check(spec),
      declared: [...document.fonts].some(
        (face) => face.family.replace(/["']/g, "") === family && String(face.weight) === weight,
      ),
    }));
  }, FONT_CHECKS);

  const missing = results.filter((result) => !result.loaded || !result.declared);
  if (missing.length > 0) {
    throw new Error(`StudyChamp fonts missing: ${missing.map((item) => item.spec).join(", ")}`);
  }
}

module.exports = { closeStudyChampRenderer, renderStudyChamp };
