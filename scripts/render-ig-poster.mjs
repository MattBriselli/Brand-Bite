#!/usr/bin/env node
/**
 * BrandBite 3:4 (1080x1440) Instagram Carousel Poster Generator
 *
 * Renders high-impact, brand-native editorial carousel slides using 100% REAL
 * product/grocery photography and BrandBite typography/badges (zero AI-generated art):
 *   - type: "cover"        -> Blurred 3x4 food photo mosaic + crisp divider rules + brand logos
 *                             + slightly arched outlined title + @eat.brand.bite + SWIPE! >> pill
 *   - type: "brand-poster" -> Full-bleed brand accent waves + parchment sheet + 1-3 real food photos
 *                             in dynamic Z-flow + comic oval sticker badges (NEW / IT'S BACK! / OAT MILK!)
 *                             + bold outlined condensed item labels + @eat.brand.bite watermark
 *
 * Usage:
 *   node scripts/render-ig-poster.mjs --spec path/to/spec.json --out-dir path/to/output
 *   node scripts/render-ig-poster.mjs --demo --out-dir /tmp/ig-demo
 */

import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function escHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function toDataUri(src) {
  if (!src) return "";
  if (src.startsWith("data:")) return src;
  if (/^https?:\/\//i.test(src)) {
    try {
      const res = await fetch(src, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return src;
      const ct = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
      const buf = Buffer.from(await res.arrayBuffer());
      return `data:${ct};base64,${buf.toString("base64")}`;
    } catch {
      return src;
    }
  }
  const abs = path.isAbsolute(src) ? src : path.resolve(REPO_ROOT, src);
  const buf = await fs.readFile(abs);
  const ext = path.extname(abs).toLowerCase();
  const mime =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : ext === ".svg"
          ? "image/svg+xml"
          : "image/jpeg";
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function buildWatermarkHtml(avatarUri, light = false) {
  return `<div class="watermark ${light ? "wm-light" : "wm-dark"}">
    ${avatarUri ? `<img src="${avatarUri}" class="wm-icon" />` : ""}
    <span>@eat.brand.bite</span>
  </div>`;
}

function renderCoverHtml(slide, avatarUri) {
  const baseTiles = (slide.mosaicImages || []).slice(0, 12);
  const tiles = [...baseTiles];
  while (tiles.length < 12 && baseTiles.length > 0) {
    tiles.push(baseTiles[tiles.length % baseTiles.length]);
  }
  const logos = (slide.logos || []).slice(0, 12);
  const titleLines = Array.isArray(slide.titleLines)
    ? slide.titleLines
    : String(slide.title || "Fast Food &\nSnack News!").split("\n");

  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  width: 1080px; height: 1440px; overflow: hidden; position: relative;
  font-family: "Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", system-ui, sans-serif;
  background: #1a120d;
}
.mosaic {
  position: absolute; inset: -24px;
  display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(4, 1fr);
  gap: 8px; filter: blur(9px) saturate(1.18) brightness(0.78); transform: scale(1.05);
}
.mosaic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.scrim {
  position: absolute; inset: 0;
  background: radial-gradient(circle at 50% 48%, rgba(20,12,8,0.18), rgba(16,10,6,0.58));
}
.layer {
  position: relative; z-index: 2; width: 100%; height: 100%;
  display: flex; flex-direction: column; justify-content: space-between;
  padding: 58px 54px 48px;
}
.title-band {
  text-align: center; padding: 14px 10px 30px;
}
.title-kicker {
  display: inline-block; background: #b91c1c; color: #fff;
  font-size: 24px; font-weight: 900; letter-spacing: 0.14em; text-transform: uppercase;
  padding: 10px 26px; border-radius: 999px; border: 4px solid #fff;
  box-shadow: 0 8px 20px rgba(0,0,0,0.45); margin-bottom: 22px;
}
.title-main {
  font-size: 92px; line-height: 0.98; font-weight: 900; color: #ffffff;
  letter-spacing: -0.02em;
  -webkit-text-stroke: 5px #18120e; paint-order: stroke fill;
  text-shadow: 0 10px 0 #18120e, 0 18px 34px rgba(0,0,0,0.55);
  transform: rotate(-1.6deg);
}
.divider {
  width: 100%; height: 6px; background: #ffffff; border-radius: 999px;
  box-shadow: 0 6px 18px rgba(0,0,0,0.45);
}
.logo-showcase {
  flex: 1; display: flex; flex-wrap: wrap; align-content: center; justify-content: center;
  gap: 24px; padding: 34px 12px;
}
.logo-chip {
  background: rgba(255,255,255,0.97); border-radius: 30px;
  padding: 18px 28px; min-width: 210px; max-width: 295px;
  display: flex; align-items: center; justify-content: center; gap: 14px;
  border: 5px solid #ffffff;
  box-shadow: 0 16px 32px rgba(0,0,0,0.42);
}
.logo-chip img { height: 68px; max-width: 180px; object-fit: contain; display: block; }
.logo-chip-name {
  font-size: 32px; font-weight: 900; letter-spacing: -0.02em; text-align: center;
  line-height: 1.05;
}
.footer-band {
  display: flex; align-items: center; justify-content: space-between;
  padding-top: 28px;
}
.watermark {
  display: inline-flex; align-items: center; gap: 12px;
  font-size: 34px; font-weight: 900; color: #ff8a1e;
  -webkit-text-stroke: 3px #18120e; paint-order: stroke fill;
  text-shadow: 0 5px 12px rgba(0,0,0,0.55);
}
.wm-icon {
  width: 56px; height: 56px; border-radius: 50%; border: 4px solid #fff;
  box-shadow: 0 6px 14px rgba(0,0,0,0.4);
}
.swipe-pill {
  display: inline-flex; align-items: center; gap: 10px;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #ffffff; font-size: 34px; font-weight: 900; letter-spacing: 0.04em;
  padding: 14px 30px; border-radius: 22px; border: 5px solid #ffffff;
  box-shadow: 0 12px 26px rgba(0,0,0,0.45);
}
</style></head>
<body>
  <div class="mosaic">
    ${tiles.map((u) => `<img src="${u}" />`).join("")}
  </div>
  <div class="scrim"></div>
  <div class="layer">
    <div>
      <div class="title-band">
        ${slide.kicker ? `<div class="title-kicker">${escHtml(slide.kicker)}</div>` : ""}
        <div class="title-main">${titleLines.map(escHtml).join("<br/>")}</div>
      </div>
      <div class="divider"></div>
    </div>
    <div class="logo-showcase">
      ${logos
        .map(
          (l) => `<div class="logo-chip" style="border-color:${escHtml(l.accentColor || "#ffffff")}">
            ${l.logoUri ? `<img src="${l.logoUri}" />` : ""}
            ${!l.logoUri || l.showName ? `<span class="logo-chip-name" style="color:${escHtml(l.accentColor || "#181512")}">${escHtml(l.name)}</span>` : ""}
          </div>`
        )
        .join("")}
    </div>
    <div>
      <div class="divider"></div>
      <div class="footer-band">
        ${buildWatermarkHtml(avatarUri, true)}
        <div class="swipe-pill">SWIPE! &raquo;</div>
      </div>
    </div>
  </div>
</body></html>`;
}

function renderBrandPosterHtml(slide, avatarUri) {
  const primary = slide.accentColor || "#ea580c";
  const secondary = slide.secondaryColor || "#0d9488";
  const items = (slide.items || []).slice(0, 3);
  const count = items.length || 1;

  // Dynamic Z-flow slots inspired by playful multi-item brand posters
  const itemHtml = items
    .map((it, idx) => {
      const slotClass =
        count === 1
          ? "slot-single"
          : count === 2
            ? idx === 0
              ? "slot-two-top"
              : "slot-two-bot"
            : idx === 0
              ? "slot-three-top"
              : idx === 1
                ? "slot-three-mid"
                : "slot-three-bot";
      return `<div class="item-block ${slotClass}">
        <div class="photo-frame">
          <img src="${it.imageUri}" />
          ${
            it.badge
              ? `<div class="comic-badge" style="border-color:${escHtml(secondary)};color:${escHtml(secondary)}">
                   <span>${escHtml(it.badge)}</span>
                 </div>`
              : ""
          }
        </div>
        <div class="item-label" style="--label-stroke:${escHtml(secondary)}">
          ${escHtml(it.name)}
        </div>
      </div>`;
    })
    .join("");

  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  width: 1080px; height: 1440px; overflow: hidden; position: relative;
  font-family: "Arial Black", "Impact", "Segoe UI", system-ui, sans-serif;
  background: #fff9f2;
  color: #181512;
}
/* Sweeping brand-colored corner waves */
.wave-top {
  position: absolute; top: -110px; left: -120px; width: 760px; height: 390px;
  background: ${escHtml(primary)};
  border-radius: 0 0 60% 35%;
  transform: rotate(-8deg);
  box-shadow: 0 14px 30px rgba(0,0,0,0.14);
}
.wave-bottom {
  position: absolute; bottom: -120px; right: -110px; width: 780px; height: 320px;
  background: ${escHtml(primary)};
  border-radius: 55% 40% 0 0;
  transform: rotate(-7deg);
}
/* Subtle tilted branded parchment sheet across middle */
.parchment {
  position: absolute; top: 380px; left: -60px; width: 920px; height: 610px;
  background: #ffffff;
  border: 6px dashed ${escHtml(primary)}44;
  border-radius: 36px;
  transform: rotate(-6deg);
  box-shadow: 0 18px 42px rgba(24,21,18,0.08);
}
/* Decorative starburst accent */
.sparkle-1 {
  position: absolute; top: 90px; right: 56px; font-size: 58px; color: ${escHtml(primary)};
  opacity: 0.9; transform: rotate(12deg);
}
.sparkle-2 {
  position: absolute; bottom: 260px; right: 64px; font-size: 52px; color: ${escHtml(secondary)};
  opacity: 0.85; transform: rotate(-14deg);
}
.header {
  position: relative; z-index: 5; padding: 44px 48px 0; max-width: 550px;
}
.brand-wordmark {
  font-size: 68px; line-height: 0.96; font-weight: 900; text-transform: uppercase;
  letter-spacing: -0.02em; color: ${escHtml(primary)};
  -webkit-text-stroke: 8px #ffffff; paint-order: stroke fill;
  filter: drop-shadow(0 6px 10px rgba(0,0,0,0.22));
  margin-bottom: 14px;
}
.status-banner {
  display: inline-block; background: ${escHtml(secondary)}; color: #ffffff;
  font-family: "Arial Narrow", "Impact", "Segoe UI", sans-serif;
  font-size: 28px; font-weight: 900; letter-spacing: 0.04em; text-transform: uppercase;
  padding: 9px 18px; border-radius: 10px; border: 4px solid #ffffff;
  box-shadow: 0 8px 18px rgba(0,0,0,0.2);
}
.stage {
  position: relative; z-index: 4; width: 100%; height: 1120px;
}
.item-block {
  position: absolute; display: flex; flex-direction: column; align-items: center; gap: 10px;
}
.photo-frame {
  position: relative; border-radius: 30px; overflow: visible;
}
.photo-frame img {
  display: block; border-radius: 30px; border: 7px solid #ffffff;
  box-shadow: 0 20px 40px rgba(24,21,18,0.24);
  object-fit: cover; background: #fff;
}
.comic-badge {
  position: absolute; top: -20px; left: -18px; z-index: 8;
  background: #ffffff; border: 5px solid ${escHtml(secondary)};
  border-radius: 999px; padding: 8px 20px;
  font-size: 26px; font-weight: 900; text-transform: uppercase;
  transform: rotate(-8deg);
  box-shadow: 0 8px 18px rgba(0,0,0,0.22);
}
.slot-three-top .comic-badge,
.slot-two-top .comic-badge {
  left: auto; right: -14px; transform: rotate(7deg);
}
.item-label {
  font-family: "Arial Black", "Impact", sans-serif;
  font-size: 34px; line-height: 1.04; font-weight: 900; text-transform: uppercase;
  text-align: center; color: #ffffff; max-width: 440px;
  -webkit-text-stroke: 7px var(--label-stroke); paint-order: stroke fill;
  filter: drop-shadow(0 5px 0 rgba(0,0,0,0.22));
}
/* 1-Item Hero Layout */
.slot-single { top: 44px; left: 50%; transform: translateX(-50%); }
.slot-single .photo-frame img { width: 840px; height: 670px; }
.slot-single .item-label { font-size: 52px; max-width: 880px; }

/* 2-Item Diagonal Z-Flow */
.slot-two-top { top: 10px; right: 52px; }
.slot-two-top .photo-frame img { width: 510px; height: 400px; }
.slot-two-bot { bottom: 165px; left: 52px; }
.slot-two-bot .photo-frame img { width: 520px; height: 400px; }

/* 3-Item Popeyes-Style Z-Flow */
.slot-three-top { top: -150px; right: 44px; }
.slot-three-top .photo-frame img { width: 430px; height: 325px; }
.slot-three-mid { top: 245px; left: 48px; }
.slot-three-mid .photo-frame img { width: 490px; height: 335px; }
.slot-three-bot { bottom: 155px; right: 44px; }
.slot-three-bot .photo-frame img { width: 450px; height: 310px; }

.bottom-bar {
  position: absolute; bottom: 34px; left: 48px; right: 48px; z-index: 9;
  display: flex; align-items: center; justify-content: space-between; gap: 18px;
}
.info-pill {
  background: #181512; color: #ffffff; font-family: "Segoe UI", system-ui, sans-serif;
  font-size: 24px; font-weight: 800; padding: 12px 24px; border-radius: 18px;
  border: 4px solid #ffffff; box-shadow: 0 10px 22px rgba(0,0,0,0.25);
}
.watermark {
  display: inline-flex; align-items: center; gap: 10px;
  font-family: "Arial Rounded MT Bold", "Segoe UI", sans-serif;
  font-size: 28px; font-weight: 900; color: #ffffff;
  -webkit-text-stroke: 3px #181512; paint-order: stroke fill;
  filter: drop-shadow(0 4px 8px rgba(0,0,0,0.32));
}
.wm-icon { width: 46px; height: 46px; border-radius: 50%; border: 3px solid #fff; }
</style></head>
<body>
  <div class="wave-top"></div>
  <div class="wave-bottom"></div>
  <div class="parchment"></div>
  <div class="sparkle-1">✦</div>
  <div class="sparkle-2">✺</div>

  <div class="header">
    <div class="brand-wordmark">${escHtml(slide.brandName || "BrandBite")}</div>
    ${slide.statusBanner ? `<div class="status-banner">${escHtml(slide.statusBanner)}</div>` : ""}
  </div>

  <div class="stage">
    ${itemHtml}
  </div>

  <div class="bottom-bar">
    ${slide.bottomNote ? `<div class="info-pill">${escHtml(slide.bottomNote)}</div>` : `<div></div>`}
    ${buildWatermarkHtml(avatarUri, false)}
  </div>
</body></html>`;
}

async function renderSlidesToJpeg(slidesHtml, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  const pyScript = `
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

jobs = json.loads(sys.argv[1])
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1080, "height": 1440}, device_scale_factor=1)
    page = ctx.new_page()
    for job in jobs:
        page.set_content(Path(job["htmlPath"]).read_text("utf-8"), wait_until="load")
        page.wait_for_timeout(200)
        page.screenshot(path=job["outPath"], type="jpeg", quality=93)
        print("Rendered:", job["outPath"])
    browser.close()
`;
  const jobs = [];
  for (let i = 0; i < slidesHtml.length; i++) {
    const htmlPath = path.join(outDir, `._slide_${i + 1}.html`);
    await fs.writeFile(htmlPath, slidesHtml[i].html, "utf8");
    jobs.push({
      htmlPath,
      outPath: path.join(outDir, slidesHtml[i].filename),
    });
  }
  await execFileAsync("python3", ["-c", pyScript, JSON.stringify(jobs)], {
    timeout: 60000,
  });
  for (const job of jobs) {
    await fs.unlink(job.htmlPath).catch(() => {});
  }
  return jobs.map((j) => j.outPath);
}

async function buildSpecHtml(spec) {
  const avatarUri = await toDataUri("public/brandbite-avatar.png").catch(() => "");
  const out = [];
  for (let i = 0; i < spec.slides.length; i++) {
    const s = spec.slides[i];
    const filename = s.filename || `slide-${i + 1}.jpg`;
    if (s.type === "cover") {
      const mosaicImages = [];
      for (const img of s.mosaicImages || []) {
        try {
          mosaicImages.push(await toDataUri(img));
        } catch {
          // skip failed image
        }
      }
      const logos = [];
      for (const l of s.logos || []) {
        let logoUri = "";
        if (l.logo) {
          try {
            logoUri = await toDataUri(l.logo);
          } catch {
            logoUri = "";
          }
        }
        logos.push({ ...l, logoUri });
      }
      out.push({
        filename,
        html: renderCoverHtml({ ...s, mosaicImages, logos }, avatarUri),
      });
    } else {
      const items = [];
      for (const it of s.items || []) {
        const imageUri = await toDataUri(it.image);
        items.push({ ...it, imageUri });
      }
      out.push({
        filename,
        html: renderBrandPosterHtml({ ...s, items }, avatarUri),
      });
    }
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const isDemo = args.includes("--demo");
  const specIdx = args.indexOf("--spec");
  const outIdx = args.indexOf("--out-dir");
  const outDir = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : path.resolve("/tmp/brandbite-ig-posters");

  let spec;
  if (isDemo) {
    spec = {
      slides: [
        {
          type: "cover",
          filename: "demo-slide-1-cover.jpg",
          kicker: "THE DAILY BITE",
          titleLines: ["Fast Food &", "Snack News!"],
          mosaicImages: [
            "public/images/reviews/entenmanns-hot-cocoa-marshmallow-donuts-review-2026.jpg",
            "public/images/reviews/entenmanns-hot-cocoa-marshmallow-donuts-review-2026-ig-2.jpg",
            "public/images/reviews/entenmanns-hot-cocoa-marshmallow-donuts-review-2026-ig-3.jpg",
            "https://cdn.shopify.com/s/files/1/0092/2815/7033/products/salt-and-straw_strawberry-coconut-water-sherbert_1.png?width=800",
            "https://cdn.shopify.com/s/files/1/0100/4575/1377/files/PDP-Gallery-Cookies_VGF_1.png?width=800",
            "https://cdn.shopify.com/s/files/1/0100/4575/1377/files/PDP-Gallery-Caramel-1.png?width=800",
          ],
          logos: [
            { name: "Entenmann's", accentColor: "#b91c1c" },
            { name: "Levain Bakery", accentColor: "#1d4ed8" },
            { name: "Salt & Straw", accentColor: "#15803d" },
            { name: "Crumbl", accentColor: "#db2777" },
            { name: "Ben & Jerry's", accentColor: "#0284c7" },
            { name: "Trader Joe's", accentColor: "#c2410c" },
          ],
        },
        {
          type: "brand-poster",
          filename: "demo-slide-2-levain.jpg",
          brandName: "Levain Bakery",
          accentColor: "#1d4ed8",
          secondaryColor: "#0f766e",
          statusBanner: "IN BAKERIES & NATIONWIDE NOW!",
          bottomNote: "★ Track & Rate Every Cookie on eatbrandbite.com",
          items: [
            {
              name: "Vegan & GF Chocolate Chip Walnut",
              badge: "VEGAN + GF!",
              image: "https://cdn.shopify.com/s/files/1/0100/4575/1377/files/PDP-Gallery-Cookies_VGF_1.png?width=800",
            },
            {
              name: "Caramel Coconut Chocolate Chip",
              badge: "FAN FAVE!",
              image: "https://cdn.shopify.com/s/files/1/0100/4575/1377/files/PDP-Gallery-Caramel-1.png?width=800",
            },
            {
              name: "Classic Black & White Cookie",
              badge: "NYC STAPLE!",
              image: "https://cdn.shopify.com/s/files/1/0100/4575/1377/files/PDP-Gallery-Cookies_B_W_1_ea4f1092-be53-4080-90cc-5a2747226bb5.png?width=800",
            },
          ],
        },
      ],
    };
  } else if (specIdx >= 0 && args[specIdx + 1]) {
    spec = JSON.parse(await fs.readFile(path.resolve(args[specIdx + 1]), "utf8"));
  } else {
    console.error("Provide --spec <file.json> or --demo");
    process.exit(1);
  }

  const renderedHtml = await buildSpecHtml(spec);
  const paths = await renderSlidesToJpeg(renderedHtml, outDir);
  console.log("Generated", paths.length, "3:4 IG poster slide(s) in", outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
