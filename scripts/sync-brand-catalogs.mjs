#!/usr/bin/env node
/**
 * Automated Brand Catalog & Weekly Specials Sync + Non-Destructive Archiver
 *
 * Pulls live official menus from verified brand endpoints:
 *  - Crumbl: official __NEXT_DATA__ JSON (currentCookieWeek + rotatingMenu + classicMenu)
 *  - Salt & Straw: official Shopify monthly-menu-series + full catalog
 *  - Jeni's Splendid Ice Creams: official Shopify catalog
 *  - Levain Bakery: official Shopify catalog
 *  - PopUp Bagels: official live limited schmears & butters
 *
 * What it updates automatically:
 *  1. `src/data/brand-catalogs.ts`:
 *     - INSERTS net-new live weekly/monthly drops (with official photo, summary, windowLabel & expiresAt)
 *     - Archives retired "new-drop" items to `status: "archived"` (NEVER deleting slugs so reader ratings & watchlists stay intact!)
 *     - Re-activates "archived" / "rotating" items back to "new-drop" when they return to live menus!
 *  2. `src/data/weekly-specials.ts`:
 *     - Keeps Crumbl's Weekly Pink-Box card (including official collabs like HERSHEY'S), Salt & Straw's Monthly Series,
 *       PopUp Bagels' Weekly Schmears, and Jeni's verification dates 100% live and timely!
 *
 * Usage:
 *   node scripts/sync-brand-catalogs.mjs          # dry-run report
 *   node scripts/sync-brand-catalogs.mjs --write  # persist verified updates
 */

import fs from "node:fs";
import path from "node:path";

const WRITE = process.argv.includes("--write");
const CATALOG_PATH = path.resolve("src/data/brand-catalogs.ts");
const SPECIALS_PATH = path.resolve("src/data/weekly-specials.ts");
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
    .replace(/[®™"’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function slugify(s) {
  return norm(s).replace(/\s+/g, "-").slice(0, 64);
}

const GENERIC_TOKENS = new Set([
  "cookie",
  "cake",
  "pie",
  "pint",
  "bar",
  "thin",
  "style",
  "classic",
  "original",
  "with",
  "and",
  "the",
  "for",
  "feat",
  "limited",
  "edition",
  "flavor",
  "ice",
  "cream",
]);

function stemWords(s) {
  return norm(s)
    .split(" ")
    .filter((w) => w.length > 2)
    .map((w) => w.replace(/s$/, ""))
    .filter((w) => !GENERIC_TOKENS.has(w));
}

function tokenOverlap(a, b) {
  const na = norm(a);
  const nb = norm(b);
  if (na && na === nb) return 1;
  const sa = new Set(stemWords(a));
  const sb = new Set(stemWords(b));
  if (!sa.size || !sb.size) return 0;
  let hits = 0;
  for (const w of sa) {
    if (sb.has(w)) hits++;
  }
  const union = new Set([...sa, ...sb]).size;
  return hits / union;
}

function cleanDescription(raw) {
  return String(raw || "")
    .split(/\n\s*\n/)[0]
    .replace(/\s*[A-Z0-9'®™\s]+trademark\s+and\s+trade\s+dress[^.]*\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function inferTags(name, summary, brandSlug, dairyFree = false) {
  const text = `${name} ${summary}`.toLowerCase();
  const tags = new Set();
  if (brandSlug === "crumbl" || brandSlug === "levain-bakery") tags.add("cookie");
  if (brandSlug === "salt-and-straw" || brandSlug === "jenis-ice-cream") tags.add("ice-cream");
  if (/\bchocolate|cocoa|brownie|fudge|ganache\b/.test(text)) tags.add("chocolate");
  if (/\bvanilla|pink sugar|cake batter\b/.test(text)) tags.add("vanilla");
  if (/\bstrawberry|raspberry|berry|cherry|blueberry\b/.test(text)) tags.add("fruit");
  if (/\bcaramel|toffee|butterscotch\b/.test(text)) tags.add("caramel");
  if (/\bcinnamon|snickerdoodle|gingerbread|chai|spice\b/.test(text)) tags.add("spiced");
  if (/\bcake|tres leches|cheesecake|pie|tart\b/.test(text)) tags.add("cake");
  if (/\bpeppermint|mint|candy cane\b/.test(text)) tags.add("mint");
  if (/\bpeanut butter|almond|pecan|pistachio|hazelnut\b/.test(text)) tags.add("nuts");
  if (dairyFree) {
    tags.add("dairy-free");
    tags.add("vegan");
  }
  tags.add("seasonal");
  return Array.from(tags).slice(0, 5);
}

function formatShortRange(startIso, endIso) {
  const s = new Date(startIso);
  // Crumbl's endDate is Monday 00:59 UTC (stores close Saturday night); subtract 36h for Saturday store date
  const e = new Date(Date.parse(endIso) - 36 * 60 * 60 * 1000);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "This Week";
  const fmt = (d) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${fmt(s)} – ${fmt(e)}`;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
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
    const bodyText = cleanDescription(String(p.body_html || "").replace(/<[^>]+>/g, " "));
    out.push({
      title: p.title.trim(),
      slug: slugify(p.title),
      summary: bodyText.slice(0, 175) || `${p.title.trim()} — live on the official menu.`,
      productUrl: `${baseUrl}/products/${p.handle}`,
      image: img,
      dairyFree: /\b(vegan|dairy[- ]?free|\(v\))\b/i.test(`${p.title} ${(p.tags || []).join(" ")}`),
    });
  }
  return out;
}

async function fetchLiveSaltAndStrawMonthly() {
  const data = await fetchJson(
    "https://saltandstraw.com/collections/monthly-menu-series/products.json?limit=25"
  );
  const flavors = [];
  let packImage = null;
  for (const p of data.products || []) {
    if (!p?.title) continue;
    const rawImg = p.images?.[0]?.src || null;
    if (/pints of the month|series|pack/i.test(p.title)) {
      if (rawImg && !packImage) packImage = rawImg;
      continue;
    }
    const bodyText = cleanDescription(String(p.body_html || "").replace(/<[^>]+>/g, " "));
    const dairyFree = /\(v\)|\bvegan\b|\bdairy[- ]?free\b/i.test(`${p.title} ${(p.tags || []).join(" ")}`);
    flavors.push({
      title: p.title.trim(),
      slug: slugify(p.title),
      summary: bodyText.slice(0, 175) || `${p.title.trim()} from Salt & Straw's monthly limited series.`,
      productUrl: `https://saltandstraw.com/products/${p.handle}`,
      image: rawImg ? `${rawImg.split("?")[0]}?width=400` : undefined,
      fullImage: rawImg || undefined,
      dairyFree,
    });
  }
  return { flavors, packImage };
}

/**
 * Fetches Crumbl's official live weekly menu directly from __NEXT_DATA__ JSON on crumblcookies.com.
 */
async function fetchLiveCrumblMenu() {
  const html = await fetchText("https://crumblcookies.com/");
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) {
    throw new Error("Crumbl __NEXT_DATA__ script not found");
  }
  const json = JSON.parse(match[1]);
  const props = json?.props?.pageProps || {};
  const week = props.currentCookieWeek || {};
  const startIso = week.startDate || `${TODAY_ISO}T01:00:00Z`;
  const endIso =
    week.endDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const windowRange = formatShortRange(startIso, endIso);
  const expiresIsoDate = endIso.slice(0, 10);

  const rotatingRaw = props.products?.rotatingMenu?.items || [];
  const classicRaw = props.products?.classicMenu?.items || [];

  const toEntry = (item, isRotating) => {
    const d = item?.dessert || item;
    if (!d?.name) return null;
    const partner = d.featuredPartner ? String(d.featuredPartner).trim() : null;
    const summary = cleanDescription(d.description) || `${d.name} — on Crumbl's weekly menu.`;
    const img = d.newAerialImage || d.aerialImage || undefined;
    return {
      title: String(d.name).trim(),
      slug: d.slug ? String(d.slug).trim() : slugify(d.name),
      summary,
      image: img,
      featuredPartner: partner,
      isRotating,
      windowLabel: isRotating ? `This Week • ${windowRange}` : `Classic • ${windowRange}`,
      expiresAt: isRotating ? expiresIsoDate : undefined,
      dairyFree: false,
    };
  };

  const rotating = rotatingRaw.map((x) => toEntry(x, true)).filter(Boolean);
  const classics = classicRaw.map((x) => toEntry(x, false)).filter(Boolean);
  // Keep special seasonal variants inside classicMenu (e.g. "New Year's Eve Pink Sugar Cookie") as rotating highlights with week expiry
  const specialClassics = classics
    .filter(
      (c) => !/^(milk\s+)?chocolate\s+chip\s+cookie(\s+thin)?$/i.test(c.title) && !/^semi-sweet/i.test(c.title)
    )
    .map((c) => ({ ...c, expiresAt: expiresIsoDate }));

  return {
    startIso,
    endIso,
    windowRange,
    expiresIsoDate,
    rotating,
    specialClassics,
    allLive: [...rotating, ...specialClassics, ...classics.filter((c) => !specialClassics.some((s) => s.slug === c.slug))],
  };
}

function rollingIsoDate(daysFromNow) {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function rollingIsoTimestamp(daysFromNow) {
  return `${rollingIsoDate(daysFromNow)}T05:00:00Z`;
}

async function fetchLivePopUpBagels() {
  const html = await fetchText("https://www.popupbagels.com/");
  const items = [];
  // PopUp Bagels embeds Storyblok JSON inside RSC payloads with escaped quotes
  const unescaped = html.replace(/\\"/g, '"');
  for (const m of unescaped.matchAll(
    /"title":"([^"]{4,80})","category":"Limited","component":"spreads_item"/g
  )) {
    const name = m[1].trim();
    if (name && !items.some((x) => norm(x.title) === norm(name))) {
      items.push({ title: name, dateLabel: "This Week" });
    }
  }
  if (items.length === 0) {
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const m of text.matchAll(
      /Limited\s+([A-Z][a-z]{2}\s+\d{1,2})\s+(?:Cream Cheese|Butter)\s+([A-Za-z0-9+&'’\-\s]{4,48}?)(?=\s+Limited|\s+Upcoming|\s+Classic|\s+Pre-Order)/g
    )) {
      const name = m[2].trim();
      if (name && !items.some((x) => norm(x.title) === norm(name))) {
        items.push({ title: name, dateLabel: m[1].trim() });
      }
    }
  }
  return items;
}

async function fetchLiveMagnoliaBakery() {
  const data = await fetchJson("https://www.magnoliabakery.com/products.json?limit=250");
  const products = data.products || [];
  // Find featured non-classic Banana Pudding Cup (Flavor of the Month) + seasonal cupcakes
  const fotm = products.find(
    (p) =>
      /banana pudding cup/i.test(p.title || "") &&
      !/classic|local|combo|party|diy|cookie|pack/i.test(p.title || "")
  );
  const seasonal = products
    .filter(
      (p) =>
        !/local|combo|pack|bar|bowl|gift|card|book|merch|tin/i.test(p.title || "") &&
        /(red velvet|holiday|christmas|peppermint|gingerbread|pumpkin|s'mores|strawberry|chocolate|banana pudding cup)/i.test(
          p.title || ""
        )
    )
    .slice(0, 4);
  const flavors = [];
  if (fotm?.title) flavors.push(fotm.title.trim());
  for (const p of seasonal) {
    const t = p.title.trim();
    if (!flavors.some((f) => norm(f) === norm(t))) flavors.push(t);
  }
  return {
    fotmTitle: fotm?.title?.trim() || null,
    flavors: flavors.slice(0, 4),
    image: fotm?.images?.[0]?.src || seasonal[0]?.images?.[0]?.src || null,
  };
}

async function fetchLiveDirtyDough() {
  const html = await fetchText("https://www.dirtydoughcookies.com/menu/");
  const decodeHtml = (s) =>
    s
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .trim();
  const headings = [...html.matchAll(/<h[23][^>]*>([^<]{3,48})<\/h[23]>/gi)]
    .map((m) => decodeHtml(m[1]))
    .filter(
      (t) =>
        !/^(dirty four|half dozen|super dozen|dirty dozen|menu|order|catering|locations|drinks|bites|rolls|mix & match)/i.test(
          t
        ) && !/mix & match/i.test(t)
    );
  const unique = [...new Set(headings)];
  return unique.slice(0, 8);
}

function formatCatalogItemBlock(item, brandSlug, groupName) {
  const tags = inferTags(item.title, item.summary || "", brandSlug, Boolean(item.dairyFree));
  const lines = [
    `      {`,
    `        slug: ${JSON.stringify(item.slug)},`,
    `        name: ${JSON.stringify(item.title)},`,
    `        group: ${JSON.stringify(groupName)},`,
    `        status: "new-drop",`,
  ];
  if (item.windowLabel) {
    lines.push(`        windowLabel: ${JSON.stringify(item.windowLabel)},`);
  }
  const effectiveExpiry = item.expiresAt || rollingIsoDate(14);
  lines.push(`        expiresAt: ${JSON.stringify(effectiveExpiry)},`);
  lines.push(
    `        summary: ${JSON.stringify((item.summary || item.title).slice(0, 220))},`
  );
  if (item.dairyFree) {
    lines.push(`        dairyFree: true,`);
    lines.push(`        vegan: true,`);
  }
  if (item.image) {
    lines.push(`        image: ${JSON.stringify(item.image)},`);
  }
  if (item.productUrl) {
    lines.push(`        productUrl: ${JSON.stringify(item.productUrl)},`);
  }
  lines.push(`        tags: ${JSON.stringify(tags)},`);
  lines.push(`      },`);
  return lines.join("\n");
}

function updateSpecialCardField(cardBlock, field, formattedValue) {
  const re = new RegExp(`(${field}:\\s*)(?:"(?:[^"\\\\]|\\\\.)*"|\\[[\\s\\S]*?\\])(,?)`);
  if (re.test(cardBlock)) {
    return cardBlock.replace(re, `$1${formattedValue}$2`);
  }
  if (field === "expiresAt" || field === "flavors") {
    return cardBlock.replace(/(verifiedAt:\s*"[^"]*",)/, `$1\n    ${field}: ${formattedValue},`);
  }
  return cardBlock;
}

function updateWeeklySpecialsFile(
  specialsSrc,
  { crumblData, saltAndStrawMonthly, popupBagels, jenisLive, magnoliaData, dirtyDoughFlavors }
) {
  let out = specialsSrc;
  let updatedSpecials = 0;

  // 1. Update Crumbl card in src/data/weekly-specials.ts
  if (crumblData && crumblData.rotating.length >= 4) {
    const crumblCardRe = /\{\s*\n\s*id:\s*"[^"]*crumbl[^"]*"[\s\S]*?\n\s*\},/i;
    const m = out.match(crumblCardRe);
    if (m) {
      let card = m[0];
      const collabItem = crumblData.rotating.find((r) => r.featuredPartner);
      const cleanPartner = collabItem?.featuredPartner
        ? collabItem.featuredPartner.replace(/^ft\.?\s*/i, "").trim()
        : null;
      const headline = cleanPartner
        ? `${cleanPartner} Collab & Weekly Pink-Box Lineup`
        : `Weekly Pink-Box Lineup (${crumblData.windowRange})`;

      const flavorNames = [
        ...crumblData.rotating.map((r) => r.title),
        ...crumblData.specialClassics.map((c) => c.title),
      ].slice(0, 8);

      const summary = cleanPartner
        ? `Crumbl's ${crumblData.windowRange} pink-box lineup is live featuring ${collabItem.title} alongside ${crumblData.rotating.length} rotating weekly cookies and cakes.`
        : `Crumbl's ${crumblData.windowRange} pink-box lineup is live with ${crumblData.rotating.length} rotating weekly cookies and desserts — grab them before Saturday night.`;

      const heroImg =
        collabItem?.image ||
        crumblData.rotating.find((r) => r.image)?.image ||
        null;

      const flavorsFormatted = `[\n${flavorNames
        .map((f) => `      ${JSON.stringify(f)},`)
        .join("\n")}\n    ]`;

      card = updateSpecialCardField(card, "headline", JSON.stringify(headline));
      card = updateSpecialCardField(card, "flavors", flavorsFormatted);
      card = updateSpecialCardField(card, "summary", JSON.stringify(summary));
      card = updateSpecialCardField(
        card,
        "windowLabel",
        JSON.stringify(`This Week • ${crumblData.windowRange}`)
      );
      card = updateSpecialCardField(card, "verifiedAt", JSON.stringify(TODAY_LABEL));
      card = updateSpecialCardField(
        card,
        "expiresAt",
        JSON.stringify(crumblData.endIso.replace(/\+00:00$/, "Z"))
      );
      if (heroImg) {
        card = updateSpecialCardField(card, "image", JSON.stringify(heroImg));
      }

      if (card !== m[0]) {
        out = out.replace(m[0], card);
        updatedSpecials++;
        console.log(`  🍪 Synced weekly-specials.ts Crumbl card (${crumblData.windowRange}, ${flavorNames.length} flavors)`);
      }
    }
  }

  // 2. Update Salt & Straw monthly card in src/data/weekly-specials.ts
  if (saltAndStrawMonthly && saltAndStrawMonthly.flavors.length >= 3) {
    const ssRe = /\{\s*\n\s*id:\s*"salt-and-straw-monthly"[\s\S]*?\n\s*\},/;
    const m = out.match(ssRe);
    if (m) {
      let card = m[0];
      const flavorNames = saltAndStrawMonthly.flavors.map((f) => f.title).slice(0, 6);
      const hasVegan = saltAndStrawMonthly.flavors.some((f) => f.dairyFree);
      const flavorsFormatted = `[\n${flavorNames
        .map((f) => `      ${JSON.stringify(f)},`)
        .join("\n")}\n    ]`;

      card = updateSpecialCardField(card, "flavors", flavorsFormatted);
      card = updateSpecialCardField(card, "verifiedAt", JSON.stringify(TODAY_LABEL));
      card = updateSpecialCardField(card, "expiresAt", JSON.stringify(rollingIsoTimestamp(30)));
      if (hasVegan) {
        const veganName = saltAndStrawMonthly.flavors.find((f) => f.dairyFree)?.title;
        card = updateSpecialCardField(
          card,
          "summary",
          JSON.stringify(
            `Five small-batch monthly flavors on scoop-shop and nationwide shipping menus — including dairy-free/vegan ${veganName}.`
          )
        );
      }
      const img = saltAndStrawMonthly.packImage || saltAndStrawMonthly.flavors[0]?.fullImage;
      if (img) {
        card = updateSpecialCardField(card, "image", JSON.stringify(img));
      }
      if (card !== m[0]) {
        out = out.replace(m[0], card);
        updatedSpecials++;
        console.log(`  🍦 Synced weekly-specials.ts Salt & Straw card (${flavorNames.length} monthly flavors)`);
      }
    }
  }

  // 3. Update PopUp Bagels weekly card if present
  if (popupBagels && popupBagels.length > 0) {
    const pbRe = /\{\s*\n\s*id:\s*"popup-bagels-weekly"[\s\S]*?\n\s*\},/;
    const m = out.match(pbRe);
    if (m) {
      let card = m[0];
      const names = popupBagels.map((p) => p.title).slice(0, 4);
      const flavorsFormatted = `[\n${names.map((f) => `      ${JSON.stringify(f)},`).join("\n")}\n    ]`;
      card = updateSpecialCardField(card, "flavors", flavorsFormatted);
      card = updateSpecialCardField(card, "verifiedAt", JSON.stringify(TODAY_LABEL));
      card = updateSpecialCardField(card, "expiresAt", JSON.stringify(rollingIsoTimestamp(8)));
      if (card !== m[0]) {
        out = out.replace(m[0], card);
        updatedSpecials++;
        console.log(`  🥯 Synced weekly-specials.ts PopUp Bagels card (${names.join(", ")})`);
      }
    }
  }

  // 4. Update Magnolia Bakery monthly card from live Shopify catalog
  if (magnoliaData && magnoliaData.flavors.length > 0) {
    const mbRe = /\{\s*\n\s*id:\s*"magnolia-bakery-monthly"[\s\S]*?\n\s*\},/;
    const m = out.match(mbRe);
    if (m) {
      let card = m[0];
      const flavorsFormatted = `[\n${magnoliaData.flavors.map((f) => `      ${JSON.stringify(f)},`).join("\n")}\n    ]`;
      if (magnoliaData.fotmTitle) {
        card = updateSpecialCardField(
          card,
          "headline",
          JSON.stringify(`Banana Pudding of the Month: ${magnoliaData.fotmTitle}`)
        );
      }
      card = updateSpecialCardField(card, "flavors", flavorsFormatted);
      card = updateSpecialCardField(card, "verifiedAt", JSON.stringify(TODAY_LABEL));
      card = updateSpecialCardField(card, "expiresAt", JSON.stringify(rollingIsoTimestamp(30)));
      if (magnoliaData.image) {
        card = updateSpecialCardField(card, "image", JSON.stringify(magnoliaData.image));
      }
      if (card !== m[0]) {
        out = out.replace(m[0], card);
        updatedSpecials++;
        console.log(`  🧁 Synced weekly-specials.ts Magnolia Bakery card (${magnoliaData.flavors[0]})`);
      }
    }
  }

  // 5. Update Dirty Dough menu card from live /menu/ HTML
  if (dirtyDoughFlavors && dirtyDoughFlavors.length >= 4) {
    const ddRe = /\{\s*\n\s*id:\s*"dirty-dough-menu"[\s\S]*?\n\s*\},/;
    const m = out.match(ddRe);
    if (m) {
      let card = m[0];
      const pick = dirtyDoughFlavors.slice(0, 6);
      const flavorsFormatted = `[\n${pick.map((f) => `      ${JSON.stringify(f)},`).join("\n")}\n    ]`;
      card = updateSpecialCardField(card, "flavors", flavorsFormatted);
      card = updateSpecialCardField(card, "verifiedAt", JSON.stringify(TODAY_LABEL));
      card = updateSpecialCardField(card, "expiresAt", JSON.stringify(rollingIsoTimestamp(30)));
      if (card !== m[0]) {
        out = out.replace(m[0], card);
        updatedSpecials++;
        console.log(`  🍪 Synced weekly-specials.ts Dirty Dough card (${pick.length} cookies)`);
      }
    }
  }

  // 6. Refresh Jeni's verifiedAt if Shopify live fetch succeeded
  if (jenisLive && jenisLive.length >= 4) {
    const jRe = /\{\s*\n\s*id:\s*"jenis-holiday-pints"[\s\S]*?\n\s*\},/;
    const m = out.match(jRe);
    if (m) {
      const card = updateSpecialCardField(m[0], "verifiedAt", JSON.stringify(TODAY_LABEL));
      if (card !== m[0]) {
        out = out.replace(m[0], card);
        updatedSpecials++;
      }
    }
  }

  return { out, updatedSpecials };
}

async function main() {
  let src = fs.readFileSync(CATALOG_PATH, "utf8");
  const liveByBrand = {};
  let crumblData = null;
  let saltAndStrawMonthly = null;
  let popupBagels = [];

  try {
    crumblData = await fetchLiveCrumblMenu();
    if (crumblData.allLive.length >= 4) {
      liveByBrand.crumbl = crumblData.allLive;
      console.log(
        `✓ Fetched Crumbl official __NEXT_DATA__ (${crumblData.windowRange}): ${crumblData.rotating.length} rotating + ${crumblData.specialClassics.length} special classic`
      );
    }
  } catch (err) {
    console.warn(`⚠ Failed fetching crumbl: ${err.message}`);
  }

  try {
    saltAndStrawMonthly = await fetchLiveSaltAndStrawMonthly();
    const allSs = await fetchLiveShopifyCatalog(
      "https://saltandstraw.com",
      (p) => !/pack|series|collection|gift|book|merch|cone|card|shirt/i.test(p.title)
    );
    if (allSs.length >= 4) {
      liveByBrand["salt-and-straw"] = allSs;
      console.log(
        `✓ Fetched ${allSs.length} live official items for salt-and-straw (${saltAndStrawMonthly.flavors.length} monthly)`
      );
    }
  } catch (err) {
    console.warn(`⚠ Failed fetching salt-and-straw: ${err.message}`);
  }

  const extraShopify = [
    [
      "levain-bakery",
      () =>
        fetchLiveShopifyCatalog(
          "https://levainbakery.com",
          (p) => !/assortment|gift|bundle|pack|tin|merch|tote|candle|book|card/i.test(p.title)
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
  ];

  for (const [brandSlug, fn] of extraShopify) {
    try {
      const items = await fn();
      if (items.length >= 4) {
        liveByBrand[brandSlug] = items;
        console.log(`✓ Fetched ${items.length} live official items for ${brandSlug}`);
      }
    } catch (err) {
      console.warn(`⚠ Failed fetching ${brandSlug}: ${err.message}`);
    }
  }

  try {
    popupBagels = await fetchLivePopUpBagels();
    if (popupBagels.length > 0) {
      liveByBrand["popup-bagels"] = popupBagels.map((p) => ({
        title: p.title,
        slug: slugify(p.title),
        summary: `${p.title} — limited weekly schmear/butter drop at PopUp Bagels.`,
        windowLabel: "Limited Weekly Drop",
        expiresAt: rollingIsoDate(8),
        productUrl: "https://www.popupbagels.com/menu",
        dairyFree: false,
      }));
      console.log(`✓ Fetched ${popupBagels.length} live PopUp Bagels limited schmears/butters`);
    }
  } catch (err) {
    console.warn(`⚠ Failed fetching popup-bagels: ${err.message}`);
  }

  let magnoliaData = null;
  try {
    magnoliaData = await fetchLiveMagnoliaBakery();
    if (magnoliaData.flavors.length > 0) {
      console.log(`✓ Fetched Magnolia Bakery live menu (${magnoliaData.flavors.join(", ")})`);
    }
  } catch (err) {
    console.warn(`⚠ Failed fetching magnolia-bakery: ${err.message}`);
  }

  let dirtyDoughFlavors = [];
  try {
    dirtyDoughFlavors = await fetchLiveDirtyDough();
    if (dirtyDoughFlavors.length > 0) {
      console.log(`✓ Fetched ${dirtyDoughFlavors.length} live Dirty Dough cookie flavors`);
    }
  } catch (err) {
    console.warn(`⚠ Failed fetching dirty-dough: ${err.message}`);
  }

  let archivedCount = 0;
  let reactivatedCount = 0;
  let insertedCount = 0;
  let updatedDates = 0;

  for (const [brandSlug, liveItems] of Object.entries(liveByBrand)) {
    const brandStart = src.indexOf(`brandSlug: "${brandSlug}",`);
    if (brandStart === -1) continue;
    const afterStart = src.slice(brandStart + 30);
    const nextBrandMatch = afterStart.match(/\n  (?:"[a-z0-9-]+"|[a-z0-9_]+):\s*\{/);
    const brandEnd = nextBrandMatch ? brandStart + 30 + nextBrandMatch.index : src.length;
    let block = src.slice(brandStart, brandEnd);

    // Update lastVerifiedAt
    block = block.replace(/lastVerifiedAt:\s*"[^"]+"/, `lastVerifiedAt: "${TODAY_LABEL}"`);
    updatedDates++;

    // Update Crumbl hero image & alt to current collab/rotating cookie if available
    if (brandSlug === "crumbl" && crumblData?.rotating.length) {
      const heroPick =
        crumblData.rotating.find((r) => r.featuredPartner && r.image) ||
        crumblData.rotating.find((r) => r.image);
      if (heroPick?.image) {
        block = block.replace(
          /heroImage:\s*"[^"]+"/,
          `heroImage: ${JSON.stringify(heroPick.image)}`
        );
        block = block.replace(
          /heroImageAlt:\s*"[^"]+"/,
          `heroImageAlt: ${JSON.stringify(`Crumbl ${crumblData.windowRange} lineup featuring ${heroPick.title}`)}`
        );
      }
    }

    const existingNames = [];
    const existingSlugs = new Set();

    // 1. Archive expired "new-drop" items & reactivate returning items
    const itemBlockRe =
      /\{\s*\n\s*slug:\s*"([^"]+)",\s*\n\s*name:\s*(?:"([^"]+)"|'([^']+)')[\s\S]*?tags:\s*\[[^\]]*\],?\s*\n\s*\}/g;
    block = block.replace(itemBlockRe, (itemText, itemSlug, n1, n2) => {
      const itemName = n1 || n2 || itemSlug;
      existingNames.push(itemName);
      existingSlugs.add(itemSlug);

      const statusMatch = itemText.match(/status:\s*"([^"]+)"/);
      const status = statusMatch?.[1];
      if (!status || status === "permanent" || status === "upcoming") return itemText;
      const isGroceryOnly = /"grocery"/.test(itemText) && brandSlug === "jenis-ice-cream";
      if (isGroceryOnly) return itemText;

      const matchedLive = liveItems.find(
        (li) => tokenOverlap(itemName, li.title) >= 0.72 || li.slug === itemSlug
      );

      if (status === "new-drop" && !matchedLive) {
        archivedCount++;
        console.log(`  📦 Archiving expired drop: ${brandSlug}/${itemSlug} (${itemName})`);
        let updated = itemText.replace(/status:\s*"new-drop"/, `status: "archived"`);
        if (brandSlug === "crumbl") {
          updated = updated.replace(/group:\s*"This Week's Pink Box"/, `group: "Past Drops Archive"`);
        }
        if (!/archivedAt:/.test(updated)) {
          updated = updated.replace(
            /status:\s*"archived",/,
            `status: "archived",\n        archivedAt: "${TODAY_ISO}",`
          );
        }
        return updated;
      }

      if ((status === "archived" || status === "rotating") && matchedLive) {
        reactivatedCount++;
        console.log(`  🔥 Re-activating returning drop: ${brandSlug}/${itemSlug} (${itemName})`);
        let updated = itemText
          .replace(/status:\s*"(?:archived|rotating)"/, `status: "new-drop"`)
          .replace(/\n\s*archivedAt:\s*"[^"]+",?/, "");
        if (brandSlug === "crumbl") {
          updated = updated.replace(/group:\s*"Past Drops Archive"/, `group: "This Week's Pink Box"`);
        }
        if (matchedLive.windowLabel) {
          if (/windowLabel:/.test(updated)) {
            updated = updated.replace(
              /windowLabel:\s*"[^"]*"/,
              `windowLabel: ${JSON.stringify(matchedLive.windowLabel)}`
            );
          } else {
            updated = updated.replace(
              /status:\s*"new-drop",/,
              `status: "new-drop",\n        windowLabel: ${JSON.stringify(matchedLive.windowLabel)},`
            );
          }
        }
        if (matchedLive.expiresAt) {
          if (/expiresAt:/.test(updated)) {
            updated = updated.replace(
              /expiresAt:\s*"[^"]*"/,
              `expiresAt: ${JSON.stringify(matchedLive.expiresAt)}`
            );
          } else {
            updated = updated.replace(
              /status:\s*"new-drop",/,
              `status: "new-drop",\n        expiresAt: ${JSON.stringify(matchedLive.expiresAt)},`
            );
          }
        }
        if (matchedLive.image) {
          if (/image:/.test(updated)) {
            updated = updated.replace(/image:\s*"[^"]*"/, `image: ${JSON.stringify(matchedLive.image)}`);
          } else {
            updated = updated.replace(/tags:/, `image: ${JSON.stringify(matchedLive.image)},\n        tags:`);
          }
        }
        if (matchedLive.productUrl && !/productUrl:/.test(updated)) {
          updated = updated.replace(
            /tags:/,
            `productUrl: ${JSON.stringify(matchedLive.productUrl)},\n        tags:`
          );
        }
        return updated;
      }

      // Refresh windowLabel & expiresAt on already-active Crumbl & PopUp Bagels new-drop items
      if (status === "new-drop" && matchedLive && (brandSlug === "crumbl" || brandSlug === "popup-bagels")) {
        let updated = itemText;
        if (matchedLive.windowLabel && /windowLabel:/.test(updated)) {
          updated = updated.replace(
            /windowLabel:\s*"[^"]*"/,
            `windowLabel: ${JSON.stringify(matchedLive.windowLabel)}`
          );
        }
        if (matchedLive.expiresAt) {
          if (/expiresAt:/.test(updated)) {
            updated = updated.replace(
              /expiresAt:\s*"[^"]*"/,
              `expiresAt: ${JSON.stringify(matchedLive.expiresAt)}`
            );
          } else {
            updated = updated.replace(
              /status:\s*"new-drop",/,
              `status: "new-drop",\n        expiresAt: ${JSON.stringify(matchedLive.expiresAt)},`
            );
          }
        }
        return updated;
      }

      return itemText;
    });

    // 2. INSERT net-new live rotating drops for Crumbl, Salt & Straw & PopUp Bagels!
    const toInsert = [];
    if (brandSlug === "crumbl" && crumblData) {
      const weeklyCandidates = [...crumblData.rotating, ...crumblData.specialClassics];
      for (const liveItem of weeklyCandidates) {
        const alreadyExists =
          existingSlugs.has(liveItem.slug) ||
          existingNames.some((n) => tokenOverlap(n, liveItem.title) >= 0.72);
        if (!alreadyExists) {
          toInsert.push({ item: liveItem, group: "This Week's Pink Box" });
        }
      }
    } else if (brandSlug === "salt-and-straw" && saltAndStrawMonthly) {
      for (const liveItem of saltAndStrawMonthly.flavors) {
        const alreadyExists =
          existingSlugs.has(liveItem.slug) ||
          existingNames.some((n) => tokenOverlap(n, liveItem.title) >= 0.72);
        if (!alreadyExists) {
          toInsert.push({
            item: { ...liveItem, expiresAt: rollingIsoDate(30) },
            group: "Monthly Limited Series",
          });
        }
      }
    } else if (brandSlug === "popup-bagels" && popupBagels.length > 0) {
      for (const liveItem of liveItems) {
        const alreadyExists =
          existingSlugs.has(liveItem.slug) ||
          existingNames.some((n) => tokenOverlap(n, liveItem.title) >= 0.72);
        if (!alreadyExists) {
          toInsert.push({ item: liveItem, group: "Weekly Schmear Drops" });
        }
      }
    }

    if (toInsert.length > 0) {
      const itemsMarker = "items: [\n";
      const itemsPos = block.indexOf(itemsMarker);
      if (itemsPos !== -1) {
        const insertStr = toInsert
          .map(({ item, group }) => {
            insertedCount++;
            console.log(`  ✨ Adding net-new live drop: ${brandSlug}/${item.slug} (${item.title})`);
            return formatCatalogItemBlock(item, brandSlug, group);
          })
          .join("\n");
        block =
          block.slice(0, itemsPos + itemsMarker.length) +
          insertStr +
          "\n" +
          block.slice(itemsPos + itemsMarker.length);
      }
    }

    src = src.slice(0, brandStart) + block + src.slice(brandEnd);
  }

  // 3. Sync src/data/weekly-specials.ts directly from live official brand feeds!
  const specialsOrig = fs.readFileSync(SPECIALS_PATH, "utf8");
  const { out: specialsUpdated, updatedSpecials } = updateWeeklySpecialsFile(specialsOrig, {
    crumblData,
    saltAndStrawMonthly,
    popupBagels,
    jenisLive: liveByBrand["jenis-ice-cream"],
    magnoliaData,
    dirtyDoughFlavors,
  });

  console.log(
    `\nSummary: ${updatedDates} brands verified, ${insertedCount} net-new drops added, ${archivedCount} expired drops archived (ratings preserved), ${reactivatedCount} drops re-activated, ${updatedSpecials} weekly-specials cards synced.`
  );

  if (WRITE) {
    if (insertedCount > 0 || archivedCount > 0 || reactivatedCount > 0 || updatedDates > 0) {
      fs.writeFileSync(CATALOG_PATH, src);
      console.log(`✅ Wrote updated ${CATALOG_PATH}`);
    }
    if (specialsUpdated !== specialsOrig) {
      fs.writeFileSync(SPECIALS_PATH, specialsUpdated);
      console.log(`✅ Wrote updated ${SPECIALS_PATH}`);
    }
  } else {
    console.log("Dry-run complete (pass --write to persist changes).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
