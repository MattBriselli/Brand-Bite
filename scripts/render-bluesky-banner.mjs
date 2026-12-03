import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGOS_DIR = path.resolve(__dirname, "../public/images/logos");
const OUT_SVG = path.resolve(__dirname, "../public/brandbite-bluesky-banner.svg");
const OUT_JPG = path.resolve(__dirname, "../public/brandbite-bluesky-banner.jpg");

// Deterministic PRNG so the mosaic layout is reproducible and well-distributed
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rand) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

async function main() {
  const files = (await fs.readdir(LOGOS_DIR)).filter((f) => f.endsWith(".png")).sort();

  // Read all 55 real brand logos as base64 data URIs
  const dataUris = new Map();
  for (const file of files) {
    const buf = await fs.readFile(path.join(LOGOS_DIR, file));
    dataUris.set(file, `data:image/png;base64,${buf.toString("base64")}`);
  }

  const rand = mulberry32(20261209);
  const W = 1500;
  const H = 500;

  // Dense, tilted editorial mosaic wall bleeding past all 4 edges
  const cols = 19;
  const rows = 9;
  const tile = 84;
  const gap = 12;
  const step = tile + gap;
  const originX = -160;
  const originY = -190;

  // Enforce wide spacing between any repeated brand so no duplicates appear close together
  const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  let pool = shuffle(files, rand);
  let poolIdx = 0;

  const isNear = (r, c, candidate) => {
    for (let dr = -3; dr <= 0; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nc >= cols) continue;
        if (nr === r && nc >= c) continue;
        if (grid[nr][nc] === candidate) return true;
      }
    }
    return false;
  };

  const nextLogo = (r, c) => {
    for (let tries = 0; tries < files.length * 2; tries++) {
      if (poolIdx >= pool.length) {
        pool = shuffle(files, rand);
        poolIdx = 0;
      }
      const candidate = pool[poolIdx++];
      if (!isNear(r, c, candidate)) return candidate;
    }
    return files[(r * cols + c) % files.length];
  };

  // Subtle warm paper tints so the wall feels tactile & print-editorial
  const tileFills = ["#ffffff", "#fffdf8", "#fcf9f2", "#ffffff", "#fffcf6"];

  const tilesSvg = [];
  for (let r = 0; r < rows; r++) {
    const staggerX = r % 2 === 1 ? step * 0.5 : 0;
    for (let c = 0; c < cols; c++) {
      const logo = nextLogo(r, c);
      grid[r][c] = logo;
      const x = Math.round(originX + c * step + staggerX);
      const y = Math.round(originY + r * step);
      const fill = tileFills[(r * 7 + c * 3) % tileFills.length];
      const pad = 11;
      const imgSize = tile - pad * 2;
      const uri = dataUris.get(logo);

      tilesSvg.push(
        `<g transform="translate(${x},${y})">` +
          `<rect width="${tile}" height="${tile}" rx="17" fill="${fill}" stroke="#1c1917" stroke-opacity="0.14" stroke-width="1.5" filter="url(#tileShadow)" />` +
          `<image href="${uri}" x="${pad}" y="${pad}" width="${imgSize}" height="${imgSize}" preserveAspectRatio="xMidYMid meet" />` +
          `</g>`
      );
    }
  }

  const bannerInner = `
  <defs>
    <linearGradient id="wallBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#141814" />
      <stop offset="50%" stop-color="#1d1916" />
      <stop offset="100%" stop-color="#141814" />
    </linearGradient>
    <filter id="tileShadow" x="-10%" y="-10%" width="124%" height="128%">
      <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#090807" flood-opacity="0.4" />
    </filter>
    <!-- Soft editorial vignette so the mosaic feels cohesive and frames the bottom-left Bluesky avatar -->
    <radialGradient id="edgeVignette" cx="55%" cy="46%" r="68%">
      <stop offset="56%" stop-color="#141814" stop-opacity="0" />
      <stop offset="100%" stop-color="#141814" stop-opacity="0.46" />
    </radialGradient>
    <radialGradient id="avatarGlow" cx="8%" cy="96%" r="25%">
      <stop offset="0%" stop-color="#141814" stop-opacity="0.58" />
      <stop offset="65%" stop-color="#141814" stop-opacity="0.2" />
      <stop offset="100%" stop-color="#141814" stop-opacity="0" />
    </radialGradient>
    <clipPath id="frame">
      <rect width="${W}" height="${H}" />
    </clipPath>
  </defs>

  <g clip-path="url(#frame)">
    <rect width="${W}" height="${H}" fill="url(#wallBg)" />
    <g transform="rotate(-7.5 750 250)">
      ${tilesSvg.join("\n      ")}
    </g>
    <rect width="${W}" height="${H}" fill="url(#edgeVignette)" />
    <rect width="${W}" height="${H}" fill="url(#avatarGlow)" />
  </g>`;

  // Save clean 1500x500 SVG
  const cleanSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${bannerInner}\n</svg>\n`;
  await fs.writeFile(OUT_SVG, cleanSvg, "utf8");

  // Render via a 1500x1500 wrapper SVG with the 1500x500 banner vertically centered (y=500..1000)
  // so macOS qlmanage renders exact 1:1 pixels and sips -c 500 1500 center-crops it cleanly
  const tmpSvg = "/tmp/brandbite-bluesky-banner-square.svg";
  const squareSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"><g transform="translate(0, 500)">${bannerInner}</g>\n</svg>\n`;
  await fs.writeFile(tmpSvg, squareSvg, "utf8");

  execFileSync("qlmanage", ["-t", "-s", String(W), "-o", "/tmp", tmpSvg], { stdio: "pipe" });
  const tmpPng = "/tmp/brandbite-bluesky-banner-square.svg.png";
  execFileSync(
    "sips",
    [
      "-c",
      String(H),
      String(W),
      "-s",
      "format",
      "jpeg",
      "-s",
      "formatOptions",
      "90",
      tmpPng,
      "--out",
      OUT_JPG,
    ],
    { stdio: "pipe" }
  );

  const stat = await fs.stat(OUT_JPG);
  const dims = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", OUT_JPG]).toString();
  console.log(`✅ Rendered ${OUT_JPG} (${Math.round(stat.size / 1024)} KB, ${files.length} real brand logos)\n${dims.trim()}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
