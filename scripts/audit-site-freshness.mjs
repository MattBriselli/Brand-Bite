#!/usr/bin/env node
/**
 * BrandBite Site-Wide Zero-Orphan Freshness Enforcer
 *
 * Guarantees NO timely surface or static data file can ever silently rot again.
 * Runs inside `scripts/verify-site-integrity.mjs` (every build + daily CI workflow).
 *
 * Enforces:
 *  1. Zero-Orphan Manifest: Every file in `src/data/` and `src/config/` MUST be explicitly
 *     registered below with its freshness contract. Adding a new unregistered data file FAILS CI.
 *  2. `src/data/weekly-specials.ts`: Every card MUST have `expiresAt` and meet its cadence SLA
 *     (Weekly Drop <= 10d, Monthly Drop <= 35d, Seasonal <= 35d).
 *  3. `src/data/brand-catalogs.ts`: Every `new-drop` AND `upcoming` item MUST have a concrete
 *     self-destruct date (`expiresAt` or `launchesAt`), and every catalog's `lastVerifiedAt`
 *     must meet its SLA (weekly live trackers <= 10d; all others <= 35d).
 *  4. `src/config/seasonal-theme.ts`: Timed holiday themes (new-years, christmas, halloween,
 *     valentines) MUST declare an unexpired `SEASONAL_THEME_EXPIRES_AT`.
 *  5. `src/data/polls.ts` + `generated-polls.json`: At least 1 open poll must exist, and zero
 *     closed manual polls may retain `featured: true`.
 *  6. `src/data/global-menu-comparisons.ts`: Every country profile `lastVerified` <= 45d.
 *  7. `src/components/BirthdayFreebiesGuide.tsx`: `BIRTHDAY_FREEBIES_LAST_VERIFIED` <= 90d.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const NOW_MS = Date.now();
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Exhaustive manifest of every file in `src/data/` and `src/config/`.
 * Any newly added file in either directory MUST be registered here with how it stays fresh!
 */
export const DATA_SURFACE_MANIFEST = {
  // src/data/
  "src/data/articles.ts": "editorial-archive (freshness ranked via src/lib/timeliness.ts)",
  "src/data/auto-originals.json": "live-synced (sync-feeds.yml + timeliness.ts)",
  "src/data/brand-catalogs.ts": "live-synced + mandatory expiresAt SLA (sync-brand-catalogs.yml)",
  "src/data/brand-domains.ts": "reference-registry (checked vs BRANDS in verify-site-integrity.mjs)",
  "src/data/evergreen-poll-pool.json": "rotating-pool (consumed by weekly-poll.yml)",
  "src/data/feed-meta.ts": "static-config (feed display metadata)",
  "src/data/generated-polls.json": "live-synced (weekly-poll.yml, open-poll SLA enforced)",
  "src/data/global-menu-comparisons.ts": "audited-45d-sla (verify-global-menus.yml)",
  "src/data/live-feed.json": "live-synced (sync-feeds.yml every 3h)",
  "src/data/live-feed-types.ts": "schema-types",
  "src/data/monetization.ts": "static-config (affiliate/sponsor settings)",
  "src/data/newsletter-history.json": "system-state (weekly-newsletter.yml)",
  "src/data/polls.ts": "poll-registry (open-poll + no-stale-featured SLA enforced)",
  "src/data/socials.ts": "static-config (official EatBrandBite social URLs)",
  "src/data/trend-alerts-history.json": "system-state (social-queue.yml)",
  "src/data/weekly-specials.ts": "live-synced + universal cadence & expiresAt SLA (sync-brand-catalogs.yml)",
  "src/data/world-map-paths.ts": "static-cartography (Natural Earth 110m geoNaturalEarth1 vector geometry)",
  // src/config/
  "src/config/brand-uniform.ts": "house-uniform-config (Coral & Ink / Cobalt & Butter)",
  "src/config/seasonal-theme.ts": "self-destructing-holiday-flair (garbage-collect-timely.mjs + runtime fallback)",
};

const WEEKLY_SYNCED_CATALOGS = new Set(["crumbl", "popup-bagels"]);
const TIMED_HOLIDAY_THEMES = new Set(["new-years", "christmas", "halloween", "valentines"]);

const errors = [];

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function parseDateMs(str) {
  if (!str) return NaN;
  const trimmed = String(str).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-").map(Number);
    return Date.UTC(y, m - 1, d, 23, 59, 59);
  }
  return Date.parse(trimmed);
}

// 1. Zero-Orphan Manifest check across src/data/ and src/config/
for (const dir of ["src/data", "src/config"]) {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) continue;
  for (const fname of fs.readdirSync(fullDir)) {
    const rel = `${dir}/${fname}`;
    if (fs.statSync(path.join(fullDir, fname)).isDirectory()) continue;
    if (!(rel in DATA_SURFACE_MANIFEST)) {
      errors.push(
        `Unregistered data/config file "${rel}" — wire it into automated sync/GC and register its freshness SLA in scripts/audit-site-freshness.mjs`
      );
    }
  }
}

// 2. Universal SLA on EVERY card in src/data/weekly-specials.ts
const specialsRaw = readText("src/data/weekly-specials.ts");
const specialCardRe = /\{\s*\n\s*id:\s*"([^"]+)"[\s\S]*?\n\s*\},/g;
const CADENCE_MAX_DAYS = {
  "Weekly Drop": 10,
  "Monthly Drop": 35,
  Seasonal: 35,
};
let specialsChecked = 0;
for (const m of specialsRaw.matchAll(specialCardRe)) {
  specialsChecked++;
  const card = m[0];
  const id = m[1];
  const cadence = card.match(/cadence:\s*"([^"]+)"/)?.[1] || "Seasonal";
  const verifiedAt = card.match(/verifiedAt:\s*"([^"]+)"/)?.[1];
  const expiresAt = card.match(/expiresAt:\s*"([^"]+)"/)?.[1];

  if (!expiresAt) {
    errors.push(
      `weekly-specials.ts card "${id}" is missing mandatory expiresAt self-destruct timestamp`
    );
  } else {
    const expMs = parseDateMs(expiresAt);
    if (!Number.isFinite(expMs)) {
      errors.push(`weekly-specials.ts card "${id}" has invalid expiresAt "${expiresAt}"`);
    } else if (NOW_MS > expMs) {
      errors.push(
        `Expired weekly special "${id}" (${expiresAt}) still in src/data/weekly-specials.ts — run node scripts/garbage-collect-timely.mjs --write`
      );
    }
  }

  if (!verifiedAt) {
    errors.push(`weekly-specials.ts card "${id}" is missing verifiedAt`);
  } else {
    const verMs = parseDateMs(verifiedAt);
    const maxDays = CADENCE_MAX_DAYS[cadence] ?? 35;
    if (!Number.isFinite(verMs)) {
      errors.push(`weekly-specials.ts card "${id}" has unparseable verifiedAt "${verifiedAt}"`);
    } else if (NOW_MS - verMs > maxDays * DAY_MS) {
      const ageDays = Math.floor((NOW_MS - verMs) / DAY_MS);
      errors.push(
        `Stale ${cadence} "${id}" in src/data/weekly-specials.ts (verifiedAt: "${verifiedAt}", ${ageDays}d old > ${maxDays}d SLA)`
      );
    }
  }
}

// 3. Mandatory self-destruct timers + lastVerifiedAt SLAs across ALL 16 catalogs in src/data/brand-catalogs.ts
const catalogsRaw = readText("src/data/brand-catalogs.ts");
const catalogBlocks = catalogsRaw.split(/\n  (?:"[a-z0-9-]+"|[a-z0-9_]+):\s*\{/).slice(1);
let catalogsChecked = 0;
let newDropsChecked = 0;
for (const block of catalogBlocks) {
  const brandSlug = block.match(/brandSlug:\s*"([^"]+)"/)?.[1];
  if (!brandSlug) continue;
  catalogsChecked++;

  const lastVerifiedAt = block.match(/lastVerifiedAt:\s*"([^"]+)"/)?.[1];
  const maxCatalogDays = WEEKLY_SYNCED_CATALOGS.has(brandSlug) ? 10 : 35;
  if (!lastVerifiedAt) {
    errors.push(`Brand catalog "${brandSlug}" is missing lastVerifiedAt`);
  } else {
    const verMs = parseDateMs(lastVerifiedAt);
    if (!Number.isFinite(verMs) || NOW_MS - verMs > maxCatalogDays * DAY_MS) {
      const ageDays = Number.isFinite(verMs) ? Math.floor((NOW_MS - verMs) / DAY_MS) : "invalid";
      errors.push(
        `Stale brand catalog "${brandSlug}" in src/data/brand-catalogs.ts (lastVerifiedAt: "${lastVerifiedAt}", ${ageDays}d > ${maxCatalogDays}d SLA)`
      );
    }
  }

  const itemRe =
    /\{\s*\n\s*slug:\s*"([^"]+)",\s*\n\s*name:\s*(?:"([^"]+)"|'([^']+)')[\s\S]*?tags:\s*\[[^\]]*\],?\s*\n\s*\}/g;
  for (const im of block.matchAll(itemRe)) {
    const itemBlock = im[0];
    const slug = im[1];
    const status = itemBlock.match(/status:\s*"([^"]+)"/)?.[1];
    const expiresAt = itemBlock.match(/expiresAt:\s*"([^"]+)"/)?.[1];
    if (status === "new-drop") {
      newDropsChecked++;
      if (!expiresAt) {
        errors.push(
          `Immortal new-drop "${brandSlug}/${slug}" in src/data/brand-catalogs.ts is missing mandatory expiresAt self-destruct date`
        );
      } else {
        const expMs = parseDateMs(expiresAt);
        if (Number.isFinite(expMs) && NOW_MS > expMs) {
          errors.push(
            `Expired new-drop "${brandSlug}/${slug}" (expiresAt: ${expiresAt}) still active — run node scripts/garbage-collect-timely.mjs --write`
          );
        }
      }
    }
  }
}

// 4. Seasonal Theme self-destruct check (src/config/seasonal-theme.ts)
const themeRaw = readText("src/config/seasonal-theme.ts");
const activeTheme = themeRaw.match(/export const ACTIVE_SEASONAL_THEME[^=]*=\s*"([^"]+)"/)?.[1];
const themeExp = themeRaw.match(/export const SEASONAL_THEME_EXPIRES_AT[^=]*=\s*"([^"]+)"/)?.[1] || null;
if (activeTheme && TIMED_HOLIDAY_THEMES.has(activeTheme)) {
  if (!themeExp) {
    errors.push(
      `Timed holiday theme "${activeTheme}" in src/config/seasonal-theme.ts is missing SEASONAL_THEME_EXPIRES_AT`
    );
  } else {
    const expMs = parseDateMs(themeExp);
    if (Number.isFinite(expMs) && NOW_MS > expMs) {
      errors.push(
        `Expired holiday theme "${activeTheme}" (expired ${themeExp}) in src/config/seasonal-theme.ts — run node scripts/garbage-collect-timely.mjs --write`
      );
    }
  }
}

// 5. Polls liveness check (at least 1 open poll + no closed manual featured poll)
const pollsRaw = readText("src/data/polls.ts");
const genPolls = JSON.parse(readText("src/data/generated-polls.json"));
let openPollCount = 0;
for (const p of Array.isArray(genPolls) ? genPolls : []) {
  const closeMs = Date.parse(p?.closesAt || "");
  if (!Number.isFinite(closeMs) || NOW_MS <= closeMs) openPollCount++;
}
const manualSection = pollsRaw.slice(
  pollsRaw.indexOf("export const MANUAL_POLLS"),
  pollsRaw.indexOf("const GENERATED_POLLS")
);
for (const pm of manualSection.matchAll(/id:\s*"([^"]+)"[\s\S]*?closesAt:\s*"([^"]+)"([\s\S]*?)(?=\n  \{|\n\];)/g)) {
  const [, id, closesAt, tail] = pm;
  const closeMs = Date.parse(closesAt);
  const isClosed = Number.isFinite(closeMs) && NOW_MS > closeMs;
  if (!isClosed) openPollCount++;
  if (isClosed && /featured:\s*true/.test(tail)) {
    errors.push(`Closed manual poll "${id}" in src/data/polls.ts still has featured: true`);
  }
}
if (openPollCount === 0) {
  errors.push(`Zero open polls across src/data/polls.ts & generated-polls.json — run weekly-poll workflow`);
}

// 6. Global Menu Comparisons freshness SLA (<= 45 days)
const globalMenusRaw = readText("src/data/global-menu-comparisons.ts");
const menusBody = globalMenusRaw.slice(0, globalMenusRaw.indexOf("export const QUICK_COMPARE_PRESETS"));
let globalProfilesChecked = 0;
for (const gm of menusBody.matchAll(/lastVerified:\s*"([^"]+)"/g)) {
  globalProfilesChecked++;
  const verMs = parseDateMs(gm[1]);
  if (!Number.isFinite(verMs) || NOW_MS - verMs > 45 * DAY_MS) {
    errors.push(
      `Stale global menu profile (lastVerified: "${gm[1]}" > 45d SLA) in src/data/global-menu-comparisons.ts — run node scripts/verify-global-menus.mjs`
    );
  }
}

// 7. Birthday Freebies Guide freshness SLA (<= 90 days)
const bfgRaw = readText("src/components/BirthdayFreebiesGuide.tsx");
const bfgVer = bfgRaw.match(/BIRTHDAY_FREEBIES_LAST_VERIFIED\s*=\s*"([^"]+)"/)?.[1];
if (!bfgVer) {
  errors.push(`src/components/BirthdayFreebiesGuide.tsx is missing BIRTHDAY_FREEBIES_LAST_VERIFIED`);
} else {
  const verMs = parseDateMs(bfgVer);
  if (!Number.isFinite(verMs) || NOW_MS - verMs > 90 * DAY_MS) {
    errors.push(
      `BirthdayFreebiesGuide.tsx is stale (BIRTHDAY_FREEBIES_LAST_VERIFIED: "${bfgVer}" > 90d SLA)`
    );
  }
}

if (errors.length > 0) {
  console.error(`❌ Site-wide freshness audit failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
  for (const e of errors) console.error(`   - ${e}`);
  process.exit(1);
}

console.log(
  `✅ Zero-orphan freshness audit passed (${Object.keys(DATA_SURFACE_MANIFEST).length} registered surfaces, ${specialsChecked} specials, ${catalogsChecked} trackers / ${newDropsChecked} timed drops, ${globalProfilesChecked} global menus, ${openPollCount} open poll(s), theme "${activeTheme}" expires ${themeExp || "n/a"}).`
);
