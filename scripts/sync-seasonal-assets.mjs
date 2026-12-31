#!/usr/bin/env node
/**
 * Syncs all static BrandBite seasonal logo/avatar assets with src/config/seasonal-theme.ts:
 *  - src/app/icon.svg
 *  - public/brandbite-avatar.svg
 *  - public/brandbite-avatar.png (1024x1024 high-res raster via @resvg/resvg-js-cli)
 *
 * Usage:
 *   node scripts/sync-seasonal-assets.mjs                   # sync from ACTIVE_SEASONAL_THEME
 *   node scripts/sync-seasonal-assets.mjs --theme winter    # override theme
 *   node scripts/sync-seasonal-assets.mjs --preview winter /tmp/winter-avatar.png
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const THEME_TO_HAT = {
  classic: "none",
  "new-years": "party-hat",
  winter: "beanie",
  christmas: "santa-hat",
  valentines: "none",
  spring: "none",
  summer: "none",
  halloween: "none",
};

export function readActiveSeasonalTheme() {
  const raw = fs.readFileSync(path.join(ROOT, "src/config/seasonal-theme.ts"), "utf8");
  const active = raw.match(/export const ACTIVE_SEASONAL_THEME[^=]*=\s*"([^"]+)"/)?.[1] || "classic";
  const exp = raw.match(/export const SEASONAL_THEME_EXPIRES_AT[^=]*=\s*"([^"]+)"/)?.[1] || null;
  const fallback = raw.match(/export const SEASONAL_THEME_FALLBACK[^=]*=\s*"([^"]+)"/)?.[1] || "classic";
  if (exp && /^\d{4}-\d{2}-\d{2}$/.test(exp)) {
    const [y, m, d] = exp.split("-").map(Number);
    const expMs = Date.UTC(y, m - 1, d, 23, 59, 59);
    if (Date.now() > expMs) return fallback;
  }
  return active;
}

function buildHatSvg(hat, { isAvatar = false } = {}) {
  const swHat = isAvatar ? 14 : 15;
  const swCuff = isAvatar ? 13 : 14;
  if (hat === "party-hat") {
    return `
      <!-- New Year's gold starburst sparkles & champagne confetti (cleanly clear of hat & bun) -->
      <path d="M92 134 L98 118 L104 134 L120 140 L104 146 L98 162 L92 146 L76 140 Z" fill="#fde047" stroke="#181512" stroke-width="5.5" stroke-linejoin="round" />
      <path d="M414 218 L419 204 L424 218 L438 223 L424 228 L419 242 L414 228 L400 223 Z" fill="#fef08a" stroke="#181512" stroke-width="5" stroke-linejoin="round" />
      <path d="M90 358 L95 345 L100 358 L113 363 L100 368 L95 381 L90 368 L77 363 Z" fill="#fde047" stroke="#181512" stroke-width="5" stroke-linejoin="round" />
      <circle cx="294" cy="108" r="10" fill="#fde047" stroke="#181512" stroke-width="5" />
      <circle cx="416" cy="350" r="10" fill="#facc15" stroke="#181512" stroke-width="5" />
      <circle cx="76" cy="218" r="7.5" fill="#fef08a" stroke="#181512" stroke-width="4.5" />

      <!-- Festive New Year's Party Hat perched on top-left of bun -->
      <path d="M126 184 L162 84 L236 164 Z" fill="#1e293b" stroke="#181512" stroke-width="${swHat}" stroke-linejoin="round" />
      <path d="M144 136 L204 128" stroke="#facc15" stroke-width="12" stroke-linecap="round" />
      <circle cx="174" cy="154" r="8" fill="#fde047" />
      <circle cx="152" cy="164" r="6.5" fill="#fde047" />
      <rect x="116" y="162" width="132" height="30" rx="15" transform="rotate(-11 182 177)" fill="#facc15" stroke="#181512" stroke-width="${swCuff}" />
      <circle cx="162" cy="78" r="20" fill="#fde047" stroke="#181512" stroke-width="13" />`;
  }
  if (hat === "beanie") {
    return `
      <!-- Crisp snowy winter snowflakes & drifting snow dots (cleanly clear of beanie & bun) -->
      <g stroke="#e0f2fe" stroke-width="7" stroke-linecap="round">
        <line x1="92" y1="124" x2="92" y2="160" />
        <line x1="76" y1="133" x2="108" y2="151" />
        <line x1="108" y1="133" x2="76" y2="151" />
        <line x1="422" y1="208" x2="422" y2="240" />
        <line x1="408" y1="216" x2="436" y2="232" />
        <line x1="436" y1="216" x2="408" y2="232" />
        <line x1="94" y1="348" x2="94" y2="376" />
        <line x1="82" y1="355" x2="106" y2="369" />
        <line x1="106" y1="355" x2="82" y2="369" />
      </g>
      <circle cx="92" cy="142" r="5" fill="#ffffff" />
      <circle cx="422" cy="224" r="4.5" fill="#ffffff" />
      <circle cx="94" cy="362" r="4" fill="#ffffff" />
      <circle cx="294" cy="112" r="10" fill="#ffffff" opacity="0.95" />
      <circle cx="416" cy="350" r="10" fill="#e0f2fe" opacity="0.95" />
      <circle cx="76" cy="224" r="7.5" fill="#ffffff" opacity="0.9" />
      <circle cx="332" cy="142" r="6.5" fill="#bae6fd" opacity="0.9" />

      <!-- Cozy Winter Knit Beanie -->
      <path d="M124 180 C130 110, 224 98, 244 166 Z" fill="#1e293b" stroke="#181512" stroke-width="${swHat}" stroke-linejoin="round" />
      <path d="M138 148 Q184 134 228 146" fill="none" stroke="#7dd3fc" stroke-width="12" stroke-linecap="round" />
      <rect x="114" y="160" width="136" height="34" rx="17" transform="rotate(-11 182 177)" fill="#f8fafc" stroke="#181512" stroke-width="${swCuff}" />
      <circle cx="176" cy="102" r="21" fill="#f8fafc" stroke="#181512" stroke-width="13" />`;
  }
  if (hat === "santa-hat") {
    return `
      <!-- Classic Holiday Santa Hat -->
      <path d="M128 182 C136 112, 206 86, 266 106 C284 112, 294 122, 290 130 C266 128, 244 144, 240 174 Z" fill="#881337" stroke="#181512" stroke-width="${swHat}" stroke-linejoin="round" />
      <rect x="114" y="162" width="136" height="34" rx="17" transform="rotate(-11 182 179)" fill="#ffffff" stroke="#181512" stroke-width="${swCuff}" />
      <circle cx="296" cy="126" r="22" fill="#ffffff" stroke="#181512" stroke-width="${swCuff}" />`;
  }
  return "";
}

function buildFaviconSvg(hat) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="64" height="64">
  <style>
    .badge-rim { stroke: #181512; }
    @media (prefers-color-scheme: dark) {
      .badge-rim { stroke: #fef3c7; }
    }
  </style>
  <defs>
    <radialGradient id="badge" cx="38%" cy="30%" r="72%">
      <stop offset="0%" stop-color="#ff5a79" />
      <stop offset="55%" stop-color="#ff385c" />
      <stop offset="100%" stop-color="#be123c" />
    </radialGradient>
    <clipPath id="badgeCircle">
      <circle cx="256" cy="256" r="244" />
    </clipPath>
    <mask id="chompMask">
      <rect width="512" height="512" fill="white" />
      <circle cx="428" cy="92" r="58" fill="black" />
      <circle cx="366" cy="52" r="42" fill="black" />
      <circle cx="464" cy="152" r="42" fill="black" />
    </mask>
  </defs>

  <g mask="url(#chompMask)" clip-path="url(#badgeCircle)">
    <circle cx="256" cy="256" r="244" fill="url(#badge)" />
    <circle cx="256" cy="256" r="235" fill="none" class="badge-rim" stroke-width="18" />
    <circle cx="428" cy="92" r="58" fill="none" class="badge-rim" stroke-width="32" />
    <circle cx="366" cy="52" r="42" fill="none" class="badge-rim" stroke-width="32" />
    <circle cx="464" cy="152" r="42" fill="none" class="badge-rim" stroke-width="32" />

    <g transform="translate(0, 14)">
      <path d="M118 254 C118 144, 394 144, 394 254 Z" fill="#fbbf24" stroke="#181512" stroke-width="16" stroke-linejoin="round" />
      <path d="M286 186 C322 192, 348 208, 360 232" fill="none" stroke="#fde68a" stroke-width="10" stroke-linecap="round" opacity="0.65" />
      <ellipse cx="272" cy="197" rx="14" ry="7.5" transform="rotate(8 272 197)" fill="#fffbeb" />
      <ellipse cx="322" cy="213" rx="13.5" ry="7" transform="rotate(20 322 213)" fill="#fffbeb" />
      <ellipse cx="232" cy="222" rx="13" ry="7" transform="rotate(-12 232 222)" fill="#fffbeb" />${buildHatSvg(hat, { isAvatar: false })}

      <path d="M110 273 Q146 254 183 273 T256 273 T329 273 T402 273" fill="none" stroke="#181512" stroke-width="40" stroke-linecap="round" />
      <path d="M110 273 Q146 254 183 273 T256 273 T329 273 T402 273" fill="none" stroke="#22c55e" stroke-width="23" stroke-linecap="round" />
      <rect x="114" y="293" width="284" height="52" rx="26" fill="#451a03" stroke="#181512" stroke-width="16" />
      <path d="M142 293 L370 293 L310 341 Q298 350 287 340 L244 301 Z" fill="#facc15" stroke="#181512" stroke-width="14" stroke-linejoin="round" />
      <path d="M128 358 H384 C384 400, 350 416, 256 416 C162 416, 128 400, 128 358 Z" fill="#f59e0b" stroke="#181512" stroke-width="16" stroke-linejoin="round" />
    </g>
  </g>
</svg>
`;
}

function buildAvatarSvg(hat) {
  const bg0 = hat === "beanie" ? "#0f172a" : "#111827";
  const bg1 = hat === "beanie" ? "#1e293b" : "#1f2937";
  const rimColor = hat === "beanie" ? "#e0f2fe" : "#fef3c7";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg0}" />
      <stop offset="100%" stop-color="${bg1}" />
    </linearGradient>
    <radialGradient id="badge" cx="38%" cy="30%" r="72%">
      <stop offset="0%" stop-color="#ff5a79" />
      <stop offset="55%" stop-color="#ff385c" />
      <stop offset="100%" stop-color="#be123c" />
    </radialGradient>
    <clipPath id="badgeCircle">
      <circle cx="256" cy="256" r="242" />
    </clipPath>
    <mask id="avatarChomp">
      <rect width="512" height="512" fill="white" />
      <circle cx="428" cy="92" r="58" fill="black" />
      <circle cx="366" cy="52" r="42" fill="black" />
      <circle cx="464" cy="152" r="42" fill="black" />
    </mask>
  </defs>

  <rect width="512" height="512" fill="url(#bg)" />

  <g mask="url(#avatarChomp)" clip-path="url(#badgeCircle)">
    <circle cx="256" cy="256" r="242" fill="url(#badge)" />
    <circle cx="256" cy="256" r="235" fill="none" stroke="${rimColor}" stroke-width="14" />
    <circle cx="428" cy="92" r="58" fill="none" stroke="${rimColor}" stroke-width="26" />
    <circle cx="366" cy="52" r="42" fill="none" stroke="${rimColor}" stroke-width="26" />
    <circle cx="464" cy="152" r="42" fill="none" stroke="${rimColor}" stroke-width="26" />

    <g transform="translate(0, 14)">
      <path d="M118 254 C118 144, 394 144, 394 254 Z" fill="#fbbf24" stroke="#181512" stroke-width="15" stroke-linejoin="round" />
      <path d="M286 186 C322 192, 348 208, 360 232" fill="none" stroke="#fde68a" stroke-width="9" stroke-linecap="round" opacity="0.65" />
      <ellipse cx="272" cy="197" rx="14" ry="7.5" transform="rotate(8 272 197)" fill="#fffbeb" />
      <ellipse cx="322" cy="213" rx="13.5" ry="7" transform="rotate(20 322 213)" fill="#fffbeb" />
      <ellipse cx="232" cy="222" rx="13" ry="7" transform="rotate(-12 232 222)" fill="#fffbeb" />${buildHatSvg(hat, { isAvatar: true })}

      <path d="M110 273 Q146 254 183 273 T256 273 T329 273 T402 273" fill="none" stroke="#181512" stroke-width="38" stroke-linecap="round" />
      <path d="M110 273 Q146 254 183 273 T256 273 T329 273 T402 273" fill="none" stroke="#22c55e" stroke-width="22" stroke-linecap="round" />
      <rect x="114" y="293" width="284" height="52" rx="26" fill="#451a03" stroke="#181512" stroke-width="15" />
      <path d="M142 293 L370 293 L310 341 Q298 350 287 340 L244 301 Z" fill="#facc15" stroke="#181512" stroke-width="13" stroke-linejoin="round" />
      <path d="M128 358 H384 C384 400, 350 416, 256 416 C162 416, 128 400, 128 358 Z" fill="#f59e0b" stroke="#181512" stroke-width="15" stroke-linejoin="round" />
    </g>
  </g>
</svg>
`;
}

function renderSvgToPng(svgPath, pngPath, width = 1024) {
  execFileSync(
    "npx",
    ["-y", "@resvg/resvg-js-cli", "--no-system-font", "--fit-width", String(width), svgPath, pngPath],
    { stdio: "pipe" }
  );
}

export function syncSeasonalAssets({ theme } = {}) {
  const activeTheme = theme || readActiveSeasonalTheme();
  const hat = THEME_TO_HAT[activeTheme] ?? "none";

  const iconPath = path.join(ROOT, "src/app/icon.svg");
  const avatarSvgPath = path.join(ROOT, "public/brandbite-avatar.svg");
  const avatarPngPath = path.join(ROOT, "public/brandbite-avatar.png");

  fs.writeFileSync(iconPath, buildFaviconSvg(hat), "utf8");
  fs.writeFileSync(avatarSvgPath, buildAvatarSvg(hat), "utf8");
  renderSvgToPng(avatarSvgPath, avatarPngPath, 1024);

  console.log(`✅ Synced seasonal logo assets for "${activeTheme}" (hat=${hat}) -> icon.svg, brandbite-avatar.svg, brandbite-avatar.png`);
  return { activeTheme, hat };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const previewIdx = args.indexOf("--preview");
  if (previewIdx >= 0 && args[previewIdx + 1] && args[previewIdx + 2]) {
    const previewTheme = args[previewIdx + 1];
    const outPng = path.resolve(args[previewIdx + 2]);
    const hat = THEME_TO_HAT[previewTheme] ?? "none";
    const tmpSvg = outPng.replace(/\.png$/i, ".svg");
    fs.writeFileSync(tmpSvg, buildAvatarSvg(hat), "utf8");
    renderSvgToPng(tmpSvg, outPng, 1024);
    console.log(`✅ Rendered preview for "${previewTheme}" (hat=${hat}) -> ${outPng}`);
  } else {
    const themeIdx = args.indexOf("--theme");
    const theme = themeIdx >= 0 ? args[themeIdx + 1] : undefined;
    syncSeasonalAssets({ theme });
  }
}
