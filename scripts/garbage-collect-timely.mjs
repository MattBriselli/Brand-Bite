#!/usr/bin/env node
/**
 * BrandBite Site-Wide Timely Garbage Collector
 *
 * Keeps every dated surface fresh with built-in self-destruct enforcement:
 *  1. `src/data/brand-catalogs.ts`:
 *     - Auto-archives expired `upcoming` items past `launchesAt` / `expiresAt` / parsed `windowLabel`
 *       (preserving slugs & user ratings; renames `"Next Week's Spoilers"` -> `"Past Drops Archive"`).
 *     - Auto-archives expired dated `new-drop` items past `expiresAt` or explicit end dates in `windowLabel`.
 *     - Strips bare-homepage `productUrl` entries (e.g. `https://crumblcookies.com/`) so individual
 *       items never link to generic homepages.
 *  2. `src/data/weekly-specials.ts`:
 *     - Removes expired specials past their `expiresAt` timestamp.
 *  3. `src/data/generated-polls.json`:
 *     - Audits open/closed poll windows for reporting.
 *
 * Usage:
 *   node scripts/garbage-collect-timely.mjs          # dry-run report
 *   node scripts/garbage-collect-timely.mjs --write  # persist cleanups to repo
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { syncSeasonalAssets } from "./sync-seasonal-assets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WRITE = process.argv.includes("--write");
const NOW_MS = Date.now();
const TODAY_ISO = new Date(NOW_MS).toISOString().slice(0, 10);

const MONTHS = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function isBareHomepageUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return trimmed === "/";
  try {
    const parsed = new URL(trimmed);
    const p = parsed.pathname.replace(/\/+$/, "");
    return p === "" && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

function parseIsoEndOfDayMs(iso) {
  if (!iso || typeof iso !== "string") return null;
  const t = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    const [y, m, d] = t.split("-").map(Number);
    return Date.UTC(y, m - 1, d, 23, 59, 59);
  }
  const ms = Date.parse(t);
  return Number.isFinite(ms) ? ms : null;
}

function parseWindowEndDateMs(windowLabel, referenceDateMs = NOW_MS) {
  if (!windowLabel || typeof windowLabel !== "string") return null;
  const text = windowLabel.trim();
  const refDate = new Date(referenceDateMs);
  const refYear = refDate.getUTCFullYear();
  const refMonth = refDate.getUTCMonth();

  const resolveYear = (monthIdx, explicitYear) => {
    if (explicitYear) return Number(explicitYear);
    if (refMonth >= 9 && monthIdx <= 2) return refYear + 1;
    if (refMonth <= 1 && monthIdx >= 10) return refYear - 1;
    return refYear;
  };

  // Range: "Nov 30 – Dec 5", "Drops Dec 7 – Dec 13", "Nov 2 – Jan 3"
  const rm = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})\s*[–—-]\s*(?:(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?(\d{1,2})(?:,?\s*(202\d))?\b/i
  );
  if (rm) {
    const startMonth = MONTHS[rm[1].toLowerCase()];
    const endMonth = rm[3] ? MONTHS[rm[3].toLowerCase()] : startMonth;
    const endDay = Number(rm[4]);
    if (endMonth !== undefined && endDay >= 1 && endDay <= 31) {
      let year = resolveYear(endMonth, rm[5]);
      if (!rm[5] && startMonth !== undefined && endMonth < startMonth && refMonth >= 9) {
        year = refYear + 1;
      }
      return Date.UTC(year, endMonth, endDay, 23, 59, 59);
    }
  }

  // Single verb + date: "Through Dec 6", "Drops Dec 10", "Launches Jan 12, 2027"
  const sm = text.match(
    /\b(?:through|thru|until|ends?|ending|drops?|dropping|launches?|launching|arrives?|arriving)\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(202\d))?\b/i
  );
  if (sm) {
    const monthIdx = MONTHS[sm[1].toLowerCase()];
    const day = Number(sm[2]);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      return Date.UTC(resolveYear(monthIdx, sm[3]), monthIdx, day, 23, 59, 59);
    }
  }

  // Weekly drop phrasing: "Dec 3 Drop" -> expires 7 days after drop date
  const dm = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:,?\s*(202\d))?\s+drop\b/i
  );
  if (dm) {
    const monthIdx = MONTHS[dm[1].toLowerCase()];
    const day = Number(dm[2]);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      return Date.UTC(resolveYear(monthIdx, dm[3]), monthIdx, day + 7, 23, 59, 59);
    }
  }

  return null;
}

// 1. Garbage-collect src/data/brand-catalogs.ts
function gcBrandCatalogs() {
  const filePath = path.join(ROOT, "src/data/brand-catalogs.ts");
  const original = fs.readFileSync(filePath, "utf8");
  let archivedUpcoming = 0;
  let archivedDrops = 0;
  let strippedGenericUrls = 0;

  const itemBlockRe =
    /\{\s*\n\s*slug:\s*"([^"]+)",\s*\n\s*name:\s*(?:"([^"]+)"|'([^']+)')[\s\S]*?tags:\s*\[[^\]]*\],?\s*\n\s*\}/g;

  const updated = original.replace(itemBlockRe, (block, slug, n1, n2) => {
    const name = n1 || n2 || slug;
    let out = block;

    const status = out.match(/status:\s*"([^"]+)"/)?.[1];
    const windowLabel = out.match(/windowLabel:\s*"([^"]+)"/)?.[1];
    const expiresAt = out.match(/expiresAt:\s*"([^"]+)"/)?.[1];
    const launchesAt = out.match(/launchesAt:\s*"([^"]+)"/)?.[1];
    const productUrl = out.match(/productUrl:\s*"([^"]+)"/)?.[1];

    // Strip bare-homepage productUrl so individual items never bounce to root domains
    if (productUrl && isBareHomepageUrl(productUrl)) {
      out = out.replace(/\n\s*productUrl:\s*"[^"]+",?/, "");
      strippedGenericUrls++;
      console.log(`  🔗 Stripped bare homepage productUrl from ${slug} (${productUrl})`);
    }

    if (status === "upcoming" || status === "new-drop") {
      const explicitExpiry = parseIsoEndOfDayMs(expiresAt);
      const explicitLaunch = status === "upcoming" ? parseIsoEndOfDayMs(launchesAt) : null;
      const windowEnd = parseWindowEndDateMs(windowLabel, NOW_MS);
      const deadlineMs = explicitExpiry ?? explicitLaunch ?? windowEnd;

      if (deadlineMs !== null && NOW_MS > deadlineMs) {
        const deadlineIso = new Date(deadlineMs).toISOString().slice(0, 10);
        if (status === "upcoming") {
          archivedUpcoming++;
          console.log(
            `  🧹 Self-destructed expired UPCOMING item: ${slug} ("${name}" — window: "${windowLabel || launchesAt || expiresAt}", expired ${deadlineIso})`
          );
        } else {
          archivedDrops++;
          console.log(
            `  🧹 Archived expired NEW-DROP item: ${slug} ("${name}" — window: "${windowLabel || expiresAt}", ended ${deadlineIso})`
          );
        }

        out = out.replace(/status:\s*"(?:upcoming|new-drop)"/, `status: "archived"`);
        if (!/archivedAt:/.test(out)) {
          out = out.replace(
            /status:\s*"archived",/,
            `status: "archived",\n        archivedAt: "${TODAY_ISO}",`
          );
        }
        // Clean stale spoiler / "this week" group labels on archived items
        out = out.replace(
          /group:\s*"(?:Next Week's Spoilers|This Week's Pink Box)"/,
          `group: "Past Drops Archive"`
        );
      }
    }

    return out;
  });

  if (WRITE && updated !== original) {
    fs.writeFileSync(filePath, updated);
    console.log(`✅ Updated ${filePath}`);
  }

  return { archivedUpcoming, archivedDrops, strippedGenericUrls, changed: updated !== original };
}

// 2. Garbage-collect expired entries in src/data/weekly-specials.ts
function gcWeeklySpecials() {
  const filePath = path.join(ROOT, "src/data/weekly-specials.ts");
  const original = fs.readFileSync(filePath, "utf8");
  let removed = 0;

  // Match individual objects inside WEEKLY_SPECIALS array
  const objRe = /\n  \{\n    id:\s*"([^"]+)"[\s\S]*?\n  \},/g;
  const updated = original.replace(objRe, (block, id) => {
    const expStr = block.match(/expiresAt:\s*"([^"]+)"/)?.[1];
    if (!expStr) return block;
    const expMs = parseIsoEndOfDayMs(expStr);
    if (expMs !== null && NOW_MS > expMs) {
      removed++;
      console.log(`  🧹 Pruned expired weekly special: ${id} (expired ${expStr})`);
      return "";
    }
    return block;
  });

  if (WRITE && updated !== original) {
    fs.writeFileSync(filePath, updated);
    console.log(`✅ Updated ${filePath}`);
  }

  return { removed, changed: updated !== original };
}

// 3. Report status of generated-polls.json
function auditPolls() {
  const filePath = path.join(ROOT, "src/data/generated-polls.json");
  if (!fs.existsSync(filePath)) return { open: 0, closed: 0 };
  const polls = JSON.parse(fs.readFileSync(filePath, "utf8"));
  let open = 0;
  let closed = 0;
  for (const p of Array.isArray(polls) ? polls : []) {
    const closeMs = Date.parse(p.closesAt || "");
    if (Number.isFinite(closeMs) && NOW_MS > closeMs) closed++;
    else open++;
  }
  return { open, closed };
}

// 4. Auto-transition expired seasonal holiday flair in src/config/seasonal-theme.ts
function gcSeasonalTheme() {
  const filePath = path.join(ROOT, "src/config/seasonal-theme.ts");
  if (!fs.existsSync(filePath)) return { transitioned: false, changed: false };
  const original = fs.readFileSync(filePath, "utf8");
  const active = original.match(/export const ACTIVE_SEASONAL_THEME[^=]*=\s*"([^"]+)"/)?.[1];
  const exp = original.match(/export const SEASONAL_THEME_EXPIRES_AT[^=]*=\s*"([^"]+)"/)?.[1];
  const fallback = original.match(/export const SEASONAL_THEME_FALLBACK[^=]*=\s*"([^"]+)"/)?.[1] || "classic";
  if (!exp) return { transitioned: false, changed: false };
  const expMs = parseIsoEndOfDayMs(exp);
  if (expMs !== null && NOW_MS > expMs && active && active !== fallback) {
    let updated = original.replace(
      /(export const ACTIVE_SEASONAL_THEME[^=]*=\s*)"[^"]+"/,
      `$1"${fallback}"`
    );
    updated = updated.replace(
      /(export const SEASONAL_THEME_EXPIRES_AT[^=]*=\s*)"[^"]+"/,
      `$1null`
    );
    console.log(
      `  🗓️  Auto-transitioned expired seasonal theme "${active}" (ended ${exp}) -> "${fallback}"`
    );
    if (WRITE && updated !== original) {
      fs.writeFileSync(filePath, updated);
      console.log(`✅ Updated ${filePath}`);
      try {
        syncSeasonalAssets({ theme: fallback });
      } catch (err) {
        console.warn(`⚠️  Could not regenerate seasonal logo assets for "${fallback}": ${err.message}`);
      }
    }
    return { transitioned: true, changed: updated !== original };
  }
  return { transitioned: false, changed: false };
}

console.log(`🗑️  Running BrandBite site-wide timely garbage collection (${TODAY_ISO})...`);
const catRes = gcBrandCatalogs();
const specRes = gcWeeklySpecials();
const themeRes = gcSeasonalTheme();
const pollRes = auditPolls();

console.log(
  `\nSummary: ${catRes.archivedUpcoming} expired upcoming archived, ${catRes.archivedDrops} expired drops archived, ${catRes.strippedGenericUrls} bare-homepage URLs stripped, ${specRes.removed} expired specials pruned, theme transitioned: ${themeRes.transitioned ? "yes" : "no"}, polls (${pollRes.open} open / ${pollRes.closed} closed).`
);

if (!WRITE && (catRes.changed || specRes.changed || themeRes.changed)) {
  console.log("Dry-run complete (pass --write to apply cleanups).");
}
