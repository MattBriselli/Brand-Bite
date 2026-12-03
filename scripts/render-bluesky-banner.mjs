import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGOS_DIR = path.resolve(__dirname, "../public/images/logos");
const OUT_JPG = path.resolve(__dirname, "../public/brandbite-bluesky-banner.jpg");

const W = 1500;
const H = 500;
const CELL = 100; // 15 cols x 5 rows = 1500x500 exact
const COLS = 15;
const ROWS = 5;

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

// Curated by natural aspect ratio & visual punch so every single logo fits its block cleanly:
// 4 Hero 2x2 square blocks
const HERO_2X2 = [
  "in-n-out.png",
  "cinnamon-toast-crunch.png",
  "7-eleven.png",
  "takis.png",
];

// 14 Wide 2x1 horizontal blocks (ideal for wide wordmarks)
const WIDE_2X1 = [
  "coca-cola.png",
  "dunkin.png",
  "crumbl.png",
  "krispy-kreme.png",
  "ben-and-jerrys.png",
  "reeses.png",
  "snickers.png",
  "kfc.png",
  "subway.png",
  "skittles.png",
  "five-guys.png",
  "haribo.png",
  "goldfish.png",
  "tostitos.png",
];

// 31 Crisp 1x1 square blocks (square emblems & punchy compact marks — zero duplicates!)
const SQUARE_1X1 = [
  "target.png",
  "ritz.png",
  "white-castle.png",
  "chips-ahoy.png",
  "fritos.png",
  "kit-kat.png",
  "red-bull.png",
  "mod-pizza.png",
  "raising-canes.png",
  "culvers.png",
  "twix.png",
  "duck-donuts.png",
  "olive-garden.png",
  "steak-n-shake.png",
  "texas-roadhouse.png",
  "blue-bottle.png",
  "haagen-dazs.png",
  "red-robin.png",
  "applebees.png",
  "scooters-coffee.png",
  "caseys.png",
  "costco.png",
  "chobani.png",
  "cold-stone.png",
  "tim-hortons.png",
  "quiktrip.png",
  "red-lobster.png",
  "sams-club.png",
  "cheesecake-factory.png",
  "cook-out.png",
  "fazolis.png",
];

// Hand-balanced asymmetric 15x5 bento grid (4x 2x2 + 14x 2x1 + 31x 1x1 = 75 cells exact)
// Carefully spaced so 2x2 heroes anchor across the full 1500px width with strong visual rhythm.
const LAYOUT_BIG_BLOCKS = [
  // 4 Hero 2x2 blocks
  { c: 1, r: 2, w: 2, h: 2 },
  { c: 5, r: 0, w: 2, h: 2 },
  { c: 9, r: 2, w: 2, h: 2 },
  { c: 12, r: 1, w: 2, h: 2 },

  // 14 Wide 2x1 horizontal blocks
  { c: 0, r: 0, w: 2, h: 1 },
  { c: 2, r: 1, w: 2, h: 1 },
  { c: 7, r: 0, w: 2, h: 1 },
  { c: 10, r: 0, w: 2, h: 1 },
  { c: 13, r: 0, w: 2, h: 1 },
  { c: 8, r: 1, w: 2, h: 1 },
  { c: 4, r: 2, w: 2, h: 1 },
  { c: 6, r: 3, w: 2, h: 1 },
  { c: 3, r: 4, w: 2, h: 1 },
  { c: 7, r: 4, w: 2, h: 1 },
  { c: 11, r: 3, w: 2, h: 1 },
  { c: 13, r: 3, w: 2, h: 1 },
  { c: 10, r: 4, w: 2, h: 1 },
  { c: 12, r: 4, w: 2, h: 1 },
];

// Punchy Warhol / Diner Pop-Art palette (rich, cohesive, high-contrast)
const PALETTE = [
  "#e63946", // diner crimson
  "#ffb703", // cheddar gold
  "#2563eb", // electric cobalt
  "#10b981", // mint emerald
  "#fb8500", // tangerine pop
  "#ec4899", // berry pink
  "#fef3c7", // warm cream
  "#7c3aed", // grape soda
  "#0ea5e9", // sky blue
  "#14b8a6", // retro teal
];

async function main() {
  const rand = mulberry32(20261203);

  // Build full 75-cell layout (big blocks + remaining 1x1 cells)
  const cellOwner = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
  const blocks = [];

  for (const b of LAYOUT_BIG_BLOCKS) {
    const id = blocks.length;
    for (let rr = b.r; rr < b.r + b.h; rr++) {
      for (let cc = b.c; cc < b.c + b.w; cc++) {
        if (cellOwner[rr][cc] !== -1) {
          throw new Error(`Overlap at (${cc},${rr}) for block ${JSON.stringify(b)}`);
        }
        cellOwner[rr][cc] = id;
      }
    }
    blocks.push({ ...b, id });
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (cellOwner[r][c] === -1) {
        const id = blocks.length;
        cellOwner[r][c] = id;
        blocks.push({ c, r, w: 1, h: 1, id });
      }
    }
  }

  // Assign logos by exact block shape
  let i22 = 0, i21 = 0, i11 = 0;
  for (const b of blocks) {
    if (b.w === 2 && b.h === 2) b.logo = HERO_2X2[i22++];
    else if (b.w === 2 && b.h === 1) b.logo = WIDE_2X1[i21++];
    else b.logo = SQUARE_1X1[i11++];
  }

  // Graph-color the blocks so NO two orthogonally adjacent blocks share a background color
  const neighbors = Array.from({ length: blocks.length }, () => new Set());
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = cellOwner[r][c];
      if (c + 1 < COLS && cellOwner[r][c + 1] !== a) {
        neighbors[a].add(cellOwner[r][c + 1]);
        neighbors[cellOwner[r][c + 1]].add(a);
      }
      if (r + 1 < ROWS && cellOwner[r + 1][c] !== a) {
        neighbors[a].add(cellOwner[r + 1][c]);
        neighbors[cellOwner[r + 1][c]].add(a);
      }
    }
  }

  const blockColor = new Array(blocks.length).fill(null);
  for (let i = 0; i < blocks.length; i++) {
    const usedColors = new Set([...neighbors[i]].map((n) => blockColor[n]).filter(Boolean));
    const startIdx = Math.floor(rand() * PALETTE.length);
    let chosen = PALETTE[startIdx];
    for (let k = 0; k < PALETTE.length; k++) {
      const cand = PALETTE[(startIdx + k) % PALETTE.length];
      if (!usedColors.has(cand)) {
        chosen = cand;
        break;
      }
    }
    blockColor[i] = chosen;
  }

  // Load all used logos as base64 data URIs
  const uris = new Map();
  for (const b of blocks) {
    if (!uris.has(b.logo)) {
      const buf = await fs.readFile(path.join(LOGOS_DIR, b.logo));
      uris.set(b.logo, `data:image/png;base64,${buf.toString("base64")}`);
    }
  }

  // Render each crisp Pop-Art Bento block
  const blocksSvg = blocks.map((b, idx) => {
    const bg = blockColor[idx];
    const x = b.c * CELL;
    const y = b.r * CELL;
    const bw = b.w * CELL;
    const bh = b.h * CELL;
    const isHero = b.w === 2 && b.h === 2;
    const isWide = b.w === 2 && b.h === 1;

    // Subtle, clean tilts that never collide with outer grid borders
    const maxTilt = isHero ? 3.5 : isWide ? 2.6 : 4.8;
    const tilt = ((rand() - 0.5) * 2 * maxTilt).toFixed(1);

    // Generous, well-proportioned white badge inside each color cell
    const cardW = isHero ? bw * 0.8 : isWide ? bw * 0.84 : bw * 0.8;
    const cardH = isHero ? bh * 0.8 : isWide ? bh * 0.76 : bh * 0.8;
    const rx = isHero ? 26 : isWide ? 18 : 16;
    const strokeW = isHero ? 4.5 : isWide ? 3.5 : 3;

    // Tight, balanced inner padding so every logo reads boldly
    const padX = isWide ? cardW * 0.1 : cardW * 0.11;
    const padY = isWide ? cardH * 0.12 : cardH * 0.11;
    const cx = x + bw / 2;
    const cy = y + bh / 2;

    return (
      `<g>` +
      `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="${bg}" stroke="#141210" stroke-width="5" />` +
      `<g transform="translate(${cx},${cy}) rotate(${tilt})">` +
      `<rect x="${(-cardW / 2).toFixed(1)}" y="${(-cardH / 2).toFixed(1)}" width="${cardW.toFixed(1)}" height="${cardH.toFixed(1)}" rx="${rx}" fill="#fffdf9" stroke="#141210" stroke-width="${strokeW}" filter="url(#popShadow)" />` +
      `<image href="${uris.get(b.logo)}" x="${(-cardW / 2 + padX).toFixed(1)}" y="${(-cardH / 2 + padY).toFixed(1)}" width="${(cardW - padX * 2).toFixed(1)}" height="${(cardH - padY * 2).toFixed(1)}" preserveAspectRatio="xMidYMid meet" />` +
      `</g></g>`
    );
  });

  const bannerInner = `
  <defs>
    <filter id="popShadow" x="-15%" y="-15%" width="138%" height="138%">
      <feDropShadow dx="3.5" dy="4" stdDeviation="0" flood-color="#141210" flood-opacity="0.34" />
    </filter>
    <clipPath id="popFrame"><rect width="${W}" height="${H}" /></clipPath>
  </defs>
  <g clip-path="url(#popFrame)">
    ${blocksSvg.join("\n    ")}
    <!-- Crisp outer comic frame border -->
    <rect x="2.5" y="2.5" width="${W - 5}" height="${H - 5}" fill="none" stroke="#141210" stroke-width="5" />
  </g>`;

  // Render via a 1500x1500 wrapper SVG with the 1500x500 banner vertically centered (y=500..1000)
  // so macOS qlmanage renders exact 1:1 pixels and sips -c 500 1500 center-crops it cleanly
  const tmpSvg = "/tmp/brandbite-bluesky-banner-square.svg";
  const squareSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"><g transform="translate(0, 500)">${bannerInner}</g></svg>`;
  await fs.writeFile(tmpSvg, squareSvg, "utf8");

  execFileSync("qlmanage", ["-t", "-s", String(W), "-o", "/tmp", tmpSvg], { stdio: "pipe" });
  const tmpPng = "/tmp/brandbite-bluesky-banner-square.svg.png";
  execFileSync(
    "sips",
    ["-c", String(H), String(W), "-s", "format", "jpeg", "-s", "formatOptions", "90", tmpPng, "--out", OUT_JPG],
    { stdio: "pipe" }
  );

  const stat = await fs.stat(OUT_JPG);
  const dims = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", OUT_JPG]).toString();
  console.log(`✅ Rendered ${OUT_JPG} (${Math.round(stat.size / 1024)} KB, ${blocks.length} unique brands, 0 duplicates)\n${dims.trim()}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
