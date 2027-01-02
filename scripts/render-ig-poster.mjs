#!/usr/bin/env node
/**
 * Render a readable, branded BrandBite Instagram Feed (4:5, 1080x1350) or
 * Story (9:16, 1080x1920) news-poster card over a REAL product photograph.
 *
 * Uses `sharp` + crisp SVG text overlay — zero AI-generated imagery.
 *
 * CLI usage:
 *   node scripts/render-ig-poster.mjs \
 *     --image public/images/reviews/girl-scout-cookies-2027-lineup.jpg \
 *     --badge "COMING SOON" \
 *     --brand "GIRL SCOUT COOKIES" \
 *     --title "2027 Lineup: New Vegan Sparkables & Dog Cookies" \
 *     --format feed \
 *     --out /tmp/poster.jpg
 */

import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapHeadline(text, maxCharsPerLine = 26, maxLines = 3) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 2) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,!?:;\s]*$/, "") + "…";
  }
  return lines;
}

export async function renderBrandBitePoster({
  imageInput,
  title,
  brand = "",
  badge = "NEW DROP",
  subline = "Full details & official links via link in bio",
  format = "feed", // "feed" (1080x1350) | "story" (1080x1920)
  outputPath,
}) {
  const isStory = format === "story";
  const width = 1080;
  const height = isStory ? 1920 : 1350;

  let imgBuffer;
  if (Buffer.isBuffer(imageInput)) {
    imgBuffer = imageInput;
  } else if (/^https?:\/\//i.test(String(imageInput))) {
    const res = await fetch(String(imageInput), {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; BrandBite-PosterBot/1.0)" },
    });
    if (!res.ok) throw new Error(`Failed to fetch poster image (${res.status})`);
    imgBuffer = Buffer.from(await res.arrayBuffer());
  } else {
    imgBuffer = await fs.readFile(String(imageInput));
  }

  const lines = wrapHeadline(title, isStory ? 22 : 26, 3);
  const badgeText = String(badge || "NEW DROP").toUpperCase().slice(0, 22);
  const brandText = String(brand || "").toUpperCase().slice(0, 32);

  const fontSize = isStory ? 66 : 58;
  const lineHeight = Math.round(fontSize * 1.16);
  const footerY = height - (isStory ? 120 : 72);
  const sublineY = footerY - (isStory ? 76 : 56);
  const headlineStartY = sublineY - (lines.length - 1) * lineHeight - 54;
  const brandY = headlineStartY - 58;
  const badgeY = isStory ? 120 : 54;
  const badgeWidth = Math.max(210, badgeText.length * 18 + 56);

  const headlineTspans = lines
    .map(
      (line, idx) =>
        `<tspan x="64" dy="${idx === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`
    )
    .join("");

  const overlaySvg = `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="topScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0a0d14" stop-opacity="0.62" />
      <stop offset="28%" stop-color="#0a0d14" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="bottomScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0a0d14" stop-opacity="0" />
      <stop offset="45%" stop-color="#0a0d14" stop-opacity="0.72" />
      <stop offset="100%" stop-color="#0a0d14" stop-opacity="0.96" />
    </linearGradient>
  </defs>

  <rect x="0" y="0" width="${width}" height="${Math.round(height * 0.3)}" fill="url(#topScrim)" />
  <rect x="0" y="${Math.round(height * 0.42)}" width="${width}" height="${Math.round(height * 0.58)}" fill="url(#bottomScrim)" />

  <!-- Top-left status pill -->
  <rect x="64" y="${badgeY}" width="${badgeWidth}" height="52" rx="26" fill="#dc2626" />
  <text x="${64 + badgeWidth / 2}" y="${badgeY + 34}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800" letter-spacing="2" fill="#ffffff">${escapeXml(badgeText)}</text>

  <!-- Brand eyebrow -->
  ${
    brandText
      ? `<text x="64" y="${brandY}" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="800" letter-spacing="3" fill="#facc15">${escapeXml(brandText)}</text>`
      : ""
  }

  <!-- Bold readable headline -->
  <text x="64" y="${headlineStartY}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="900" fill="#ffffff">${headlineTspans}</text>

  <!-- Subline -->
  <text x="64" y="${sublineY}" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="600" fill="#e2e8f0">${escapeXml(subline)}</text>

  <!-- BrandBite footer bar -->
  <line x1="64" y1="${footerY - 26}" x2="${width - 64}" y2="${footerY - 26}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2" />
  <text x="64" y="${footerY + 12}" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="900" letter-spacing="1.5" fill="#ffffff">BRAND<tspan fill="#f87171">BITE</tspan></text>
  <text x="${width - 64}" y="${footerY + 12}" text-anchor="end" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700" fill="#cbd5e1">eatbrandbite.com</text>
</svg>`.trim();

  const composed = await sharp(imgBuffer)
    .resize(width, height, { fit: "cover", position: "attention" })
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();

  if (outputPath) {
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, composed);
  }
  return composed;
}

// CLI entrypoint
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = {};
  for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i]?.replace(/^--/, "");
    const val = process.argv[i + 1];
    if (key && val !== undefined) args[key] = val;
  }
  if (!args.image || !args.title || !args.out) {
    console.error("Usage: node scripts/render-ig-poster.mjs --image <path|url> --title <text> --out <file.jpg> [--brand <name>] [--badge <text>] [--format feed|story]");
    process.exit(1);
  }
  renderBrandBitePoster({
    imageInput: args.image,
    title: args.title,
    brand: args.brand || "",
    badge: args.badge || "NEW DROP",
    format: args.format || "feed",
    outputPath: args.out,
  })
    .then(() => console.log(`✅ Rendered BrandBite IG poster -> ${args.out}`))
    .catch((err) => {
      console.error("❌ Poster render failed:", err.message);
      process.exit(1);
    });
}
