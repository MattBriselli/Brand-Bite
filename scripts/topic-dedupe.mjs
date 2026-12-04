import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FOOD_HOLIDAY_PATTERNS } from "./detect-same-day-trends.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTO_ORIGINALS_PATH = path.resolve(__dirname, "../src/data/auto-originals.json");
const MANUAL_ARTICLES_PATH = path.resolve(__dirname, "../src/data/articles.ts");
const HISTORY_PATH = path.resolve(__dirname, "../src/data/trend-alerts-history.json");

export const SAME_WEEK_DEDUPE_DAYS = 7;
export const SAME_WEEK_DEDUPE_MS = SAME_WEEK_DEDUPE_DAYS * 24 * 60 * 60 * 1000;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have",
  "in", "into", "is", "it", "its", "of", "on", "or", "out", "over", "that", "the",
  "their", "this", "to", "up", "via", "was", "were", "will", "with", "you", "your",
  "about", "after", "all", "also", "back", "best", "big", "brand", "brands",
  "brings", "bring", "chain", "chains", "check", "collab", "collaboration", "come",
  "comes", "coming", "day", "days", "deal", "deals", "debut", "debuted", "debuts",
  "dec", "december", "drop", "drops", "dropped", "every", "fast", "feature",
  "featured", "features", "featuring", "find", "first", "food", "free", "full",
  "get", "gets", "getting", "give", "gives", "giving", "here", "how", "inspired",
  "introduces", "introduce", "item", "items", "jan", "january", "just", "latest",
  "launch", "launched", "launches", "launching", "limited", "line", "lineup",
  "live", "location", "locations", "look", "make", "makes", "menu", "menus",
  "more", "national", "nationwide", "new", "news", "next", "nov", "november",
  "now", "oct", "october", "offer", "offering", "offers", "official", "only",
  "participating", "partner", "partnered", "partners", "promo", "promos", "release",
  "released", "releases", "restaurant", "restaurants", "return", "returned",
  "returns", "roll", "rolled", "rolling", "rolls", "sale", "sales", "save",
  "season", "seasonal", "see", "shop", "shops", "special", "store", "stores",
  "team", "teamed", "teams", "through", "time", "today", "treat", "treats",
  "unveil", "unveiled", "unveils", "update", "updates", "week", "what", "when",
  "where", "while", "year", "2024", "2025", "2026", "2027",
]);

// Broad category words that can legitimately appear across two DIFFERENT stories for the same brand
// (e.g., McDonald's Chicken Big Mac vs. McDonald's McCrispy Sandwich).
// Sharing 1 of these alone is not enough — requires >= 2 shared tokens OR >= 1 distinctive token.
const GENERIC_FOOD_WORDS = new Set([
  "bagel", "bakery", "beef", "beverage", "bite", "bites", "bowl", "box", "bread",
  "breakfast", "burger", "burrito", "cake", "candy", "caramel", "cheese", "chicken",
  "chip", "chocolate", "christmas", "cinnamon", "coffee", "cold", "combo", "cone",
  "cookie", "cream", "crispy", "cup", "cupcake", "dessert", "diner", "dinner", "dip",
  "donut", "drink", "espresso", "festive", "flavor", "flavored", "foam", "frozen",
  "fry", "gift", "glazed", "holiday", "hot", "ice", "iced", "latte", "lunch",
  "meal", "milk", "milkshake", "mint", "mocha", "muffin", "nugget", "pack",
  "pancake", "peppermint", "pie", "pizza", "plush", "pouch", "pretzel", "pumpkin",
  "rewards", "salad", "sandwich", "sauce", "shake", "shrimp", "slush", "smoothie",
  "snack", "soda", "spicy", "steak", "strawberry", "sub", "sugar", "sundae",
  "sweet", "taco", "tea", "tender", "toast", "vanilla", "waffle", "wing", "winter",
  "wrap",
]);

const TOKEN_NORMALIZATIONS = new Map([
  ["doughnut", "donut"],
  ["doughnuts", "donut"],
  ["donuts", "donut"],
  ["recreation", "rec"],
  ["cookies", "cookie"],
  ["sandwiches", "sandwich"],
  ["burgers", "burger"],
  ["wraps", "wrap"],
  ["tacos", "taco"],
  ["burritos", "burrito"],
  ["wings", "wing"],
  ["fries", "fry"],
  ["plushies", "plush"],
  ["plushie", "plush"],
  ["flavors", "flavor"],
  ["coffees", "coffee"],
  ["lattes", "latte"],
  ["shakes", "shake"],
  ["milkshakes", "milkshake"],
  ["sizzlis", "sizzli"],
  ["bagels", "bagel"],
  ["squares", "square"],
  ["nuggets", "nugget"],
  ["tenders", "tender"],
  ["cakes", "cake"],
  ["cupcakes", "cupcake"],
  ["pizzas", "pizza"],
  ["snacks", "snack"],
  ["chips", "chip"],
  ["drinks", "drink"],
  ["meals", "meal"],
  ["bowls", "bowl"],
  ["salads", "salad"],
  ["sauces", "sauce"],
  ["dips", "dip"],
  ["slushies", "slush"],
  ["smoothies", "smoothie"],
  ["muffins", "muffin"],
  ["pancakes", "pancake"],
  ["waffles", "waffle"],
  ["buns", "bun"],
  ["pies", "pie"],
  ["cones", "cone"],
  ["sundaes", "sundae"],
]);

// Known franchise/show/collab synonyms that tie alternate headlines to the same drop
const SYNONYM_EXPANSIONS = new Map([
  ["pawnee", ["parks", "rec"]],
  ["ronswanson", ["parks", "rec"]],
  ["leslieknope", ["parks", "rec"]],
]);

export function normalizeWord(word) {
  let w = String(word || "")
    .toLowerCase()
    .replace(/^['’]+|['’]+$/g, "")
    .replace(/['’]s$/g, "")
    .replace(/[^a-z0-9]/g, "");
  if (!w || w.length < 2) return "";
  if (TOKEN_NORMALIZATIONS.has(w)) return TOKEN_NORMALIZATIONS.get(w);
  // Light singularization for longer English words (avoid breaking "series", "christmas", "class")
  if (w.length >= 5 && w.endsWith("ies")) {
    w = `${w.slice(0, -3)}y`;
  } else if (w.length >= 5 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) {
    w = w.slice(0, -1);
  }
  return TOKEN_NORMALIZATIONS.get(w) || w;
}

export function extractBrandWords(brandSlug = "", brandName = "") {
  const words = new Set();
  for (const part of String(brandSlug || "").split("-")) {
    const norm = normalizeWord(part);
    if (norm) words.add(norm);
  }
  for (const part of String(brandName || "").split(/[^a-zA-Z0-9'’]+/)) {
    const norm = normalizeWord(part);
    if (norm) words.add(norm);
  }
  return words;
}

export function extractTopicTokens(text = "", brandWordsToExclude = new Set()) {
  const tokens = new Set();
  const rawParts = String(text || "").split(/[^a-zA-Z0-9'’]+/);
  for (const part of rawParts) {
    const norm = normalizeWord(part);
    if (!norm || norm.length < 2) continue;
    if (STOP_WORDS.has(norm)) continue;
    if (brandWordsToExclude.has(norm)) continue;
    if (/^\d+$/.test(norm)) continue;
    tokens.add(norm);
    const expanded = SYNONYM_EXPANSIONS.get(norm);
    if (expanded) {
      for (const extra of expanded) {
        if (!STOP_WORDS.has(extra) && !brandWordsToExclude.has(extra)) {
          tokens.add(extra);
        }
      }
    }
  }
  return tokens;
}

export function detectHolidayKeys(text = "") {
  const keys = new Set();
  const s = String(text || "");
  for (const h of FOOD_HOLIDAY_PATTERNS) {
    if (h.re.test(s)) keys.add(h.key);
  }
  return keys;
}

const NON_BRAND_TAGS = new Set([
  "lto",
  "deal",
  "deals",
  "news",
  "review",
  "trend",
  "brand-crossover",
  "crossover",
  "sales-wave",
  "holiday",
  "special-day",
]);

function getNormalizedBrands(record) {
  const slugs = new Set();
  if (record?.brandSlug && record.brandSlug !== "industry-wire") {
    slugs.add(String(record.brandSlug).toLowerCase());
  }
  if (Array.isArray(record?.crossoverBrandSlugs)) {
    for (const s of record.crossoverBrandSlugs) {
      if (s && s !== "industry-wire") slugs.add(String(s).toLowerCase());
    }
  }
  if (Array.isArray(record?.tags)) {
    for (const t of record.tags) {
      const s = String(t || "").toLowerCase();
      if (
        !s ||
        s === "industry-wire" ||
        NON_BRAND_TAGS.has(s) ||
        s.startsWith("category-blitz-") ||
        s.startsWith("national-")
      ) {
        continue;
      }
      slugs.add(s);
    }
  }
  return slugs;
}

function parseManualArticlesFromTs(tsSource) {
  const results = [];
  // Match each top-level object inside MANUAL_ARTICLES array
  const blockRe =
    /\{\s*id:\s*"([^"]+)"[\s\S]*?slug:\s*"([^"]+)"[\s\S]*?title:\s*"([^"]+)"[\s\S]*?brand:\s*"([^"]+)"[\s\S]*?brandSlug:\s*"([^"]+)"[\s\S]*?publishedAt:\s*"(\d{4}-\d{2}-\d{2})"/g;
  for (const match of tsSource.matchAll(blockRe)) {
    const [, id, slug, title, brand, brandSlug, publishedAt] = match;
    const chunk = tsSource.slice(match.index, match.index + 1600);
    const excerptMatch = chunk.match(/excerpt:\s*\n?\s*"([^"]+)"/);
    const crossoverMatch = chunk.match(/crossoverBrandSlugs:\s*\[([^\]]*)\]/);
    const crossoverBrandSlugs = crossoverMatch
      ? [...crossoverMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
      : [];
    results.push({
      source: "manual-original",
      id,
      slug,
      title,
      excerpt: excerptMatch ? excerptMatch[1] : "",
      brand,
      brandSlug,
      crossoverBrandSlugs,
      publishedAt,
      publishedMs: Date.parse(`${publishedAt}T12:00:00Z`),
      isRoundup: /roundup|guide|deals\s*&\s*promo|every\s+free|blitz/i.test(title),
    });
  }
  return results;
}

function parsePublishedMs(record) {
  const candidates = [
    record?.publishedTimestamp,
    record?.postedAt,
    record?.publishedAt ? `${String(record.publishedAt).slice(0, 10)}T12:00:00Z` : null,
    record?.date ? `${String(record.date).slice(0, 10)}T12:00:00Z` : null,
  ];
  for (const c of candidates) {
    if (!c) continue;
    const ms = Date.parse(c);
    if (Number.isFinite(ms)) return ms;
  }
  return NaN;
}

/**
 * Loads all Originals (manual + automated) and daily social posts published within
 * the last `windowDays` days (default 7 days) for same-week topic deduplication.
 */
export async function loadRecentPublishedTopics({
  now = new Date(),
  windowDays = SAME_WEEK_DEDUPE_DAYS,
  autoOriginalsPath = AUTO_ORIGINALS_PATH,
  manualArticlesPath = MANUAL_ARTICLES_PATH,
  historyPath = HISTORY_PATH,
} = {}) {
  const cutoffMs = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
  const records = [];

  // 1. Automated BrandBite Originals
  try {
    const autoList = JSON.parse(await fs.readFile(autoOriginalsPath, "utf8"));
    if (Array.isArray(autoList)) {
      for (const art of autoList) {
        const publishedMs = parsePublishedMs(art);
        if (!Number.isFinite(publishedMs) || publishedMs < cutoffMs) continue;
        const isRoundup = Boolean(
          String(art.slug || "").startsWith("category-blitz-") ||
            String(art.slug || "").startsWith("sales-wave-") ||
            /blitz\s*\(\d+\s*brands\)/i.test(art.brand || "") ||
            /deal wave/i.test(art.brand || "")
        );
        records.push({
          source: "auto-original",
          id: art.id || null,
          slug: art.slug || null,
          title: art.title || "",
          excerpt: art.excerpt || art.subtitle || "",
          brand: art.brand || "",
          brandSlug: art.brandSlug || null,
          crossoverBrandSlugs: Array.isArray(art.crossoverBrandSlugs)
            ? art.crossoverBrandSlugs
            : [],
          tags: Array.isArray(art.tags) ? art.tags : [],
          publishedAt: art.publishedAt || "",
          publishedMs,
          isRoundup,
        });
      }
    }
  } catch {
    // Optional file
  }

  // 2. Hand-authored BrandBite Originals
  try {
    const tsSource = await fs.readFile(manualArticlesPath, "utf8");
    for (const art of parseManualArticlesFromTs(tsSource)) {
      if (!Number.isFinite(art.publishedMs) || art.publishedMs < cutoffMs) continue;
      records.push(art);
    }
  } catch {
    // Optional file
  }

  // 3. Recent daily social posts (catches any manual/item post even if not in auto-originals.json)
  try {
    const history = JSON.parse(await fs.readFile(historyPath, "utf8"));
    const dailyPosts = Array.isArray(history?.dailyPosts) ? history.dailyPosts : [];
    for (const post of dailyPosts) {
      const publishedMs = parsePublishedMs(post);
      if (!Number.isFinite(publishedMs) || publishedMs < cutoffMs) continue;
      records.push({
        source: "daily-post",
        id: post.itemId || post.originalSlug || null,
        slug: post.originalSlug || null,
        title: post.label || "",
        excerpt: "",
        brand: "",
        brandSlug: post.brandSlug || null,
        crossoverBrandSlugs: Array.isArray(post.crossoverBrandSlugs)
          ? post.crossoverBrandSlugs
          : [],
        publishedAt: post.date || "",
        publishedMs,
        isRoundup: post.kind === "trend",
      });
    }
  } catch {
    // Optional file
  }

  return records;
}

/**
 * Checks whether a candidate live-feed item duplicates an Original or social post
 * published within the same week (default 7 days).
 *
 * Returns `{ isDuplicate: boolean, reason?: string, matchedRecord?: object }`.
 */
export function checkSameWeekTopicDuplicate(candidate, recentRecords = []) {
  if (!candidate || !Array.isArray(recentRecords) || recentRecords.length === 0) {
    return { isDuplicate: false };
  }

  const candId = candidate.id ? String(candidate.id) : "";
  const candTitle = String(candidate.title || "");
  const candExcerpt = String(candidate.excerpt || "");
  const candCombined = `${candTitle} ${candExcerpt}`;
  const candNormHead = candTitle.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 32);
  const candBrands = getNormalizedBrands(candidate);
  const candBrandWords = new Set();
  for (const slug of candBrands) {
    for (const w of extractBrandWords(slug)) candBrandWords.add(w);
  }
  for (const w of extractBrandWords("", candidate.brand || "")) {
    candBrandWords.add(w);
  }

  const candTitleTokens = extractTopicTokens(candTitle, candBrandWords);
  const candAllTokens = extractTopicTokens(candCombined, candBrandWords);
  const candHolidays = detectHolidayKeys(candCombined);

  for (const rec of recentRecords) {
    // Rule 1: Exact itemId or normalized 32-char headline prefix match
    if (candId && rec.id && candId === String(rec.id)) {
      return {
        isDuplicate: true,
        reason: `same itemId (${candId}) already covered on ${rec.publishedAt || "recently"}`,
        matchedRecord: rec,
      };
    }

    const recTitle = String(rec.title || "");
    const recExcerpt = String(rec.excerpt || "");
    const recCombined = `${recTitle} ${recExcerpt}`;
    const recNormHead = recTitle.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 32);
    if (candNormHead.length >= 16 && recNormHead.length >= 16 && candNormHead === recNormHead) {
      return {
        isDuplicate: true,
        reason: `same headline prefix as "${recTitle}" (${rec.publishedAt})`,
        matchedRecord: rec,
      };
    }

    // Rule 2: Same food holiday covered within the last 7 days
    const recHolidays = detectHolidayKeys(recCombined);
    for (const h of candHolidays) {
      if (recHolidays.has(h)) {
        return {
          isDuplicate: true,
          reason: `holiday "${h}" already covered by "${recTitle}" (${rec.publishedAt})`,
          matchedRecord: rec,
        };
      }
    }

    const recBrands = getNormalizedBrands(rec);
    const sharedBrands = [...candBrands].filter((b) => recBrands.has(b));

    const combinedBrandWords = new Set(candBrandWords);
    for (const slug of recBrands) {
      for (const w of extractBrandWords(slug)) combinedBrandWords.add(w);
    }
    for (const w of extractBrandWords("", rec.brand || "")) {
      combinedBrandWords.add(w);
    }

    const recTitleTokens = extractTopicTokens(recTitle, combinedBrandWords);
    const recAllTokens = extractTopicTokens(recCombined, combinedBrandWords);
    const candTitleClean = extractTopicTokens(candTitle, combinedBrandWords);
    const candAllClean = extractTopicTokens(candCombined, combinedBrandWords);

    const sharedTitleTokens = [...candTitleClean].filter((t) => recTitleTokens.has(t));
    const sharedAllTokens = [...candAllClean].filter((t) => recAllTokens.has(t));
    const distinctiveTitleShared = sharedTitleTokens.filter(
      (t) => !GENERIC_FOOD_WORDS.has(t)
    );
    const distinctiveAllShared = sharedAllTokens.filter(
      (t) => !GENERIC_FOOD_WORDS.has(t)
    );

    const titleUnionSize = new Set([...candTitleClean, ...recTitleTokens]).size;
    const titleJaccard =
      titleUnionSize > 0 ? sharedTitleTokens.length / titleUnionSize : 0;

    // Rule 3: Same brand + same drop/topic within the last 7 days
    if (sharedBrands.length > 0) {
      // Dedicated single-brand Original/post vs candidate:
      // 1 distinctive non-generic keyword in title (e.g. "parks", "pawnee", "nbc", "grinch", "razz", "sizzli")
      // OR >= 2 shared title tokens OR >= 2 distinctive tokens across title+excerpt OR title Jaccard >= 0.25
      if (!rec.isRoundup) {
        if (
          distinctiveTitleShared.length >= 1 ||
          sharedTitleTokens.length >= 2 ||
          distinctiveAllShared.length >= 2 ||
          (sharedTitleTokens.length >= 1 && titleJaccard >= 0.25)
        ) {
          const matchedTokens =
            distinctiveTitleShared.length > 0
              ? distinctiveTitleShared
              : sharedTitleTokens.length > 0
              ? sharedTitleTokens
              : distinctiveAllShared;
          return {
            isDuplicate: true,
            reason: `same brand (${sharedBrands.join(", ")}) + shared topic [${matchedTokens.join(", ")}] with "${recTitle}" (${rec.publishedAt})`,
            matchedRecord: rec,
          };
        }
      } else {
        // Against a multi-brand roundup/blitz: require >= 2 shared tokens (or >= 1 distinctive token in title)
        // so we don't block an unrelated drop from a brand that briefly appeared in a blitz,
        // while STILL blocking a standalone repeat of the exact drop highlighted in the blitz!
        if (distinctiveTitleShared.length >= 1 || sharedTitleTokens.length >= 2) {
          const matchedTokens =
            distinctiveTitleShared.length > 0 ? distinctiveTitleShared : sharedTitleTokens;
          return {
            isDuplicate: true,
            reason: `same brand (${sharedBrands.join(", ")}) + shared roundup topic [${matchedTokens.join(", ")}] with "${recTitle}" (${rec.publishedAt})`,
            matchedRecord: rec,
          };
        }
      }
    }

    // Rule 4: Cross-brand duplicate topic (e.g. same collab/event reported under different primary brandSlug)
    if (
      (distinctiveTitleShared.length >= 3 && titleJaccard >= 0.35) ||
      (sharedTitleTokens.length >= 4 && titleJaccard >= 0.45)
    ) {
      return {
        isDuplicate: true,
        reason: `high cross-brand topic overlap [${sharedTitleTokens.join(", ")}] (${Math.round(
          titleJaccard * 100
        )}%) with "${recTitle}" (${rec.publishedAt})`,
        matchedRecord: rec,
      };
    }
  }

  return { isDuplicate: false };
}
