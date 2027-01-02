#!/usr/bin/env node
/**
 * BrandBite Pre-Build Site Integrity Verifier
 *
 * Catches systemic data & reference drift BEFORE Next.js builds or deploys:
 *  1. Every `brandSlug` in BirthdayFreebiesGuide, brand-catalogs, weekly-specials,
 *     generated-polls, evergreen-poll-pool, and auto-originals exists in canonical BRANDS.
 *  2. Every local `/images/...` path referenced in articles, auto-originals, or catalogs exists in `public/`.
 *  3. Every auto-original has a valid FoodCategory, non-generic product image, no unsplit
 *     comma-separated multi-code strings, and zero forbidden editorial copy.
 *  4. Core JSON data & public feeds parse cleanly with unique slugs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditPost } from "./audit-recent-posts.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ALLOWED_SPECIAL_SLUGS = new Set(["industry-wire"]);
const VALID_CATEGORIES = new Set([
  "Burgers & Sandwiches",
  "Chicken & Wings",
  "Tacos & Burritos",
  "Pizza & Italian",
  "Breakfast & Diners",
  "Coffee & Drinks",
  "Cookies & Sweets",
  "Chips & Crisps",
  "Frozen & Grocery",
]);
const FORBIDDEN_COPY_RE = /Matt Briselli|Matty B|Snack Wire|\bAI-powered\b|\bAI-free\b|\bnot AI\b/i;
const GENERIC_IMAGE_RE =
  /(?:^|[/_-])(?:explainers?|what-you-cant|brandbite-avatar|brand-logo|storefront|exterior|signage|default-share|placeholder|favicon|generic-header)(?:[/_.-]|$)/i;

const errors = [];

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function readJson(relPath) {
  const full = path.join(ROOT, relPath);
  try {
    return JSON.parse(fs.readFileSync(full, "utf8"));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

function checkLocalImage(sourceLabel, imgPath) {
  if (!imgPath || typeof imgPath !== "string") return;
  if (!imgPath.startsWith("/")) return;
  const clean = imgPath.split(/[?#]/)[0];
  const full = path.join(ROOT, "public", clean);
  if (!fs.existsSync(full)) {
    errors.push(`Missing local image (${sourceLabel}): ${imgPath}`);
  }
}

// 1. Canonical BRANDS slugs from src/data/articles.ts
const articlesRaw = readText("src/data/articles.ts");
const brandsSectionStart = articlesRaw.indexOf("export const BRANDS");
const brandsSection = brandsSectionStart >= 0 ? articlesRaw.slice(brandsSectionStart) : articlesRaw;
const canonicalBrandSlugs = new Set(
  [...brandsSection.matchAll(/"slug":\s*"([^"]+)"/g)].map((m) => m[1])
);
if (canonicalBrandSlugs.size < 100) {
  errors.push(`Failed to parse canonical BRANDS from src/data/articles.ts (found ${canonicalBrandSlugs.size})`);
}

function checkBrandSlug(sourceLabel, slug) {
  if (!slug || typeof slug !== "string") return;
  if (ALLOWED_SPECIAL_SLUGS.has(slug)) return;
  if (!canonicalBrandSlugs.has(slug)) {
    errors.push(`Unknown brandSlug "${slug}" in ${sourceLabel}`);
  }
}

// 2. Check BirthdayFreebiesGuide.tsx brandSlugs
const bfgRaw = readText("src/components/BirthdayFreebiesGuide.tsx");
for (const m of bfgRaw.matchAll(/brandSlug:\s*"([^"]+)"/g)) {
  checkBrandSlug("src/components/BirthdayFreebiesGuide.tsx", m[1]);
}

// 3. Check brand-catalogs.ts brandSlugs, local images, self-destruct timers & significant links
const catalogsRaw = readText("src/data/brand-catalogs.ts");
for (const m of catalogsRaw.matchAll(/brandSlug:\s*"([^"]+)"/g)) {
  checkBrandSlug("src/data/brand-catalogs.ts", m[1]);
}
for (const m of catalogsRaw.matchAll(/(?:heroImage|image):\s*"(\/images\/[^"]+)"/g)) {
  checkLocalImage("src/data/brand-catalogs.ts", m[1]);
}
const isBareHomepage = (u) => {
  if (!u || typeof u !== "string") return false;
  const trimmed = u.trim();
  if (trimmed.startsWith("/")) return trimmed === "/";
  try {
    const p = new URL(trimmed);
    return p.pathname.replace(/\/+$/, "") === "" && !p.search && !p.hash;
  } catch {
    return false;
  }
};
const nowIntegrityMs = Date.now();
const catalogItemRe =
  /\{\s*\n\s*slug:\s*"([^"]+)",\s*\n\s*name:\s*(?:"([^"]+)"|'([^']+)')[\s\S]*?tags:\s*\[[^\]]*\],?\s*\n\s*\}/g;
for (const m of catalogsRaw.matchAll(catalogItemRe)) {
  const block = m[0];
  const slug = m[1];
  const status = block.match(/status:\s*"([^"]+)"/)?.[1];
  const productUrl = block.match(/productUrl:\s*"([^"]+)"/)?.[1];
  const sourceUrl = block.match(/sourceUrl:\s*"([^"]+)"/)?.[1];
  const launchesAt = block.match(/launchesAt:\s*"([^"]+)"/)?.[1];
  const expiresAt = block.match(/expiresAt:\s*"([^"]+)"/)?.[1];

  if (productUrl && isBareHomepage(productUrl)) {
    errors.push(
      `Bare homepage productUrl on catalog item "${slug}" (${productUrl}) — links must be significant`
    );
  }
  if (sourceUrl && isBareHomepage(sourceUrl)) {
    errors.push(
      `Bare homepage sourceUrl on catalog item "${slug}" (${sourceUrl}) — link to the actual announcement/evidence`
    );
  }
  if (status === "upcoming") {
    if (!launchesAt && !expiresAt) {
      errors.push(
        `Upcoming catalog item "${slug}" is missing a self-destruct timer (launchesAt or expiresAt required)`
      );
    }
    const deadlineIso = expiresAt || launchesAt;
    if (deadlineIso) {
      const deadlineMs = /^\d{4}-\d{2}-\d{2}$/.test(deadlineIso)
        ? Date.UTC(...deadlineIso.split("-").map((n, i) => (i === 1 ? Number(n) - 1 : Number(n))), 23, 59, 59)
        : Date.parse(deadlineIso);
      if (Number.isFinite(deadlineMs) && nowIntegrityMs > deadlineMs) {
        errors.push(
          `Expired upcoming catalog item "${slug}" (deadline ${deadlineIso} is in the past) — run node scripts/garbage-collect-timely.mjs --write`
        );
      }
    }
    if (!sourceUrl || isBareHomepage(sourceUrl)) {
      errors.push(
        `Upcoming catalog item "${slug}" must include a significant sourceUrl explaining how we know it's coming soon`
      );
    }
  }
}

// 4. Check weekly-specials.ts brandSlugs, local images, expired items & Weekly Drop freshness SLA
const specialsRaw = readText("src/data/weekly-specials.ts");
for (const m of specialsRaw.matchAll(/brandSlug:\s*"([^"]+)"/g)) {
  checkBrandSlug("src/data/weekly-specials.ts", m[1]);
}
for (const m of specialsRaw.matchAll(/image:\s*"(\/images\/[^"]+)"/g)) {
  checkLocalImage("src/data/weekly-specials.ts", m[1]);
}
const specialCardRe = /\{\s*\n\s*id:\s*"([^"]+)"[\s\S]*?\n\s*\},/g;
const WEEKLY_DROP_MAX_AGE_MS = 10 * 24 * 60 * 60 * 1000;
for (const m of specialsRaw.matchAll(specialCardRe)) {
  const card = m[0];
  const id = m[1];
  const exp = card.match(/expiresAt:\s*"([^"]+)"/)?.[1];
  if (exp) {
    const expMs = Date.parse(exp);
    if (Number.isFinite(expMs) && nowIntegrityMs > expMs) {
      errors.push(
        `Expired weekly special "${id}" (${exp}) still present in src/data/weekly-specials.ts — run node scripts/garbage-collect-timely.mjs --write`
      );
    }
  }
  const cadence = card.match(/cadence:\s*"([^"]+)"/)?.[1];
  const verifiedAt = card.match(/verifiedAt:\s*"([^"]+)"/)?.[1];
  if (cadence === "Weekly Drop" && verifiedAt) {
    const verMs = Date.parse(verifiedAt);
    if (Number.isFinite(verMs) && nowIntegrityMs - verMs > WEEKLY_DROP_MAX_AGE_MS) {
      errors.push(
        `Stale Weekly Drop "${id}" in src/data/weekly-specials.ts (verifiedAt: "${verifiedAt}" is >10 days old) — run node scripts/sync-brand-catalogs.mjs --write`
      );
    }
  }
}

// 5. Check static ARTICLES local images
for (const m of articlesRaw.matchAll(/(?:image|src):\s*"(\/images\/[^"]+)"/g)) {
  checkLocalImage("src/data/articles.ts", m[1]);
}

// 6. Check auto-originals.json
const autoOriginals = readJson("src/data/auto-originals.json");
if (Array.isArray(autoOriginals)) {
  const seenOrigSlugs = new Set();
  for (const o of autoOriginals) {
    if (!o?.slug) {
      errors.push("auto-originals.json entry missing slug");
      continue;
    }
    if (seenOrigSlugs.has(o.slug)) {
      errors.push(`Duplicate auto-original slug: ${o.slug}`);
    }
    seenOrigSlugs.add(o.slug);

    checkBrandSlug(`auto-originals.json (${o.slug})`, o.brandSlug);
    if (!VALID_CATEGORIES.has(o.category)) {
      errors.push(`Invalid category "${o.category}" in auto-originals.json (${o.slug})`);
    }
    if (o.image) {
      checkLocalImage(`auto-originals.json (${o.slug})`, o.image);
      if (GENERIC_IMAGE_RE.test(o.image)) {
        errors.push(`Generic/stock/logo image in auto-originals.json (${o.slug}): ${o.image}`);
      }
    }
    if (o.dealCode && /[,;|]/.test(o.dealCode)) {
      errors.push(`Unsplit multi-code dealCode in auto-originals.json (${o.slug}): "${o.dealCode}"`);
    }
    if (o.quickFacts?.promoCode && /[,;|]/.test(o.quickFacts.promoCode)) {
      errors.push(
        `Unsplit multi-code quickFacts.promoCode in auto-originals.json (${o.slug}): "${o.quickFacts.promoCode}"`
      );
    }
    if (Array.isArray(o.quickFacts?.promoCodes)) {
      for (const pc of o.quickFacts.promoCodes) {
        if (pc?.code && /[,;|]/.test(pc.code)) {
          errors.push(
            `Unsplit multi-code quickFacts.promoCodes entry in auto-originals.json (${o.slug}): "${pc.code}"`
          );
        }
      }
    }
    const sectionText = Array.isArray(o.sections)
      ? o.sections
          .flatMap((s) => [s?.heading || "", ...(s?.items || []), ...(s?.tryItems || []), ...(s?.skipItems || [])])
          .join(" ")
      : "";
    const fullText = `${o.title || ""} ${o.subtitle || ""} ${o.tldr || ""} ${o.quickFacts?.dietaryNote || ""} ${sectionText} ${(o.body || []).join(" ")}`;
    if (FORBIDDEN_COPY_RE.test(fullText)) {
      errors.push(`Forbidden editorial copy in auto-originals.json (${o.slug})`);
    }
    if (/\b\d{2,4}\s*calories\b|\bNutrition Facts\b/i.test(fullText)) {
      errors.push(`Calorie/nutrition count violation in auto-originals.json (${o.slug})`);
    }
    if (/^https?:\/\//i.test(o.quickFacts?.whereToGet || "")) {
      errors.push(`Raw URL in quickFacts.whereToGet in auto-originals.json (${o.slug}): ${o.quickFacts.whereToGet}`);
    }
    if (/\[https?:\/\/[^\]]+\]\(https?:\/\//.test(fullText)) {
      errors.push(`Raw URL used as markdown link text in auto-originals.json (${o.slug})`);
    }
    if (/`CODE`\s+not\s+required|\*\*Promo Code:\*\*\s*None/i.test(fullText)) {
      errors.push(`Negative/fake promo-code filler in auto-originals.json (${o.slug})`);
    }
    if (
      Array.isArray(o.sections) &&
      o.sections.some(
        (s) =>
          !(Array.isArray(s?.items) && s.items.length > 0) &&
          !(Array.isArray(s?.tryItems) && s.tryItems.length > 0) &&
          !(Array.isArray(s?.skipItems) && s.skipItems.length > 0)
      )
    ) {
      errors.push(`Empty section in auto-originals.json (${o.slug})`);
    }
    if (o.publishedAt >= "2026-12-01" && /\bJan(?:uary)?\s+2026\b/i.test(o.seoTitle || "")) {
      errors.push(`Stale "Jan 2026" in seoTitle in auto-originals.json (${o.slug}): ${o.seoTitle}`);
    }

    // 6b. Run full editorial auditPost() blocking gate on every auto-original (FAIL severity blocks build/push)
    const auditRes = auditPost(o);
    for (const finding of auditRes.findings || []) {
      if (finding.severity === "FAIL") {
        errors.push(`Editorial audit FAIL [${finding.code}] on auto-originals.json (${o.slug}): ${finding.msg}`);
      }
    }
  }
}

// 7. Check polls JSON files
for (const pollFile of ["src/data/generated-polls.json", "src/data/evergreen-poll-pool.json"]) {
  const polls = readJson(pollFile);
  if (Array.isArray(polls)) {
    const seenIds = new Set();
    for (const p of polls) {
      const key = p.id || p.slug;
      if (seenIds.has(key)) errors.push(`Duplicate poll key "${key}" in ${pollFile}`);
      seenIds.add(key);
      for (const opt of p.options || []) {
        if (opt.brandSlug) checkBrandSlug(`${pollFile} (${key})`, opt.brandSlug);
      }
    }
  }
}

// 8. Check live-feed.json, sync-feeds.mjs & brand-press-rooms.json use only canonical brand slugs
const liveFeed = readJson("src/data/live-feed.json");
if (liveFeed && Array.isArray(liveFeed.items)) {
  const seenBadFeedSlugs = new Set();
  for (const item of liveFeed.items) {
    if (item.brandSlug && item.brandSlug !== "industry-wire" && !canonicalBrandSlugs.has(item.brandSlug)) {
      if (!seenBadFeedSlugs.has(item.brandSlug)) {
        seenBadFeedSlugs.add(item.brandSlug);
        errors.push(`Non-canonical brandSlug "${item.brandSlug}" in src/data/live-feed.json (would 404 at /brands/${item.brandSlug})`);
      }
    }
    for (const cs of item.crossoverBrandSlugs || []) {
      if (cs && cs !== "industry-wire" && !canonicalBrandSlugs.has(cs)) {
        if (!seenBadFeedSlugs.has(cs)) {
          seenBadFeedSlugs.add(cs);
          errors.push(`Non-canonical crossoverBrandSlugs entry "${cs}" in src/data/live-feed.json (would 404 at /brands/${cs})`);
        }
      }
    }
  }
}
const syncFeedsRaw = readText("scripts/sync-feeds.mjs");
for (const m of syncFeedsRaw.matchAll(/\bslug:\s*"([a-z0-9-]+)"/g)) {
  if (m[1] !== "industry-wire") checkBrandSlug("scripts/sync-feeds.mjs", m[1]);
}
const pressRooms = readJson("scripts/brand-press-rooms.json");
const pressRoomEntries = [
  ...(Array.isArray(pressRooms?.pressRooms) ? pressRooms.pressRooms : []),
  ...(Array.isArray(pressRooms?.feeds) ? pressRooms.feeds : []),
];
if (pressRoomEntries.length === 0) {
  errors.push("Failed to parse pressRooms entries from scripts/brand-press-rooms.json");
}
for (const entry of pressRoomEntries) {
  if (entry?.slug) checkBrandSlug("scripts/brand-press-rooms.json", entry.slug);
}

// 9. Check brand-domains.ts and scripts/brand-ig-handles.mjs stay synced with canonical BRANDS
const domainsRaw = readText("src/data/brand-domains.ts");
const domainSlugs = new Set([...domainsRaw.matchAll(/"([a-z0-9-]+)"\s*:/g)].map((m) => m[1]));
const missingDomains = [...canonicalBrandSlugs].filter((s) => !domainSlugs.has(s));
if (missingDomains.length > 0) {
  errors.push(
    `BRANDS missing from src/data/brand-domains.ts (${missingDomains.length}): ${missingDomains.slice(0, 10).join(", ")}`
  );
}

const handlesModule = await import(path.join(ROOT, "scripts/brand-ig-handles.mjs"));
const igHandles = handlesModule.BRAND_IG_HANDLES || {};
const bskyHandles = handlesModule.BLUESKY_VERIFIED_BRAND_HANDLES || {};
for (const slug of Object.keys(igHandles)) {
  checkBrandSlug("scripts/brand-ig-handles.mjs (BRAND_IG_HANDLES)", slug);
}
for (const slug of Object.keys(bskyHandles)) {
  checkBrandSlug("scripts/brand-ig-handles.mjs (BLUESKY_VERIFIED_BRAND_HANDLES)", slug);
}

// 10. Check global-menu-comparisons.ts brandSlugs, lastVerified dates & presets
const globalMenusRaw = readText("src/data/global-menu-comparisons.ts");
const menusBody = globalMenusRaw.slice(0, globalMenusRaw.indexOf("export const QUICK_COMPARE_PRESETS"));
const menuChainSlugs = new Set([...menusBody.matchAll(/brandSlug:\s*"([^"]+)"/g)].map((m) => m[1]));
for (const slug of menuChainSlugs) {
  checkBrandSlug("src/data/global-menu-comparisons.ts", slug);
}
for (const m of menusBody.matchAll(/lastVerified:\s*"([^"]+)"/g)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m[1])) {
    errors.push(`Invalid lastVerified date "${m[1]}" in src/data/global-menu-comparisons.ts`);
  }
}
const presetsBlock = globalMenusRaw.slice(globalMenusRaw.indexOf("export const QUICK_COMPARE_PRESETS"));
for (const m of presetsBlock.matchAll(/brandSlug:\s*"([^"]+)",\s*countryA:\s*"([^"]+)",\s*countryB:\s*"([^"]+)"/g)) {
  const [, bs, ca, cb] = m;
  if (!menuChainSlugs.has(bs)) errors.push(`QUICK_COMPARE_PRESETS references unknown chain "${bs}"`);
  if (ca === cb) errors.push(`QUICK_COMPARE_PRESETS compares identical country "${ca}" for "${bs}"`);
}

// 11. Guard against low-z-index dialogs losing to sticky SiteHeader
const componentsDir = path.join(ROOT, "src/components");
for (const fname of fs.readdirSync(componentsDir)) {
  if (!fname.endsWith(".tsx")) continue;
  const content = fs.readFileSync(path.join(componentsDir, fname), "utf8");
  if (!content.includes('role="dialog"')) continue;
  if (/fixed\s+inset-0\s+z-(?:10|20|30|40|50)\b/.test(content)) {
    errors.push(
      `Dialog in src/components/${fname} uses z-50 or lower (must be z-[60]+ and/or portaled above sticky header)`
    );
  }
}

// 11b. Guard against Design Ethos regressions & broken hardcoded internal /reviews/ or /brands/ links
const scanDirs = ["src/app", "src/components", "src/lib"];
const legacyHexRe = /#(?:c2410c|ea580c|f97316)\b/i;
const staleHomeFilterRe = /href\s*=\s*(?:\{`|")\/\?(?:brand|type)=/;
const articlesSectionStart = articlesRaw.indexOf("export const ARTICLES");
const articlesSection = articlesSectionStart >= 0 ? articlesRaw.slice(articlesSectionStart) : articlesRaw;
const canonicalArticleSlugs = new Set([
  ...[...articlesSection.matchAll(/\bslug:\s*"([^"]+)"/g)].map((m) => m[1]),
  ...(Array.isArray(autoOriginals) ? autoOriginals.map((o) => o?.slug).filter(Boolean) : []),
]);
if (canonicalArticleSlugs.size < 10) {
  errors.push(`Failed to parse canonical ARTICLES slugs from src/data/articles.ts (found ${canonicalArticleSlugs.size})`);
}
function walkTsxFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsxFiles(full));
    else if (/\.(?:ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}
for (const relDir of scanDirs) {
  for (const absFile of walkTsxFiles(path.join(ROOT, relDir))) {
    const rel = path.relative(ROOT, absFile);
    const content = fs.readFileSync(absFile, "utf8");
    if (staleHomeFilterRe.test(content)) {
      errors.push(`Stale homepage filter link (/?brand= or /?type=) in ${rel} — link to /live?... instead.`);
    }
    if (rel !== "src/components/PseudonymAvatar.tsx" && legacyHexRe.test(content)) {
      errors.push(`Legacy hardcoded orange hex in ${rel} — use house uniform CSS variables (--accent-brand / --pill-active-bg).`);
    }
    for (const m of content.matchAll(/href="\/(reviews|brands)\/([a-z0-9-]+)(?:[#?][^"]*)?"/g)) {
      const [, kind, slug] = m;
      if (kind === "reviews" && !canonicalArticleSlugs.has(slug)) {
        errors.push(`Broken hardcoded review link "/reviews/${slug}" in ${rel}`);
      } else if (kind === "brands" && !canonicalBrandSlugs.has(slug)) {
        errors.push(`Broken hardcoded brand link "/brands/${slug}" in ${rel}`);
      }
    }
  }
}

// 12. Published-slug permanence & site-worker redirect target integrity (zero silent 404s)
const siteWorkerRaw = readText("scripts/site-worker.mjs");
const trendHistory = readJson("src/data/trend-alerts-history.json");
const allLiveReviewSlugs = new Set([
  ...canonicalArticleSlugs,
  ...(Array.isArray(autoOriginals) ? autoOriginals.map((o) => o?.slug).filter(Boolean) : []),
]);
const CORE_STATIC_ROUTES = new Set([
  "/",
  "/live",
  "/deals",
  "/reviews",
  "/crossovers",
  "/specials",
  "/brands",
  "/trackers",
  "/polls",
  "/taste",
  "/map",
  "/about",
  "/newsletter",
  "/press",
  "/privacy",
]);

if (trendHistory && typeof trendHistory === "object") {
  const publishedSlugs = new Set();
  for (const p of trendHistory.dailyPosts || []) {
    if (p?.originalSlug) publishedSlugs.add(p.originalSlug);
  }
  for (const slug of Object.keys(trendHistory.publishedBySlug || {})) {
    publishedSlugs.add(slug);
  }
  for (const slug of publishedSlugs) {
    if (allLiveReviewSlugs.has(slug)) continue;
    const hasExplicitRedirect = siteWorkerRaw.includes(`/reviews/${slug}`);
    const hasPatternRedirect = /^(?:sales-wave|category-blitz-[a-z0-9-]+)-\d{4}-\d{2}-\d{2}$/.test(slug);
    if (!hasExplicitRedirect && !hasPatternRedirect) {
      errors.push(
        `Orphaned published slug "${slug}" in trend-alerts-history.json (deleted without a 301/302 redirect in scripts/site-worker.mjs)`
      );
    }
  }
}

for (const m of siteWorkerRaw.matchAll(/url\.pathname\s*=\s*"([^"]+)"/g)) {
  const target = m[1];
  if (CORE_STATIC_ROUTES.has(target)) continue;
  const brandMatch = target.match(/^\/brands\/([a-z0-9-]+)$/);
  const reviewMatch = target.match(/^\/reviews\/([a-z0-9-]+)$/);
  if (brandMatch) {
    if (!canonicalBrandSlugs.has(brandMatch[1])) {
      errors.push(`Broken redirect target "${target}" in scripts/site-worker.mjs (unknown brand slug)`);
    }
  } else if (reviewMatch) {
    if (!allLiveReviewSlugs.has(reviewMatch[1])) {
      errors.push(`Broken redirect target "${target}" in scripts/site-worker.mjs (unknown review slug)`);
    }
  } else {
    errors.push(`Unrecognized redirect target "${target}" in scripts/site-worker.mjs`);
  }
}

// 13. Internal automation Bot-UA hygiene (every BrandBite* User-Agent token must match Worker bot filter)
const INTERNAL_BOT_UA_RE = /bot|crawl|spider|brandbite-/i;
const uaScanFiles = [
  "workers/sightings-api/worker.mjs",
  ...fs
    .readdirSync(path.join(ROOT, "scripts"))
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => `scripts/${f}`),
];
for (const rel of uaScanFiles) {
  const src = readText(rel);
  const foundUAs = new Set();
  for (const m of src.matchAll(/["']User-Agent["']\s*:\s*["']([^"']*BrandBite[^"']*)["']/gi)) {
    foundUAs.add(m[1]);
  }
  for (const m of src.matchAll(/["']([^"']*\bBrandBite[A-Za-z0-9_-]*\/\d+(?:\.\d+)*[^"']*)["']/g)) {
    foundUAs.add(m[1]);
  }
  for (const uaVal of foundUAs) {
    if (!INTERNAL_BOT_UA_RE.test(uaVal)) {
      errors.push(
        `Internal User-Agent "${uaVal}" in ${rel} does not match bot filter (use "BrandBite-...Bot/1.0" to avoid telemetry pollution)`
      );
    }
  }
}

// 14. Run radar-lifecycle, Freshness Is King, editorial pipeline, site-worker & zero-orphan freshness tests
const { execFileSync } = await import("node:child_process");
try {
  execFileSync(process.execPath, ["--check", path.join(ROOT, "scripts/site-worker.mjs")], {
    stdio: "pipe",
  });
} catch (err) {
  errors.push(`scripts/site-worker.mjs syntax check failed: ${err?.stderr?.toString()?.trim() || err?.message}`);
}
for (const testScript of [
  "scripts/test-radar-lifecycle.mjs",
  "scripts/test-freshness.mjs",
  "scripts/test-editorial-pipeline.mjs",
  "scripts/test-site-worker.mjs",
  "scripts/audit-site-freshness.mjs",
]) {
  try {
    execFileSync(process.execPath, [path.join(ROOT, testScript)], {
      stdio: "pipe",
    });
  } catch (err) {
    errors.push(
      `${testScript} failed: ${err?.stderr?.toString()?.trim() || err?.message || err}`
    );
  }
}

if (errors.length > 0) {
  console.error(`❌ Site integrity check failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
  for (const e of errors) console.error(`   - ${e}`);
  process.exit(1);
}

console.log(
  `✅ Site integrity verified (${canonicalBrandSlugs.size} brands, ${
    Array.isArray(autoOriginals) ? autoOriginals.length : 0
  } auto-originals, ${menuChainSlugs.size} global menu chains, ${Object.keys(igHandles).length} IG/Threads + ${
    Object.keys(bskyHandles).length
  } Bluesky handles, radar tests + modal z-index guards passed).`
);
