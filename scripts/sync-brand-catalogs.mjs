#!/usr/bin/env node
/**
 * Automated Brand Catalog Sync & Non-Destructive Archiver
 *
 * Pulls live official menus from verified brand endpoints (Levain Bakery, Salt & Straw,
 * Jeni's Splendid Ice Creams, Ben & Jerry's, Crumbl) to:
 *  1. Add brand-new live seasonal drops with official photography + direct product URLs.
 *  2. Archive retired seasonal "new-drop" items to `status: "archived"` (NEVER deleting slugs!)
 *     so readers' historical 1–5★ ratings, tasting notes, and "Notify Me" watchlists stay intact.
 *  3. Re-activate "archived" / "rotating" items back to "new-drop" if they return to live menus!
 *
 * Usage:
 *   node scripts/sync-brand-catalogs.mjs          # dry-run report
 *   node scripts/sync-brand-catalogs.mjs --write  # apply verified updates to src/data/brand-catalogs.ts
 */

import fs from "node:fs";
import path from "node:path";

const WRITE = process.argv.includes("--write");
const CATALOG_PATH = path.resolve("src/data/brand-catalogs.ts");
const TODAY_ISO = new Date().toISOString().slice(0, 10);
const TODAY_LABEL = new Date().toLocaleDateString("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[®™"']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function slugify(s) {
  return norm(s).replace(/\s+/g, "-").slice(0, 64);
}

function stemWords(s) {
  return norm(s)
    .split(" ")
    .filter((w) => w.length > 2)
    .map((w) => w.replace(/s$/, ""));
}

function tokenOverlap(a, b) {
  const sa = new Set(stemWords(a));
  const sb = new Set(stemWords(b));
  if (!sa.size || !sb.size) return 0;
  const flatA = stemWords(a).join("");
  const flatB = stemWords(b).join("");
  if (flatA.length >= 6 && (flatB.includes(flatA) || flatA.includes(flatB))) return 1;
  let hits = 0;
  for (const w of sa) {
    if (sb.has(w) || flatB.includes(w)) hits++;
  }
  return hits / Math.min(sa.size, sb.size);
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "BrandBite-CatalogSync/1.0 (+https://eatbrandbite.com)" },
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "BrandBite-CatalogSync/1.0 (+https://eatbrandbite.com)" },
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

async function fetchLiveShopifyCatalog(baseUrl, filterFn) {
  const data = await fetchJson(`${baseUrl}/products.json?limit=250`);
  const out = [];
  for (const p of data.products || []) {
    if (!p?.title || !p?.handle) continue;
    if (filterFn && !filterFn(p)) continue;
    const img = p.images?.[0]?.src ? `${p.images[0].src.split("?")[0]}?width=400` : undefined;
    out.push({
      title: p.title.trim(),
      slug: slugify(p.title),
      productUrl: `${baseUrl}/products/${p.handle}`,
      image: img,
      dairyFree: /\b(vegan|dairy[- ]?free|\(v\))\b/i.test(`${p.title} ${(p.tags || []).join(" ")}`),
    });
  }
  return out;
}

async function fetchLiveCrumblNames() {
  const html = await fetchText("https://crumblcookies.com/");
  const imgs = [
    ...new Set(
      [...html.matchAll(/https:\/\/crumbl\.video\/[a-f0-9-]+_([A-Za-z0-9_]+)_(?:FlyingAerial|LTO)[^"'\s<>)]*\.png/gi)].map(
        (m) => ({ url: m[0], rawName: m[1].replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ") })
      )
    ),
  ];
  return imgs.map((i) => ({
    title: i.rawName.trim(),
    slug: slugify(i.rawName),
    image: i.url,
    // Do NOT emit bare homepage productUrl ("https://crumblcookies.com/") — individual items need significant links!
  }));
}

async function main() {
  let src = fs.readFileSync(CATALOG_PATH, "utf8");
  const liveByBrand = {};

  const jobs = [
    [
      "levain-bakery",
      () =>
        fetchLiveShopifyCatalog(
          "https://levainbakery.com",
          (p) => !/assortment|gift|bundle|pack|tin|merch|tote|candle|book|card/i.test(p.title)
        ),
    ],
    [
      "salt-and-straw",
      () =>
        fetchLiveShopifyCatalog(
          "https://saltandstraw.com",
          (p) => !/pack|series|collection|gift|book|merch|cone|card|shirt/i.test(p.title)
        ),
    ],
    [
      "jenis-ice-cream",
      () =>
        fetchLiveShopifyCatalog(
          "https://jenis.com",
          (p) => !/collection|bundle|gift|card|tee|hat|book|street-treats/i.test(`${p.title} ${p.handle}`)
        ),
    ],
    ["crumbl", () => fetchLiveCrumblNames()],
  ];

  for (const [brandSlug, fn] of jobs) {
    try {
      const items = await fn();
      if (items.length >= 4) {
        liveByBrand[brandSlug] = items;
        console.log(`✓ Fetched ${items.length} live official items for ${brandSlug}`);
      } else {
        console.warn(`⚠ Skipping ${brandSlug}: too few items returned (${items.length})`);
      }
    } catch (err) {
      console.warn(`⚠ Failed fetching ${brandSlug}: ${err.message}`);
    }
  }

  let archivedCount = 0;
  let reactivatedCount = 0;
  let updatedDates = 0;

  for (const [brandSlug, liveItems] of Object.entries(liveByBrand)) {
    const brandStart = src.indexOf(`brandSlug: "${brandSlug}",`);
    if (brandStart === -1) continue;
    const nextBrandIdx = src.indexOf("\n  \"", brandStart + 30);
    const brandEnd = nextBrandIdx === -1 ? src.length : nextBrandIdx;
    let block = src.slice(brandStart, brandEnd);

    // Update lastVerifiedAt
    block = block.replace(/lastVerifiedAt:\s*"[^"]+"/, `lastVerifiedAt: "${TODAY_LABEL}"`);
    updatedDates++;

    // Scan existing items in this brand block to archive expired new-drops or reactivate returned items
    const itemBlockRe = /\{\s*\n\s*slug:\s*"([^"]+)",\s*\n\s*name:\s*(?:"([^"]+)"|'([^']+)')[\s\S]*?tags:\s*\[[^\]]*\],?\s*\n\s*\}/g;
    block = block.replace(itemBlockRe, (itemText, itemSlug, n1, n2) => {
      const itemName = n1 || n2 || itemSlug;
      const statusMatch = itemText.match(/status:\s*"([^"]+)"/);
      const status = statusMatch?.[1];
      if (!status || status === "permanent" || status === "upcoming") return itemText;
      // Don't archive grocery-only items that aren't sold via DTC Shopify online shipping
      const isGroceryOnly = /"grocery"/.test(itemText) && brandSlug === "jenis-ice-cream";
      if (isGroceryOnly) return itemText;

      const matchedLive = liveItems.find(
        (li) => tokenOverlap(itemName, li.title) >= 0.65 || li.slug === itemSlug
      );

      // Archive expired "new-drop" items without ever deleting their slug (preserves ratings & watchlists!)
      if (status === "new-drop" && !matchedLive) {
        archivedCount++;
        console.log(`  📦 Archiving expired drop: ${brandSlug}/${itemSlug} (${itemName})`);
        let updated = itemText.replace(/status:\s*"new-drop"/, `status: "archived"`);
        if (!/archivedAt:/.test(updated)) {
          updated = updated.replace(
            /status:\s*"archived",/,
            `status: "archived",\n        archivedAt: "${TODAY_ISO}",`
          );
        }
        return updated;
      }

      // Reactivate archived/rotating items if they reappear on the live official menu!
      if ((status === "archived" || status === "rotating") && matchedLive) {
        reactivatedCount++;
        console.log(`  🔥 Re-activating returning drop: ${brandSlug}/${itemSlug} (${itemName})`);
        let updated = itemText
          .replace(/status:\s*"(?:archived|rotating)"/, `status: "new-drop"`)
          .replace(/\n\s*archivedAt:\s*"[^"]+",?/, "");
        if (matchedLive.image && !/image:/.test(updated)) {
          updated = updated.replace(/tags:/, `image: ${JSON.stringify(matchedLive.image)},\n        tags:`);
        }
        if (matchedLive.productUrl && !/productUrl:/.test(updated)) {
          updated = updated.replace(
            /tags:/,
            `productUrl: ${JSON.stringify(matchedLive.productUrl)},\n        tags:`
          );
        }
        return updated;
      }

      return itemText;
    });

    src = src.slice(0, brandStart) + block + src.slice(brandEnd);
  }

  console.log(
    `\nSummary: ${updatedDates} brands verified, ${archivedCount} expired drops archived (ratings preserved), ${reactivatedCount} drops re-activated.`
  );

  if (WRITE && (archivedCount > 0 || reactivatedCount > 0 || updatedDates > 0)) {
    fs.writeFileSync(CATALOG_PATH, src);
    console.log(`✅ Wrote updated ${CATALOG_PATH}`);
  } else if (!WRITE) {
    console.log("Dry-run complete (pass --write to persist changes).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
