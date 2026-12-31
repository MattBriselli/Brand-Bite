#!/usr/bin/env node
/**
 * Renders a crisp 1080x1920 (9:16) BrandBite Editorial Instagram Story Card
 * combining the real sourced product photo with bold typography, brand eyebrow,
 * key specifics (price/code/dairy-free watch), and a link-in-bio CTA.
 *
 * Output is written to public/story-latest.png (single rolling file; zero repo bloat)
 * so Cloudflare Workers serves it at https://eatbrandbite.com/story-latest.png for
 * Instagram Graph API (`media_type=STORIES`) publishing.
 *
 * Usage:
 *   node scripts/render-story-card.mjs --slug <slug> [--out public/story-latest.png]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FONTS_DIR = path.join(ROOT, "scripts/fonts");
const DEFAULT_OUT = path.join(ROOT, "public/story-latest.png");

function stripEmojiAndControl(str) {
  return String(str || "")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(text, maxCharsPerLine, maxLines) {
  const clean = stripEmojiAndControl(text);
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines = [];
  let current = "";

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          // Finish cleanly without dangling prepositions
          lines[maxLines - 1] = tidyTruncatedLine(lines[maxLines - 1], maxCharsPerLine);
          return lines;
        }
        current = word;
      } else {
        lines.push(word.slice(0, maxCharsPerLine - 1) + "…");
        if (lines.length === maxLines) return lines;
        current = "";
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function tidyTruncatedLine(line, maxChars) {
  let out = String(line || "")
    .replace(/[,:;—–-]+$/, "")
    .replace(/\s+\b(?:a|an|and|at|by|for|from|in|of|on|or|the|to|with|over|into)$/i, "")
    .trim();
  if (!/[.!?]$/.test(out)) {
    if (out.length + 1 > maxChars) {
      out = out.slice(0, Math.max(10, maxChars - 1)).replace(/\s+\S*$/, "").trim();
    }
    out += "…";
  }
  return out;
}

function pickBadgeLabel({ type, isCrossover, title, brand }) {
  if (isCrossover) return "BRAND COLLAB";
  if (/^the daily bite/i.test(title || "") || /^the daily bite/i.test(brand || "")) {
    return "THE DAILY BITE";
  }
  const t = String(type || "").toLowerCase();
  if (t.includes("deal")) return "DEAL ALERT";
  if (t.includes("limited") || t.includes("lto")) return "LIMITED TIME";
  if (t.includes("review")) return "TASTE TEST";
  if (t.includes("drop")) return "NEW DROP";
  return "FOOD NEWS";
}

function buildStoryChips(quickFacts = {}, fullText = "") {
  const chips = [];
  if (quickFacts?.promoCode && !/none|n\/a|not required/i.test(quickFacts.promoCode)) {
    chips.push({ label: `CODE: ${stripEmojiAndControl(quickFacts.promoCode).slice(0, 22)}`, accent: true });
  }
  if (quickFacts?.price && !/varies|tbd|not/i.test(quickFacts.price)) {
    chips.push({ label: `PRICE: ${stripEmojiAndControl(quickFacts.price).slice(0, 22)}`, accent: false });
  }
  if (/\boat\s*milk\b/i.test(`${quickFacts?.dietaryNote || ""} ${fullText}`)) {
    chips.push({ label: "OAT MILK OPTIONS", accent: false });
  } else if (/\bdairy[- ]free|plant[- ]based\b/i.test(`${quickFacts?.dietaryNote || ""} ${fullText}`)) {
    chips.push({ label: "DAIRY-FREE OPTIONS", accent: false });
  }
  return chips.slice(0, 2);
}

async function fetchImageAsDataUri(imageUrl) {
  const wsrvFallback = `https://wsrv.nl/?url=${encodeURIComponent(
    imageUrl.replace(/^https?:\/\//i, "")
  )}&w=1080&h=608&fit=cover&output=jpg&q=92`;

  // Prefer wsrv.nl pre-cropped 16:9 JPEG so resvg always gets a clean JPEG (never WebP/AVIF)
  const urlsToTry = [wsrvFallback, imageUrl];
  let lastErr = "no image URL";

  for (const url of urlsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; BrandBiteStoryRenderer/1.0)",
          Accept: "image/jpeg,image/png,*/*",
        },
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status} (${url})`;
        continue;
      }
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 4096) {
        lastErr = `Tiny image (${buf.length} bytes)`;
        continue;
      }
      // Verify JPEG or PNG magic bytes so resvg-js always decodes cleanly
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      if (!isJpeg && !isPng) {
        lastErr = `Unsupported image encoding (${ct || "unknown"}) for resvg`;
        continue;
      }
      const mime = isPng ? "image/png" : "image/jpeg";
      return `data:${mime};base64,${buf.toString("base64")}`;
    } catch (err) {
      lastErr = err?.message || String(err);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`Failed to fetch Story hero image: ${lastErr}`);
}

function loadAvatarDataUri() {
  const pngPath = path.join(ROOT, "public/brandbite-avatar.png");
  if (!fs.existsSync(pngPath)) return null;
  const buf = fs.readFileSync(pngPath);
  return `data:image/png;base64,${buf.toString("base64")}`;
}

export async function renderStoryCard({
  title,
  subtitle = "",
  brand = "BrandBite",
  type = "News",
  isCrossover = false,
  imageUrl,
  quickFacts = {},
  outPath = DEFAULT_OUT,
}) {
  if (!imageUrl) {
    throw new Error("renderStoryCard requires imageUrl");
  }

  const photoDataUri = await fetchImageAsDataUri(imageUrl);
  const avatarDataUri = loadAvatarDataUri();

  const cleanBrand = stripEmojiAndControl(brand || "BrandBite").toUpperCase().slice(0, 34);
  const badgeText = pickBadgeLabel({ type, isCrossover, title, brand });

  // Clean headline: strip redundant "(2026)" or "The Daily Bite: " prefix when eyebrow already shows it
  let displayTitle = stripEmojiAndControl(title || "");
  if (badgeText === "THE DAILY BITE") {
    displayTitle = displayTitle.replace(/^The Daily Bite:\s*/i, "");
  }
  displayTitle = displayTitle.replace(/\s*\(202\d\)\s*/g, " ").replace(/\s+/g, " ").trim();

  const headlineLines = wrapText(displayTitle, 29, 3);
  const summarySource =
    stripEmojiAndControl(subtitle) ||
    stripEmojiAndControl(quickFacts?.dietaryNote) ||
    "Full flavor lineup, prices, and official brand links now live on BrandBite.";
  const summaryLines = wrapText(summarySource, 52, 3);
  const chips = buildStoryChips(quickFacts, `${displayTitle} ${summarySource}`);

  // Vertical layout math (1080x1920, keeping y<180 and y>1720 clear of IG UI overlays)
  // 16:9 hero photo card: y=292..832 (960x540) — prevents cropping wide press graphics
  const eyebrowY = 918;
  const headlineStartY = 994;
  const headlineLineHeight = 72;
  const summaryStartY = headlineStartY + headlineLines.length * headlineLineHeight + 28;
  const summaryLineHeight = 48;
  const chipsY = summaryStartY + summaryLines.length * summaryLineHeight + 34;
  const ctaY = 1585;

  // Dynamic pill widths
  const badgeWidth = Math.max(210, badgeText.length * 16.5 + 58);
  const badgeX = 1020 - badgeWidth;

  let chipOffsetX = 64;
  const chipSvg = chips
    .map((chip) => {
      const w = Math.min(450, Math.max(190, chip.label.length * 15.2 + 54));
      const x = chipOffsetX;
      chipOffsetX += w + 18;
      const fill = chip.accent ? "#FF385C" : "#1E293B";
      const stroke = chip.accent ? "#FF5A79" : "#334155";
      const textFill = chip.accent ? "#FFFFFF" : "#E2E8F0";
      return `
    <rect x="${x}" y="${chipsY}" width="${w}" height="56" rx="28" fill="${fill}" stroke="${stroke}" stroke-width="2" />
    <text x="${x + w / 2}" y="${chipsY + 36}" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="700" font-size="22" letter-spacing="0.8" fill="${textFill}">${escXml(chip.label)}</text>`;
    })
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="canvasBg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#0B1120" />
      <stop offset="55%" stop-color="#111827" />
      <stop offset="100%" stop-color="#090D18" />
    </linearGradient>
    <radialGradient id="coralGlow" cx="50%" cy="28%" r="52%">
      <stop offset="0%" stop-color="#FF385C" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#FF385C" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="ctaGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#FF385C" />
      <stop offset="100%" stop-color="#E11D48" />
    </linearGradient>
    <linearGradient id="photoFade" x1="0" y1="0.72" x2="0" y2="1">
      <stop offset="0%" stop-color="#0B1120" stop-opacity="0" />
      <stop offset="100%" stop-color="#0B1120" stop-opacity="0.32" />
    </linearGradient>
    <clipPath id="photoClip">
      <rect x="60" y="292" width="960" height="540" rx="34" />
    </clipPath>
    <clipPath id="avatarClip">
      <circle cx="102" cy="222" r="38" />
    </clipPath>
  </defs>

  <!-- Midnight Ink House Uniform Canvas -->
  <rect width="1080" height="1920" fill="url(#canvasBg)" />
  <rect width="1080" height="1920" fill="url(#coralGlow)" />

  <!-- Top Brand Header Bar (safely below IG Stories top chrome) -->
  ${
    avatarDataUri
      ? `<image href="${avatarDataUri}" x="64" y="184" width="76" height="76" clip-path="url(#avatarClip)" preserveAspectRatio="xMidYMid slice" />`
      : `<circle cx="102" cy="222" r="38" fill="#FF385C" />`
  }
  <text x="158" y="218" font-family="Plus Jakarta Sans" font-weight="800" font-size="34" fill="#FFFFFF" letter-spacing="-0.4">BrandBite</text>
  <text x="158" y="250" font-family="Plus Jakarta Sans" font-weight="500" font-size="22" fill="#94A3B8">eatbrandbite.com</text>

  <!-- Electric Coral Category / Type Pill -->
  <rect x="${badgeX}" y="192" width="${badgeWidth}" height="58" rx="29" fill="#FF385C" />
  <text x="${badgeX + badgeWidth / 2}" y="229" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="23" letter-spacing="1.4" fill="#FFFFFF">${escXml(badgeText)}</text>

  <!-- Full-Bleed 16:9 Real Product Photo Frame -->
  <rect x="58" y="290" width="964" height="544" rx="36" fill="#1E293B" />
  <image href="${photoDataUri}" x="60" y="292" width="960" height="540" clip-path="url(#photoClip)" preserveAspectRatio="xMidYMid slice" />
  <rect x="60" y="292" width="960" height="540" rx="34" fill="url(#photoFade)" />
  <rect x="60" y="292" width="960" height="540" rx="34" fill="none" stroke="#334155" stroke-width="3" />

  <!-- Brand Eyebrow -->
  <circle cx="74" cy="${eyebrowY - 9}" r="7" fill="#FF385C" />
  <text x="96" y="${eyebrowY}" font-family="Plus Jakarta Sans" font-weight="800" font-size="26" letter-spacing="1.8" fill="#FF5A79">${escXml(cleanBrand)}</text>

  <!-- Bold Editorial Headline -->
  ${headlineLines
    .map(
      (line, idx) =>
        `<text x="64" y="${headlineStartY + idx * headlineLineHeight}" font-family="Plus Jakarta Sans" font-weight="800" font-size="56" letter-spacing="-0.8" fill="#F8FAFC">${escXml(line)}</text>`
    )
    .join("\n  ")}

  <!-- Concrete Value Takeaway -->
  ${summaryLines
    .map(
      (line, idx) =>
        `<text x="64" y="${summaryStartY + idx * summaryLineHeight}" font-family="Plus Jakarta Sans" font-weight="500" font-size="33" fill="#CBD5E1">${escXml(line)}</text>`
    )
    .join("\n  ")}

  <!-- Optional Quick Fact Pills (Promo Code / Price / Oat Milk Watch) -->
  ${chipsY < ctaY - 76 ? chipSvg : ""}

  <!-- Bottom CTA Bar (safely above IG Stories reply bar) -->
  <rect x="60" y="${ctaY}" width="960" height="94" rx="47" fill="url(#ctaGrad)" />
  <text x="540" y="${ctaY + 58}" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="30" fill="#FFFFFF" letter-spacing="0.2">Full breakdown &amp; official links in bio  •  eatbrandbite.com</text>
</svg>
`;

  const tmpSvg = path.join(os.tmpdir(), `brandbite-story-${Date.now()}.svg`);
  fs.writeFileSync(tmpSvg, svg, "utf8");
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });

  const fontArgs = [];
  for (const weight of ["500", "700", "800"]) {
    const f = path.join(FONTS_DIR, `PlusJakartaSans-${weight}.ttf`);
    if (fs.existsSync(f)) fontArgs.push("--font-file", f);
  }

  try {
    execFileSync(
      "npx",
      [
        "-y",
        "@resvg/resvg-js-cli",
        "--no-system-font",
        ...fontArgs,
        "--font-default-family",
        "Plus Jakarta Sans",
        "--fit-width",
        "1080",
        tmpSvg,
        path.resolve(outPath),
      ],
      { stdio: "pipe" }
    );
  } finally {
    fs.rmSync(tmpSvg, { force: true });
  }

  return path.resolve(outPath);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const slugIdx = args.indexOf("--slug");
  const outIdx = args.indexOf("--out");
  const slug = slugIdx >= 0 ? args[slugIdx + 1] : null;
  const outPath = outIdx >= 0 ? args[outIdx + 1] : DEFAULT_OUT;

  const originals = JSON.parse(
    fs.readFileSync(path.join(ROOT, "src/data/auto-originals.json"), "utf8")
  );
  const art = slug ? originals.find((o) => o.slug === slug) : originals[0];
  if (!art) {
    console.error(`❌ Article not found for slug=${slug}`);
    process.exit(1);
  }

  const saved = await renderStoryCard({
    title: art.title,
    subtitle: art.subtitle || art.excerpt,
    brand: art.brand,
    type: art.type,
    isCrossover: art.isCrossover,
    imageUrl: art.image,
    quickFacts: art.quickFacts || {},
    outPath,
  });
  const bytes = fs.statSync(saved).size;
  console.log(`✅ Rendered 1080x1920 IG Story Card (${Math.round(bytes / 1024)} KB) -> ${saved}`);
}
