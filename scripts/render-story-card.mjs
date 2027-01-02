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
    .replace(/[,:;—–&-]+$/, "")
    .replace(/\s+\b(?:a|an|and|at|by|for|from|in|of|on|or|the|to|with|over|into|through)$/i, "")
    .replace(/[,:;—–&-]+$/, "")
    .trim();
  if (!/[.!?]$/.test(out)) {
    if (out.length + 1 > maxChars) {
      out = out.slice(0, Math.max(10, maxChars - 1)).replace(/\s+\S*$/, "").replace(/[,:;—–&-]+$/, "").trim();
    }
    out += "…";
  }
  return out;
}

export function formatStoryHeadline(title = "", badgeText = "") {
  let displayTitle = stripEmojiAndControl(title || "");
  if (badgeText === "THE DAILY BITE") {
    displayTitle = displayTitle.replace(/^The Daily Bite:\s*/i, "");
  }
  // Remove redundant "(2026)" / "(2027)" and fix any stray space before punctuation (e.g. "Line : ")
  displayTitle = displayTitle
    .replace(/\s*\(202\d\)/g, "")
    .replace(/\s+([:,;.!?])/g, "$1")
    .replace(
      /:\s*(?:Flavor|Flavors|Price|Prices|Details?|Dates?|Menu|Availability|Review|Guide)(?:\s*(?:&|and)\s*(?:Flavor|Flavors|Price|Prices|Details?|Dates?|Menu|Availability|Review|Guide))*\s*$/i,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
  return displayTitle;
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
          "User-Agent": "Mozilla/5.0 (compatible; BrandBite-StoryRendererBot/1.0)",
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
  category = "",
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

  const badgeText = pickBadgeLabel({ type, isCrossover, title, brand });
  let cleanBrand = stripEmojiAndControl(brand || "BrandBite").toUpperCase().slice(0, 34);
  if (cleanBrand === badgeText && category) {
    cleanBrand = stripEmojiAndControl(category).toUpperCase().slice(0, 34);
  }

  // Clean headline: strip redundant "(2026)" / trailing SEO suffixes & fix punctuation spacing
  const displayTitle = formatStoryHeadline(title, badgeText);

  const headlineLines = wrapText(displayTitle, 26, 3);
  const summarySource =
    stripEmojiAndControl(subtitle) ||
    stripEmojiAndControl(quickFacts?.dietaryNote) ||
    "Full flavor lineup, prices, and official brand links now live on BrandBite.";
  const summaryLines = wrapText(summarySource, 48, 4);
  const chips = buildStoryChips(quickFacts, `${displayTitle} ${summarySource}`);

  // Magazine-cover 9:16 layout (Eater / Complex / Infatuation editorial style):
  // - Edge-to-edge full-width 16:9 hero photo (x=0..1080, y=288..896) so food dominates & press graphics never crop
  // - Zero fake buttons or tappable-looking pills anywhere (pure print-editorial typography & hairline rules)
  const photoY = 288;
  const photoH = 608; // exact 16:9 at 1080px wide
  const eyebrowY = 988;
  const headlineStartY = 1068;
  const headlineLineHeight = 76;
  const headlineBlockH = headlineLines.length * headlineLineHeight;
  const summaryStartY = headlineStartY + headlineBlockH + 26;
  const summaryLineHeight = 48;
  const metaLineY = summaryStartY + summaryLines.length * summaryLineHeight + 34;
  const footerRuleY = 1618;

  // Plain editorial metadata line (no fake tappable chip pills)
  const metaInline = chips.map((c) => c.label).join("   •   ");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <defs>
    <linearGradient id="canvasBg" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0%" stop-color="#0A0E17" />
      <stop offset="55%" stop-color="#111827" />
      <stop offset="100%" stop-color="#090C14" />
    </linearGradient>
    <linearGradient id="photoTopScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0A0E17" stop-opacity="0.55" />
      <stop offset="100%" stop-color="#0A0E17" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="photoBottomScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0E1422" stop-opacity="0" />
      <stop offset="70%" stop-color="#0E1422" stop-opacity="0.65" />
      <stop offset="100%" stop-color="#101725" stop-opacity="1" />
    </linearGradient>
    <clipPath id="photoClip">
      <rect x="0" y="${photoY}" width="1080" height="${photoH}" />
    </clipPath>
    <clipPath id="avatarClip">
      <circle cx="90" cy="222" r="28" />
    </clipPath>
  </defs>

  <!-- Midnight Ink Editorial Canvas -->
  <rect width="1080" height="1920" fill="url(#canvasBg)" />

  <!-- Minimalist Magazine Masthead (safely below IG Stories top chrome; zero button pills) -->
  ${
    avatarDataUri
      ? `<image href="${avatarDataUri}" x="62" y="194" width="56" height="56" clip-path="url(#avatarClip)" preserveAspectRatio="xMidYMid slice" />`
      : `<circle cx="90" cy="222" r="28" fill="#FF385C" />`
  }
  <text x="134" y="232" font-family="Plus Jakarta Sans" font-weight="800" font-size="30" fill="#F8FAFC" letter-spacing="1.4">BRANDBITE</text>
  <text x="1016" y="232" text-anchor="end" font-family="Plus Jakarta Sans" font-weight="800" font-size="24" letter-spacing="2.8" fill="#FF5A79">${escXml(badgeText)}</text>

  <!-- Edge-to-Edge Full-Width 16:9 Real Product Photo -->
  <image href="${photoDataUri}" x="0" y="${photoY}" width="1080" height="${photoH}" clip-path="url(#photoClip)" preserveAspectRatio="xMidYMid slice" />
  <rect x="0" y="${photoY}" width="1080" height="90" fill="url(#photoTopScrim)" />
  <rect x="0" y="${photoY + photoH - 180}" width="1080" height="182" fill="url(#photoBottomScrim)" />

  <!-- Brand Eyebrow (clean tracked uppercase) -->
  <text x="64" y="${eyebrowY}" font-family="Plus Jakarta Sans" font-weight="800" font-size="25" letter-spacing="2.6" fill="#FF5A79">${escXml(cleanBrand)}</text>

  <!-- Electric Coral Vertical Newsroom Bar + Bold Tight-Led Editorial Headline -->
  <rect x="64" y="${headlineStartY - 52}" width="7" height="${headlineBlockH - 4}" rx="3.5" fill="#FF385C" />
  ${headlineLines
    .map(
      (line, idx) =>
        `<text x="92" y="${headlineStartY + idx * headlineLineHeight}" font-family="Plus Jakarta Sans" font-weight="800" font-size="62" letter-spacing="-1.2" fill="#FFFFFF">${escXml(line)}</text>`
    )
    .join("\n  ")}

  <!-- Crisp Editorial Subhead / Key Takeaway -->
  ${summaryLines
    .map(
      (line, idx) =>
        `<text x="64" y="${summaryStartY + idx * summaryLineHeight}" font-family="Plus Jakarta Sans" font-weight="500" font-size="34" fill="#CBD5E1">${escXml(line)}</text>`
    )
    .join("\n  ")}

  <!-- Pure-Typography Quick Fact Callout (zero fake chip/button boxes) -->
  ${
    metaInline && metaLineY < footerRuleY - 40
      ? `<circle cx="72" cy="${metaLineY - 8}" r="6" fill="#FF385C" />
  <text x="92" y="${metaLineY}" font-family="Plus Jakarta Sans" font-weight="700" font-size="24" letter-spacing="1.6" fill="#94A3B8">${escXml(metaInline)}</text>`
      : ""
  }

  <!-- Minimalist Print-Editorial Hairline Footer (clearly non-interactive; zero fake button) -->
  <line x1="64" y1="${footerRuleY}" x2="1016" y2="${footerRuleY}" stroke="#334155" stroke-width="2" />
  <text x="64" y="${footerRuleY + 52}" font-family="Plus Jakarta Sans" font-weight="700" font-size="23" letter-spacing="2.2" fill="#94A3B8">FULL DETAILS VIA LINK IN BIO</text>
  <text x="1016" y="${footerRuleY + 52}" text-anchor="end" font-family="Plus Jakarta Sans" font-weight="800" font-size="24" letter-spacing="1.4" fill="#FF5A79">EATBRANDBITE.COM</text>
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
    category: art.category,
    type: art.type,
    isCrossover: art.isCrossover,
    imageUrl: art.image,
    quickFacts: art.quickFacts || {},
    outPath,
  });
  const bytes = fs.statSync(saved).size;
  console.log(`✅ Rendered 1080x1920 IG Story Card (${Math.round(bytes / 1024)} KB) -> ${saved}`);
}
