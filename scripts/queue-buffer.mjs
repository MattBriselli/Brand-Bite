import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AMBULANCE_CHASING_REGEX,
  NON_FOOD_RETAIL_REGEX,
  currentEasternHour,
  pickEligibleTrend,
  todayEasternDate,
} from "./detect-same-day-trends.mjs";
import {
  deleteBlueskyPostDirect,
  deleteThreadsPostDirect,
  pickThreadsTopicTag,
  publishToBlueskyDirect,
  publishToInstagramDirect,
  publishToInstagramStoryDirect,
  publishToThreadsDirect,
} from "./direct-social-publishers.mjs";
import { ensureInstagramBrandTags } from "./brand-ig-handles.mjs";
import {
  buildExtractiveFallbackBody,
  fetchFullArticleText,
  isNonFoodNoise,
  synthesizeRichArticle,
} from "./article-reader.mjs";
import {
  checkSameWeekTopicDuplicate,
  loadRecentPublishedTopics,
} from "./topic-dedupe.mjs";
import {
  loadActionableDropEmailItems,
  markDropEmailsProcessed,
} from "./fetch-drop-emails.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FEED_PATH = path.resolve(__dirname, "../src/data/live-feed.json");
const HISTORY_PATH = path.resolve(__dirname, "../src/data/trend-alerts-history.json");
const AUTO_ORIGINALS_PATH = path.resolve(__dirname, "../src/data/auto-originals.json");
const BRAND_DOMAINS_PATH = path.resolve(__dirname, "../src/data/brand-domains.ts");
const DOTENV_PATH = path.resolve(__dirname, "../.env");

const SITE_URL = "https://eatbrandbite.com";
const BUFFER_ENDPOINT = "https://api.buffer.com";
const DEFAULT_IMAGE_URL = "https://eatbrandbite.com/brandbite-avatar.png";
const MAX_QUEUED_PER_CHANNEL = 8; // Safely under Buffer Free's 10-post-per-channel limit
const MAX_POSTS_PER_DAY = 3; // Daily morning, afternoon & evening slots
const AFTERNOON_FRESH_WINDOW_MS = 24 * 60 * 60 * 1000; // 24h window for same-day momentum check

const VALID_FOOD_CATEGORIES = new Set([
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

const BRAND_PRIMARY_CATEGORY = {
  mcdonalds: "Burgers & Sandwiches",
  "burger-king": "Burgers & Sandwiches",
  wendys: "Burgers & Sandwiches",
  "shake-shack": "Burgers & Sandwiches",
  "five-guys": "Burgers & Sandwiches",
  "in-n-out": "Burgers & Sandwiches",
  culvers: "Burgers & Sandwiches",
  whataburger: "Burgers & Sandwiches",
  sonic: "Burgers & Sandwiches",
  "jack-in-the-box": "Burgers & Sandwiches",
  arbys: "Burgers & Sandwiches",
  subway: "Burgers & Sandwiches",
  "jersey-mikes": "Burgers & Sandwiches",
  "jimmy-johns": "Burgers & Sandwiches",
  "chick-fil-a": "Chicken & Wings",
  popeyes: "Chicken & Wings",
  kfc: "Chicken & Wings",
  wingstop: "Chicken & Wings",
  "raising-canes": "Chicken & Wings",
  "buffalo-wild-wings": "Chicken & Wings",
  "taco-bell": "Tacos & Burritos",
  chipotle: "Tacos & Burritos",
  "del-taco": "Tacos & Burritos",
  "taco-johns": "Tacos & Burritos",
  dominos: "Pizza & Italian",
  "pizza-hut": "Pizza & Italian",
  "papa-johns": "Pizza & Italian",
  "little-caesars": "Pizza & Italian",
  "jets-pizza": "Pizza & Italian",
  starbucks: "Coffee & Drinks",
  dunkin: "Coffee & Drinks",
  "dutch-bros": "Coffee & Drinks",
  "7-brew": "Coffee & Drinks",
  "tim-hortons": "Coffee & Drinks",
  "ben-and-jerrys": "Cookies & Sweets",
  "dairy-queen": "Cookies & Sweets",
  "baskin-robbins": "Cookies & Sweets",
  "jenis-ice-cream": "Cookies & Sweets",
  "salt-and-straw": "Cookies & Sweets",
  "van-leeuwen": "Cookies & Sweets",
  "haagen-dazs": "Cookies & Sweets",
  "blue-bell": "Cookies & Sweets",
  talenti: "Cookies & Sweets",
  tillamook: "Cookies & Sweets",
  crumbl: "Cookies & Sweets",
  "krispy-kreme": "Cookies & Sweets",
  "insomnia-cookies": "Cookies & Sweets",
  ihop: "Breakfast & Diners",
  dennys: "Breakfast & Diners",
  "first-watch": "Breakfast & Diners",
  "waffle-house": "Breakfast & Diners",
};

function mapToFoodCategory(cat = "", brandSlug = "", title = "") {
  const brandDefault = brandSlug ? BRAND_PRIMARY_CATEGORY[String(brandSlug).toLowerCase()] : null;
  const titleLower = String(title || "").toLowerCase();

  // If the feed item's category conflicts with a known chain's primary category and the title
  // doesn't explicitly mention that conflicting category (e.g., McDonald's Grinch Meal tagged
  // "Pizza & Italian" because the article mentioned Home Alone pizza fries), trust the brand default.
  if (brandDefault && cat && cat !== brandDefault) {
    const catKeywordMap = {
      "Pizza & Italian": /\b(pizza|pasta|calzone|marinara|lasagna)\b/i,
      "Tacos & Burritos": /\b(taco|burrito|quesadilla|nachos?|enchilada)\b/i,
      "Coffee & Drinks": /\b(coffee|latte|espresso|matcha|cold brew|refresher|soda|lemonade|drink|tea|frappe|shake|slush)\b/i,
      "Cookies & Sweets": /\b(cookie|cake|donut|doughnut|mcflurry|frosty|blizzard|ice cream|sundae|pie|brownie|candy|chocolate)\b/i,
      "Breakfast & Diners": /\b(breakfast|pancake|waffle|mcmuffin|biscuit|croissant|hash\s*brown|bagel)\b/i,
      "Chicken & Wings": /\b(chicken|wings?|nuggets?|tenders?|strips?)\b/i,
    };
    const re = catKeywordMap[cat];
    if (!re || !re.test(titleLower)) {
      return brandDefault;
    }
  }

  if (VALID_FOOD_CATEGORIES.has(cat)) return cat;
  const lower = String(cat).toLowerCase();
  if (/burger|sandwich|sub/.test(lower)) return "Burgers & Sandwiches";
  if (/chicken|wing/.test(lower)) return "Chicken & Wings";
  if (/taco|burrito|mexican/.test(lower)) return "Tacos & Burritos";
  if (/pizza|italian/.test(lower)) return "Pizza & Italian";
  if (/breakfast|diner|bagel|pancake/.test(lower)) return "Breakfast & Diners";
  if (/coffee|drink|soda|tea|beverage/.test(lower)) return "Coffee & Drinks";
  if (/cookie|sweet|dessert|donut|doughnut|ice cream|bakery|candy/.test(lower)) return "Cookies & Sweets";
  if (/chip|crisp|snack/.test(lower)) return "Chips & Crisps";
  return brandDefault || "Frozen & Grocery";
}

function slugify(str = "") {
  return String(str)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function formatEtDateDisplay(isoDate) {
  const [y, m, d] = isoDate.split("-").map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

async function loadBrandDomains() {
  const map = new Map();
  try {
    const raw = await fs.readFile(BRAND_DOMAINS_PATH, "utf8");
    for (const m of raw.matchAll(/"([a-z0-9-]+)"\s*:\s*"([^"]+)"/g)) {
      map.set(m[1], `https://${m[2].replace(/^https?:\/\//, "")}`);
    }
  } catch {
    // Optional
  }
  return map;
}

function cleanEditorialMeta(text = "") {
  return String(text || "")
    .replace(
      /^(?:this story was originally published on [^.]+\.\s*)?(?:to receive daily news and insights,\s*subscribe to [^.]+\.\s*)?/i,
      ""
    )
    .replace(/\.,(?=\S)/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

function clampMetaAtWord(text = "", maxLen = 158) {
  const clean = cleanEditorialMeta(text);
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(" ");
  let cut = lastSpace >= Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice;
  // Never end awkwardly on a dangling conjunction/preposition like ", and…" or "with…"
  let prev = "";
  while (cut !== prev && cut.length > 30) {
    prev = cut;
    cut = cut
      .replace(/\s+(?:a|an|and|at|by|for|from|in|into|of|on|or|the|to|with|&)$/i, "")
      .replace(/[\s,;:–—-]+$/g, "")
      .trim();
  }
  return `${cut}…`;
}

function ensureRichMetaDescription(candidate, { brand, body = [], promoCodes = [], quickFacts = null }) {
  let desc = cleanEditorialMeta(candidate);
  if (desc.length < 110 && Array.isArray(body) && body.length > 0) {
    const firstPlain = String(body[0] || "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
    if (firstPlain.length >= 80) {
      desc = firstPlain;
    }
  }
  const code = quickFacts?.promoCode || promoCodes[0];
  if (code && !desc.toUpperCase().includes(String(code).toUpperCase()) && desc.length < 130) {
    desc = `${desc.replace(/[.!?]+$/, "")}. Verified code: ${code}.`;
  }
  if (quickFacts?.endDate && !desc.toLowerCase().includes(quickFacts.endDate.toLowerCase()) && desc.length < 135) {
    desc = `${desc.replace(/[.!?]+$/, "")}. Ends ${quickFacts.endDate}.`;
  }
  if (desc.length < 70 && brand) {
    desc = `${brand} update: ${desc} Full menu details, prices, dates, and where to find it on BrandBite.`;
  }
  return clampMetaAtWord(desc, 158);
}

async function buildOriginalFromItem(item, { imageUrl, todayEt, brandDomains, preExtracted = null }) {
  const cleanBrand =
    item.brand && !/wire|desk/i.test(item.brand)
      ? scrubCompetitors(item.brand)
      : "Menu Drop";
  const rawSourceTitle = String(item.title || "").trim();
  const rawSourceExcerpt = String(item.excerpt || "").trim();
  const cleanTitle = scrubCompetitors(rawSourceTitle);
  const articleType =
    item.type === "Deal" || item.type === "Limited-Time Offer" || item.type === "News"
      ? item.type
      : "News";
  const brandSlug = isRecognizedBrand(item) ? item.brandSlug : "mcdonalds";
  const brandUrl = isRecognizedBrand(item) ? brandDomains.get(item.brandSlug) : null;

  // Actually fetch and read the full source article before writing (reuse preExtracted if already read)
  const extracted = preExtracted || (await fetchFullArticleText(item.url));
  if (extracted?.hasRichBody) {
    console.log(
      `📖 Read full source article (${extracted.fullText.length} chars, ${extracted.paragraphs.length} paragraphs) from ${item.sourceName || item.url}`
    );
  }

  let finalTitle = cleanTitle;
  let seoTitle;
  let tldr;
  let quickFacts;
  let sections;
  let finalSubtitle =
    cleanEditorialMeta(extracted?.metaDescription) ||
    (rawSourceExcerpt && rawSourceExcerpt.length >= 24 && !/^reported by/i.test(rawSourceExcerpt)
      ? cleanEditorialMeta(rawSourceExcerpt)
      : `Everything to know about ${cleanBrand}'s latest ${articleType.toLowerCase()} — including what's included, pricing, dates, and where to find it.`);
  let body = null;

  const synthesized = await synthesizeRichArticle({
    mode: "single",
    brand: cleanBrand,
    brandUrl,
    articleType,
    sourceTitle: rawSourceTitle,
    sourceName: item.sourceName || "",
    sourceUrl: item.url || "",
    extractedText: extracted?.fullText || rawSourceExcerpt || rawSourceTitle,
    promoCodes: extracted?.promoCodes || [],
  });

  if (synthesized) {
    finalTitle = synthesized.title;
    if (synthesized.seoTitle) seoTitle = synthesized.seoTitle;
    if (synthesized.subtitle) finalSubtitle = cleanEditorialMeta(synthesized.subtitle);
    if (synthesized.tldr) tldr = synthesized.tldr;
    if (synthesized.quickFacts) quickFacts = synthesized.quickFacts;
    if (Array.isArray(synthesized.sections) && synthesized.sections.length > 0) {
      sections = synthesized.sections;
    }
    body = synthesized.body;
    console.log(
      `✨ Synthesized scannable article: "${finalTitle}" (${sections ? `${sections.length} sections, ` : ""}${body.length} paragraphs)`
    );
  } else {
    body = buildExtractiveFallbackBody({
      brand: cleanBrand,
      brandUrl,
      sourceTitle: rawSourceTitle,
      sourceName: item.sourceName || "",
      sourceUrl: item.url || "",
      articleType,
      extracted,
    });
  }

function normalizePromoFields(quickFacts, fallbackCodes = []) {
  const seen = new Set();
  const structured = [];
  const pushCode = (raw, label) => {
    for (const part of String(raw || "").split(/[,;|·]+/)) {
      const clean = part.trim();
      if (!clean || clean.length < 3 || clean.length > 24 || /\s{2,}/.test(clean)) continue;
      const key = clean.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      structured.push(label ? { code: clean, label } : { code: clean });
    }
  };
  if (Array.isArray(quickFacts?.promoCodes)) {
    for (const entry of quickFacts.promoCodes) {
      if (entry?.code) pushCode(entry.code, entry.label);
    }
  }
  if (quickFacts?.promoCode) pushCode(quickFacts.promoCode);
  for (const c of fallbackCodes || []) pushCode(c);

  const primary = structured[0]?.code || null;
  let nextQuickFacts = quickFacts ? { ...quickFacts } : null;
  if (nextQuickFacts) {
    if (primary) nextQuickFacts.promoCode = primary;
    else delete nextQuickFacts.promoCode;
    if (structured.length > 1) nextQuickFacts.promoCodes = structured;
  }
  return { verifiedCode: primary, quickFacts: nextQuickFacts };
}

  const normalizedPromo = normalizePromoFields(quickFacts, extracted?.promoCodes || []);
  const verifiedCode = normalizedPromo.verifiedCode;
  quickFacts = normalizedPromo.quickFacts;
  finalSubtitle = ensureRichMetaDescription(finalSubtitle, {
    brand: cleanBrand,
    body,
    promoCodes: extracted?.promoCodes || [],
    quickFacts,
  });

  const titleHasBrand =
    cleanBrand !== "Menu Drop" &&
    finalTitle.toLowerCase().includes(cleanBrand.toLowerCase());
  const slugBase = slugify(
    titleHasBrand || cleanBrand === "Menu Drop"
      ? finalTitle
      : `${cleanBrand} ${finalTitle}`
  );
  const slug = `${slugBase}-${todayEt}`;

  const tags = Array.from(
    new Set([
      ...(isRecognizedBrand(item) ? [item.brandSlug] : []),
      ...(Array.isArray(item.crossoverBrandSlugs) ? item.crossoverBrandSlugs : []),
      ...(item.isCrossover ? ["brand-crossover"] : []),
      articleType === "Deal" ? "deals" : articleType === "Limited-Time Offer" ? "lto" : "news",
    ])
  );

  return {
    id: `orig-${slug}`,
    slug,
    title: finalTitle,
    ...(seoTitle ? { seoTitle } : {}),
    subtitle: finalSubtitle,
    type: articleType,
    brand: cleanBrand,
    brandSlug,
    category: mapToFoodCategory(item.category, brandSlug, finalTitle),
    publishedAt: todayEt,
    publishedTimestamp: new Date().toISOString(),
    publishedDateFormatted: formatEtDateDisplay(todayEt),
    author: "BrandBite Desk",
    image: imageUrl && imageUrl !== DEFAULT_IMAGE_URL ? imageUrl : null,
    imageAlt: `${cleanBrand}: ${finalTitle}`,
    excerpt: finalSubtitle,
    tags,
    ...(verifiedCode ? { dealCode: verifiedCode } : {}),
    ...(quickFacts?.endDate ? { ltoEndDate: quickFacts.endDate } : {}),
    ...(tldr ? { tldr } : {}),
    ...(quickFacts ? { quickFacts } : {}),
    ...(sections ? { sections } : {}),
    ...(item.isCrossover
      ? {
          isCrossover: true,
          crossoverBrands: item.crossoverBrands || [],
          crossoverBrandSlugs: item.crossoverBrandSlugs || [],
        }
      : {}),
    body,
  };
}

async function buildOriginalFromTrend(trend, { imageUrl, todayEt, brandDomains }) {
  const slug = `${slugify(trend.trendKey || trend.label)}-${todayEt}`;
  const matched = Array.isArray(trend.matchedItems) ? trend.matchedItems : [];
  const articleType = trend.trendType === "category-blitz" ? "Limited-Time Offer" : "Deal";
  const foodCategory = mapToFoodCategory(trend.category);
  const isDailyRoundupSeries =
    trend.trendType === "category-blitz" || trend.trendType === "sales-wave";
  const seriesBrand = isDailyRoundupSeries
    ? "The Daily Bite"
    : String(trend.label || "The Daily Bite")
        .replace(/\s*\(\d+\s+(?:brands?|chains?)\)/i, "")
        .replace(/\bBlitz\b/i, "Roundup")
        .trim();
  const cleanRoundupBrand = seriesBrand;
  let title = isDailyRoundupSeries
    ? `The Daily Bite: ${foodCategory} Drops & Deals`
    : `${seriesBrand} (${formatEtDateDisplay(todayEt)})`;
  let subtitle = `Today's edition of The Daily Bite: verified drops, deals, and menu news across ${(trend.brandSlugs || []).length || "multiple"} chains and brands.`;

  // Pick distinct-brand food items (excluding non-food noise) and actually read their source pages
  const seenBrands = new Set();
  const chosenItems = [];
  for (const m of matched) {
    if (isNonFoodNoise(m)) continue;
    const bSlug = isRecognizedBrand(m) ? m.brandSlug : null;
    if (bSlug && seenBrands.has(bSlug)) continue;
    if (bSlug) seenBrands.add(bSlug);
    chosenItems.push(m);
    if (chosenItems.length >= 5) break;
  }

  // Only attach a single brandSlug if the trend genuinely covers just 1 brand; multi-brand roundups use "industry-wire"
  const primaryBrandSlug =
    seenBrands.size === 1 ? [...seenBrands][0] : "industry-wire";

  const readResults = await Promise.all(
    chosenItems.map(async (m) => {
      const extracted = await fetchFullArticleText(m.url);
      return { item: m, extracted };
    })
  );

  const allPromoCodes = Array.from(
    new Set(readResults.flatMap((r) => r.extracted?.promoCodes || []))
  );

  const roundupSources = readResults.map(({ item: m, extracted }) => {
    const bSlug = isRecognizedBrand(m) ? m.brandSlug : null;
    const isGoogleNewsRedirect = /^https?:\/\/news\.google\.com\//i.test(m.url || "");
    const isInternalWireName = /\b(?:wire|snack drops|menu drops|new product drops)\b/i.test(
      m.sourceName || ""
    );
    return {
      brand: m.brand || "Featured Drop",
      brandUrl: bSlug ? brandDomains.get(bSlug) || "" : "",
      sourceName: isInternalWireName ? "" : m.sourceName || "",
      sourceUrl: isGoogleNewsRedirect ? "" : m.url || "",
      title: m.title || "",
      excerpt: m.excerpt || "",
      extractedText: extracted?.fullText || m.excerpt || "",
    };
  });

  let body = null;
  let seoTitle;
  let tldr;
  let quickFacts;
  let sections;
  const topBrandNames = roundupSources
    .map((s) => s.brand)
    .filter((b) => b && !/featured drop|wire|desk/i.test(b))
    .slice(0, 3);
  if (topBrandNames.length >= 2) {
    const brandList =
      topBrandNames.length === 2
        ? `${topBrandNames[0]} & ${topBrandNames[1]}`
        : `${topBrandNames.slice(0, -1).join(", ")} & ${topBrandNames[topBrandNames.length - 1]}`;
    title = isDailyRoundupSeries
      ? `The Daily Bite: ${brandList} ${articleType === "Deal" ? "Deals" : "Drops"}`
      : `${brandList} ${seriesBrand}`;
  }
  const synthesized = await synthesizeRichArticle({
    mode: "roundup",
    brand: cleanRoundupBrand,
    brandUrl: "",
    articleType,
    sourceTitle: `${title} — ${foodCategory}`,
    sourceName: "Multiple sources",
    sourceUrl: "",
    extractedText: "",
    promoCodes: allPromoCodes,
    roundupSources,
  });

  const formatDailyBiteTitle = (rawTitle) => {
    const stripped = String(rawTitle || "")
      .replace(/\s*\((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s*\d{4}\)\s*$/i, "")
      .replace(/^The\s+Daily\s+Bite\s*[:\-–—]\s*/i, "")
      .trim();
    return isDailyRoundupSeries ? `The Daily Bite: ${stripped}` : stripped || title;
  };

  if (synthesized) {
    title = formatDailyBiteTitle(synthesized.title);
    if (synthesized.seoTitle) {
      seoTitle = synthesized.seoTitle.replace(/\s*\([^)]*$/, "").replace(/[,;:\-–—\s]+$/, "").trim();
    }
    if (synthesized.subtitle) subtitle = cleanEditorialMeta(synthesized.subtitle);
    if (synthesized.tldr) tldr = synthesized.tldr;
    if (synthesized.quickFacts) quickFacts = synthesized.quickFacts;
    if (Array.isArray(synthesized.sections) && synthesized.sections.length > 0) {
      sections = synthesized.sections;
    }
    body = synthesized.body;
    console.log(
      `✨ Synthesized scannable roundup: "${title}" (${sections ? `${sections.length} sections, ` : ""}${body.length} paragraphs)`
    );
  } else {
    body = [
      `**The Daily Bite:** Here is today's verified roundup of standout ${foodCategory.toLowerCase()} drops and offers rolling out right now:`,
    ];
    let idx = 1;
    for (const { item: m, extracted } of readResults) {
      const bSlug = isRecognizedBrand(m) ? m.brandSlug : null;
      const bName = m.brand || "Featured Drop";
      const bUrl = bSlug ? brandDomains.get(bSlug) : null;
      const bMd = bUrl ? `[${bName}](${bUrl})` : bName;
      const detail =
        extracted?.paragraphs?.[0] ||
        extracted?.metaDescription ||
        (m.excerpt && !/^reported by/i.test(m.excerpt) ? m.excerpt : m.title);
      const isGoogleNewsRedirect = /^https?:\/\/news\.google\.com\//i.test(m.url || "");
      const srcMd =
        m.url && /^https?:\/\//.test(m.url) && !isGoogleNewsRedirect
          ? ` ([full report](${m.url}))`
          : "";
      body.push(`**${idx}. ${bMd} — ${m.title}:** ${detail}${srcMd}`);
      idx++;
    }
    if (allPromoCodes.length > 0) {
      body.push(
        `**Verified promo codes:** ${allPromoCodes.map((c) => `\`${c}\``).join(", ")}.`
      );
    }
    body.push(
      `Found another great offer or limited-time drop today? Share it in the comments below so fellow BrandBite readers can grab it too!`
    );
  }

  const trendPromoSeen = new Set();
  const trendPromoStructured = [];
  for (const raw of [quickFacts?.promoCode, ...(allPromoCodes || [])]) {
    for (const part of String(raw || "").split(/[,;|·]+/)) {
      const clean = part.trim();
      if (!clean || clean.length < 3 || clean.length > 24 || /\s{2,}/.test(clean)) continue;
      if (trendPromoSeen.has(clean.toUpperCase())) continue;
      trendPromoSeen.add(clean.toUpperCase());
      trendPromoStructured.push({ code: clean });
    }
  }
  const verifiedCode = trendPromoStructured[0]?.code || null;
  if (quickFacts) {
    if (verifiedCode) quickFacts.promoCode = verifiedCode;
    else delete quickFacts.promoCode;
    if (trendPromoStructured.length > 1) quickFacts.promoCodes = trendPromoStructured;
  }
  subtitle = ensureRichMetaDescription(subtitle, {
    brand: topBrandNames.join(", ") || cleanRoundupBrand,
    body,
    promoCodes: allPromoCodes,
    quickFacts,
  });

  return {
    id: `orig-${slug}`,
    slug,
    title,
    ...(seoTitle ? { seoTitle } : {}),
    subtitle,
    type: articleType,
    brand: seenBrands.size === 1 ? topBrandNames[0] || cleanRoundupBrand : cleanRoundupBrand,
    brandSlug: primaryBrandSlug,
    category: foodCategory,
    publishedAt: todayEt,
    publishedTimestamp: new Date().toISOString(),
    publishedDateFormatted: formatEtDateDisplay(todayEt),
    author: "BrandBite Desk",
    image: imageUrl && imageUrl !== DEFAULT_IMAGE_URL ? imageUrl : null,
    imageAlt: title,
    excerpt: subtitle,
    ...(verifiedCode ? { dealCode: verifiedCode } : {}),
    ...(quickFacts?.endDate ? { ltoEndDate: quickFacts.endDate } : {}),
    ...(tldr ? { tldr } : {}),
    ...(quickFacts ? { quickFacts } : {}),
    ...(sections ? { sections } : {}),
    tags: Array.from(
      new Set([
        trend.trendKey,
        articleType === "Deal" ? "deals" : "lto",
        ...(trend.brandSlugs || []).slice(0, 5),
      ])
    ),
    body,
  };
}

async function saveAutoOriginal(article) {
  let list = [];
  try {
    list = JSON.parse(await fs.readFile(AUTO_ORIGINALS_PATH, "utf8"));
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  const filtered = list.filter((a) => a && a.slug !== article.slug);
  filtered.unshift(article);
  await fs.writeFile(
    AUTO_ORIGINALS_PATH,
    JSON.stringify(filtered, null, 2) + "\n",
    "utf8"
  );
  console.log(`📝 Published BrandBite Original -> ${SITE_URL}/reviews/${article.slug}`);
}

// Official brand handles for organic discovery & mentions on Instagram/Threads
const BRAND_SOCIAL_HANDLES = {
  "mcdonalds": "@mcdonalds",
  "burger-king": "@burgerking",
  "taco-bell": "@tacobell",
  "wendys": "@wendys",
  "starbucks": "@starbucks",
  "dunkin": "@dunkin",
  "chick-fil-a": "@chickfila",
  "popeyes": "@popeyes",
  "kfc": "@kfc",
  "arbys": "@arbys",
  "chipotle": "@chipotle",
  "dominos": "@dominos",
  "pizza-hut": "@pizzahut",
  "little-caesars": "@littlecaesars",
  "papa-johns": "@papajohns",
  "krispy-kreme": "@krispykreme",
  "crumbl": "@crumbl",
  "shake-shack": "@shakeshack",
  "culvers": "@culvers",
  "raising-canes": "@raisingcanes",
  "jack-in-the-box": "@jackinthebox",
  "carls-jr": "@carlsjr",
  "hardees": "@hardees",
  "sonic": "@sonicdrivein",
  "dairy-queen": "@dairyqueen",
  "panda-express": "@officialpandaexpress",
  "subway": "@subway",
  "jersey-mikes": "@jerseymikes",
  "wingstop": "@wingstop",
  "ihop": "@ihop",
  "dennys": "@dennysdiner",
  "cracker-barrel": "@crackerbarrel",
  "trader-joes": "@traderjoes",
  "costco": "@costco",
  "aldi": "@aldiusa",
  "bucees": "@bucees",
  "wawa": "@wawa",
  "sheetz": "@sheetz",
  "oreo": "@oreo",
  "doritos": "@doritos",
  "lays": "@lays",
  "cheetos": "@cheetos",
  "pringles": "@pringles",
  "reeses": "@reeses",
  "hersheys": "@hersheys",
  "mms": "@mmschocolate",
  "chips-ahoy": "@chipsahoy",
  "mountain-dew": "@mountaindew",
  "takis": "@takisusa",
  "paris-baguette": "@parisbaguette_usa",
  "dutch-bros": "@dutchbroscoffee",
  "7-brew": "@7brewcoffee",
  "in-n-out": "@innout",
  "whataburger": "@whataburger",
  "dirty-dough": "@dirtydoughcookies",
  "duck-donuts": "@duckdonuts",
  "gideons-bakehouse": "@gideonsbakehouse",
  "insomnia-cookies": "@insomniacookies",
  "jenis-ice-cream": "@jenisicecreams",
  "levain-bakery": "@levainbakery",
  "nothing-bundt-cakes": "@nothingbundtcakes",
  "popup-bagels": "@popupbagels",
  "salt-and-straw": "@saltandstraw",
  "magnolia-bakery": "@magnoliabakery",
  "sprinkles-cupcakes": "@sprinklescupcakes",
  "baked-by-melissa": "@bakedbymelissa",
  "tiffs-treats": "@tiffstreats",
  "milk-bar": "@milkbarstore",
  "van-leeuwen": "@vanleeuwenicecream",
  "ben-and-jerrys": "@benandjerrys",
  "andys-frozen-custard": "@andysfrozencustard",
  "voodoo-doughnut": "@voodoodoughnut",
  "sidecar-doughnuts": "@sidecardoughnuts",
  "shipley-donuts": "@shipleydonuts",
  "swig": "@swigdrinks",
  "pop-tarts": "@poptartsus",
  "eggo": "@eggo_us",
  "la-colombe": "@lacolombecoffee",
  "cheez-it": "@cheezit",
  "goldfish": "@goldfishsmiles",
  "ritz": "@ritzcrackers",
  "little-debbie": "@littledebbie",
  "entenmanns": "@entenmanns",
  "hostess": "@hostess_snacks",
  "pillsbury": "@pillsbury",
  "kit-kat": "@kitkat",
  "sour-patch-kids": "@sourpatchkids",
  "coca-cola": "@cocacola",
  "pepsi": "@pepsi",
  "dr-pepper": "@drpepper",
  "7-eleven": "@7eleven",
  "five-guys": "@fiveguys",
  "sweetgreen": "@sweetgreen",
  "cook-out": "@cookout",
  "steak-n-shake": "@steaknshake",
  "olive-garden": "@olivegarden",
  "red-lobster": "@redlobster",
  "texas-roadhouse": "@texasroadhouse",
  "red-robin": "@redrobinburgers",
  "cheesecake-factory": "@cheesecakefactory",
  "caseys": "@caseys",
  "quiktrip": "@quiktrip",
  "scooters-coffee": "@scooterscoffee",
  "peets-coffee": "@peetscoffee",
  "blue-bottle": "@bluebottle",
  "jamba": "@jamba",
  "haagen-dazs": "@haagendazs_us",
  "talenti": "@talenti",
  "red-bull": "@redbull",
  "nerds": "@nerdscandy",
  "snickers": "@snickers",
  "twix": "@twix",
  "skittles": "@skittles",
  "haribo": "@haribousa",
  "milano": "@pepperidgefarm",
  "ruffles": "@ruffles",
  "fritos": "@fritos",
  "tostitos": "@tostitos",
  "cinnamon-toast-crunch": "@cinnamontoastcrunch",
  "chobani": "@chobani",
  "panera-bread": "@panerabread",
  "tim-hortons": "@timhortons",
  "spindrift": "@drinkspindrift",
  "lacroix": "@lacroixwater",
  "target": "@target",
  "sams-club": "@samsclub",
};

// Strictly verified official Bluesky accounts only (never guess or emit dead handles!)
const BLUESKY_VERIFIED_BRAND_HANDLES = {
  "ben-and-jerrys": "@benandjerrys.bsky.social",
};

const COMPETITOR_NAMES_REGEX =
  /\b(?:snack\s*wire|brand\s*eating|the\s*impulsive\s*buy|impulsive\s*buy|sporked|guilty\s*eats|chew\s*boom|snackolator|tasting\s*table|mashed|qsr\s*magazine|food\s*dive|nation'?s\s*restaurant\s*news|nosh)\b/gi;

let cachedDotenvRaw = null;
async function loadEnvVar(name) {
  if (process.env[name]) return process.env[name].trim();
  if (cachedDotenvRaw === null) {
    try {
      cachedDotenvRaw = await fs.readFile(DOTENV_PATH, "utf8");
    } catch {
      cachedDotenvRaw = "";
    }
  }
  const match = cachedDotenvRaw.match(new RegExp(`^${name}=(.+)$`, "m"));
  return match?.[1] ? match[1].trim().replace(/^['"]|['"]$/g, "") : null;
}

async function loadDirectCredentials() {
  const [
    igUserId,
    igAccessToken,
    threadsUserId,
    threadsAccessToken,
    bskyIdentifier,
    bskyAppPassword,
    bufferApiKey,
  ] = await Promise.all([
    loadEnvVar("IG_USER_ID"),
    loadEnvVar("IG_ACCESS_TOKEN"),
    loadEnvVar("THREADS_USER_ID"),
    loadEnvVar("THREADS_ACCESS_TOKEN"),
    loadEnvVar("BSKY_IDENTIFIER"),
    loadEnvVar("BSKY_APP_PASSWORD"),
    loadEnvVar("BUFFER_API_KEY"),
  ]);

  return {
    instagram:
      igUserId && igAccessToken
        ? { userId: igUserId, accessToken: igAccessToken }
        : null,
    threads:
      threadsUserId && threadsAccessToken
        ? { userId: threadsUserId, accessToken: threadsAccessToken }
        : null,
    bluesky:
      bskyIdentifier && bskyAppPassword
        ? { identifier: bskyIdentifier, appPassword: bskyAppPassword }
        : null,
    bufferApiKey: bufferApiKey || null,
  };
}

async function bufferGraphQL(apiKey, query, variables = {}) {
  const res = await fetch(BUFFER_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json || (json.errors && json.errors.length > 0)) {
    const msg =
      json?.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`;
    throw new Error(`Buffer GraphQL error: ${msg}`);
  }
  return json.data;
}

function scrubCompetitors(text = "") {
  return text
    .replace(/\s+[-–—]\s+[A-Za-z0-9 .,'&|]+$/, "")
    .replace(/^Reported by [^•]+•\s*/i, "")
    .replace(COMPETITOR_NAMES_REGEX, "BrandBite")
    .replace(/\s+/g, " ")
    .trim();
}

const FRIENDLY_HOOKS = {
  crossover: [
    "Fun brand crossover just landed on our live radar:",
    "Two big favorites teaming up for a limited-time collab:",
    "New mashup worth keeping an eye out for:",
  ],
  deal: [
    "Great deal live right now if you're grabbing a bite today:",
    "Heads up on a nice drive-thru offer worth knowing about:",
    "Fresh deal spotted on the menu today:",
    "Here's an easy way to save on your next snack run:",
  ],
  sweets: [
    "Sweet new drop just landed on the radar:",
    "Something fun for your next grocery or bakery run:",
    "New limited-time treat hitting shelves right now:",
    "Worth keeping an eye out for in the snack aisle:",
  ],
  drinks: [
    "New seasonal drink just hit menus:",
    "Fun new beverage drop worth trying on your next coffee run:",
    "Fresh limited-time drink now available:",
  ],
  default: [
    "Fresh menu drop just hit our live radar:",
    "Something new on the menu worth checking out:",
    "New limited-time release now rolling out:",
    "Spotted a fun new launch today:",
    "Here's what just landed on the BrandBite live feed:",
  ],
};

function pickHook(item, seedText) {
  const bucket = item.isCrossover
    ? FRIENDLY_HOOKS.crossover
    : item.type === "Deal"
    ? FRIENDLY_HOOKS.deal
    : item.category === "Cookies & Sweets" || item.category === "Snacks & Chips"
    ? FRIENDLY_HOOKS.sweets
    : item.category === "Coffee & Drinks"
    ? FRIENDLY_HOOKS.drinks
    : FRIENDLY_HOOKS.default;
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return bucket[hash % bucket.length];
}

function stripMarkdownForSocial(text = "") {
  return String(text || "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function clampToBudget(text = "", maxChars = 290) {
  const clean = String(text || "").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastBreak = Math.max(slice.lastIndexOf("\n"), slice.lastIndexOf(" "));
  const cut = lastBreak > Math.floor(maxChars * 0.65) ? slice.slice(0, lastBreak) : slice;
  return `${cut.replace(/[\s,;:–—-]+$/g, "").trim()}…`;
}

function clampAtSentence(text = "", maxChars = 340) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  // Prefer ending cleanly on a complete sentence rather than chopping mid-clause with "…"
  const matches = [...slice.matchAll(/[.!?](?=\s|$)/g)];
  if (matches.length > 0) {
    const lastEnd = matches[matches.length - 1].index + 1;
    if (lastEnd >= Math.floor(maxChars * 0.45)) {
      return slice.slice(0, lastEnd).trim();
    }
  }
  return clampToBudget(clean, maxChars);
}

const VAGUE_FILLER_SENTENCE_RE =
  /(?:have not been announced|has not been announced|not yet been announced|details are not available|pricing (?:and availability )?(?:details )?(?:are|is) not available|visit [^.]* for more information|for more information[^.]*visit|check out the details on\b|according to recent reports|stay tuned for more details|spotted this at your local)/i;

function stripVagueFillerSentences(text = "") {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const sentences = clean.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((s) => s.trim() && !VAGUE_FILLER_SENTENCE_RE.test(s));
  return kept.join(" ").trim();
}

function scoreDetailParagraphForSocial(text = "") {
  let score = 0;
  if (/\$\d+|\b\d+%\s*off\b|\bfree\b|\bbogo\b/i.test(text)) score += 6;
  if (/\b(?:oat\s*milk|dairy[- ]free|plant[- ]based|non[- ]dairy)\b/i.test(text)) score += 5;
  if (/\b(?:through|until|starting|begins?|launches?|december|january|february|march|april|may|june|july|august|september|october|november)\b/i.test(text)) score += 4;
  if (/\b(?:flavor|made with|features?|includes?|topped with|stuffed with|crispy|spicy|chocolate|caramel|vanilla|berry|raspberry|cinnamon|cheese|sauce|dip)\b/i.test(text)) score += 4;
  if (text.length >= 90 && text.length <= 320) score += 2;
  return score;
}

function pickIgConversationPrompt({ isCrossover, type, category }) {
  if (isCrossover) return "💬 Would you try this collab or skip it? Tell us below!";
  if (type === "Deal") return "💬 Are you claiming this deal? Tag a friend who needs it!";
  if (category === "Cookies & Sweets") return "💬 Trying this or passing? Drop your flavor pick below!";
  if (category === "Coffee & Drinks") return "💬 Ordering this on your next drink run — hot or iced?";
  return "💬 Would you grab this or skip it? Let us know below!";
}

function appendSocialUtm(rawUrl = "", service = "") {
  const src = String(service || "").toLowerCase();
  if (!rawUrl || (src !== "threads" && src !== "bluesky")) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (!/(?:^|\.)eatbrandbite\.com$/i.test(parsed.hostname)) return rawUrl;
    if (!parsed.searchParams.has("utm_source")) {
      parsed.searchParams.set("utm_source", src);
    }
    if (!parsed.searchParams.has("utm_medium")) {
      parsed.searchParams.set("utm_medium", "social");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function tagBrandBiteUrlsInText(text = "", service = "", maxChars = 480) {
  if (!text || (service !== "threads" && service !== "bluesky")) return text;
  const tagged = String(text).replace(
    /https:\/\/(?:www\.)?eatbrandbite\.com[^\s)\]}'"<>]*/gi,
    (match) => appendSocialUtm(match, service)
  );
  // Never push a custom/manual post over the platform character cap
  return tagged.length <= maxChars ? tagged : text;
}

function clampCaption(body, link, maxChars = 290) {
  const suffix = `\n\n${link}`;
  const budget = Math.max(80, maxChars - suffix.length);
  const trimmed = clampToBudget(body, budget);
  return `${trimmed}${suffix}`;
}

function formatTextForChannel(text, service) {
  if (service !== "instagram") return text;

  const hadUrl = /https?:\/\/\S+/i.test(text);
  let cleaned = text
    .replace(/https?:\/\/\S+/gi, "")
    // Clean dangling colon or dash right before where the URL used to be
    .replace(/[:–—-]\s*$/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (hadUrl && !/link in bio/i.test(cleaned)) {
    cleaned = `${cleaned}\n\n👆 Full breakdown, official links & more via link in bio.`;
  }
  return cleaned;
}

function getChannelText(postPayload, service) {
  if (service === "instagram") {
    const raw = postPayload.instagramText || postPayload.text || "";
    const formatted = formatTextForChannel(raw, "instagram");
    const slugs = [
      postPayload.brandSlug,
      ...(Array.isArray(postPayload.crossoverBrandSlugs)
        ? postPayload.crossoverBrandSlugs
        : []),
    ].filter(Boolean);
    return ensureInstagramBrandTags(formatted, slugs);
  }
  if (service === "threads") {
    return tagBrandBiteUrlsInText(
      postPayload.threadsText || postPayload.text || "",
      "threads",
      480
    );
  }
  if (service === "bluesky") {
    return tagBrandBiteUrlsInText(postPayload.text || "", "bluesky", 290);
  }
  return postPayload.text || "";
}

function pickPostEmoji({ isCrossover, type, category }) {
  if (isCrossover) return "🤝";
  if (type === "Deal") return "💸";
  if (category === "Cookies & Sweets") return "🍪";
  if (category === "Coffee & Drinks") return "☕";
  if (category === "Pizza & Italian") return "🍕";
  if (category === "Tacos & Burritos") return "🌮";
  if (category === "Breakfast & Diners") return "🥞";
  return "🍔";
}

const INTERNAL_LABEL_RE =
  /\b(?:wire|desk|menu drop|new drop|trend|blitz|wave|roundup|chains|brands)\b/i;

const GENERIC_BOILERPLATE_RE =
  /^(?:big day across drive-thrus|full breakdown of today'?s standout|everything to know about|here is the full breakdown|for the full announcement|check the official|see our full|originally reported|spotted this at your local|while the exact pricing and availability|at this time, no dairy-free|stay tuned for more information)/i;

function normalizeBrandMatchText(text = "") {
  return String(text || "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9'\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildTagLineForEntity({ brand, brandSlug, crossoverBrandSlugs }) {
  const handles = [];
  const brandTags = [];
  if (Array.isArray(crossoverBrandSlugs) && crossoverBrandSlugs.length > 0) {
    for (const slug of crossoverBrandSlugs) {
      if (BRAND_SOCIAL_HANDLES[slug] && !handles.includes(BRAND_SOCIAL_HANDLES[slug])) {
        handles.push(BRAND_SOCIAL_HANDLES[slug]);
      }
      if (slug && slug !== "industry-wire" && brandTags.length < 3) {
        const tag = `#${slug
          .split("-")
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
          .join("")}`;
        if (tag.length > 2 && !brandTags.includes(tag)) brandTags.push(tag);
      }
    }
  } else if (brandSlug && BRAND_SOCIAL_HANDLES[brandSlug]) {
    handles.push(BRAND_SOCIAL_HANDLES[brandSlug]);
  }
  const cleanBrand =
    brand && !INTERNAL_LABEL_RE.test(brand) ? scrubCompetitors(brand) : "";
  const singleBrandTag = cleanBrand
    ? `#${cleanBrand.replace(/[^a-zA-Z0-9]/g, "")}`
    : null;
  if (singleBrandTag && !brandTags.includes(singleBrandTag)) {
    brandTags.unshift(singleBrandTag);
  }
  return [...handles.slice(0, 3), ...brandTags.slice(0, 2)].filter(Boolean).join(" ");
}

const AD_FRAGMENT_SUBJECT_RE =
  /\b(easiest way to|make the most of your perks|download (?:the|our) .{0,25}app|don'?t forget your|your inbox just got|you'?re officially|start enjoying your)\b/i;

function buildTrendBulletLines(matchedItems = [], maxItems = 3, maxBulletLen = 120) {
  const seenBrands = new Set();
  const lines = [];
  for (const m of matchedItems) {
    const slug = m?.brandSlug || "";
    if (slug && slug !== "industry-wire" && seenBrands.has(slug)) continue;
    const title = scrubCompetitors(String(m?.title || ""))
      .replace(/\s+[-–—]\s+[A-Za-z0-9 .,'&|]+$/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!title) continue;
    // Never echo raw marketing email fragments / loyalty ads verbatim as social bullets
    if (m?.sourceName === "Brand Direct" && AD_FRAGMENT_SUBJECT_RE.test(title)) continue;
    if (slug) seenBrands.add(slug);
    const brand =
      m?.brand && !INTERNAL_LABEL_RE.test(m.brand) ? scrubCompetitors(m.brand) : "";
    const shortTitle = clampToBudget(title, maxBulletLen);
    const normTitle = normalizeBrandMatchText(shortTitle);
    const normBrand = normalizeBrandMatchText(brand);
    const bullet =
      brand && normBrand && !normTitle.includes(normBrand)
        ? `• ${brand}: ${shortTitle}`
        : `• ${shortTitle}`;
    lines.push(bullet);
    if (lines.length >= maxItems) break;
  }
  return lines;
}

function buildSynthesizedBodyBullets(bodyParagraphs = [], maxItems = 3, maxBulletLen = 160) {
  const out = [];
  for (const raw of bodyParagraphs) {
    const clean = String(raw || "")
      .replace(/^(?:what'?s on the menu|holiday treats|beverage shift|pricing and availability|dairy-free options|the deal|what'?s new):\s*/i, "")
      .trim();
    if (clean.length < 40 || GENERIC_BOILERPLATE_RE.test(clean)) continue;
    // Skip generic "visit brand.com for more information" or "not yet known" filler
    if (/\b(not yet known|can be found on their website|stay tuned for more information|no dairy-free or plant-based options have been announced)\b/i.test(clean)) {
      continue;
    }
    const firstSentence = clampAtSentence(clean, maxBulletLen);
    if (firstSentence.length >= 30) {
      out.push(`• ${firstSentence}`);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

const VERIFIED_IG_USERNAME_SET = new Set(
  Object.values(BRAND_SOCIAL_HANDLES).map((h) => h.replace(/^@+/, "").toLowerCase())
);

function resolveVerifiedInstagramUserTags({
  brandSlug,
  crossoverBrandSlugs = [],
  caption = "",
} = {}) {
  const tags = [];
  const addSlug = (slug) => {
    const h = slug ? BRAND_SOCIAL_HANDLES[slug] : null;
    if (!h) return;
    const u = h.replace(/^@+/, "").toLowerCase();
    if (u && !tags.includes(u)) tags.push(u);
  };
  if (Array.isArray(crossoverBrandSlugs) && crossoverBrandSlugs.length > 0) {
    for (const s of crossoverBrandSlugs) addSlug(s);
  }
  addSlug(brandSlug);
  // For manual/custom posts, also pick up verified handles explicitly written in the IG caption
  if (tags.length === 0 && caption) {
    for (const m of String(caption).matchAll(/@([a-z0-9._]{2,30})/gi)) {
      const u = m[1].toLowerCase();
      if (VERIFIED_IG_USERNAME_SET.has(u) && !tags.includes(u)) {
        tags.push(u);
      }
    }
  }
  return tags.slice(0, 3);
}

function resolveVerifiedBlueskyHandles({ brandSlug, crossoverBrandSlugs = [] } = {}) {
  const out = [];
  const addSlug = (slug) => {
    const h = slug ? BLUESKY_VERIFIED_BRAND_HANDLES[slug] : null;
    if (h && !out.includes(h)) out.push(h);
  };
  if (Array.isArray(crossoverBrandSlugs) && crossoverBrandSlugs.length > 0) {
    for (const s of crossoverBrandSlugs) addSlug(s);
  }
  addSlug(brandSlug);
  return out.slice(0, 2);
}

function buildRichPlatformCaptions({
  article,
  item = null,
  trend = null,
  url,
  fallbackBody = "",
}) {
  const emoji = pickPostEmoji({
    isCrossover: Boolean(article?.isCrossover || item?.isCrossover),
    type: article?.type || item?.type,
    category: article?.category || item?.category,
  });

  const cleanBrand =
    article?.brand && !INTERNAL_LABEL_RE.test(article.brand)
      ? scrubCompetitors(article.brand)
      : item?.brand && !INTERNAL_LABEL_RE.test(item.brand)
      ? scrubCompetitors(item.brand)
      : "";
  const headline = scrubCompetitors(article?.title || item?.title || trend?.label || "");
  const titleAlreadyMentionsBrand =
    cleanBrand &&
    normalizeBrandMatchText(headline).includes(normalizeBrandMatchText(cleanBrand));
  const opener =
    cleanBrand && !titleAlreadyMentionsBrand
      ? `${emoji} ${cleanBrand}: ${headline}`
      : `${emoji} ${headline}`;

  const rawExcerpt = stripVagueFillerSentences(
    stripMarkdownForSocial(
      scrubCompetitors(article?.excerpt || article?.subtitle || item?.excerpt || "")
    )
      .replace(/\s*\(full[^)]*$/i, "")
      .trim()
  );
  const excerpt = GENERIC_BOILERPLATE_RE.test(rawExcerpt) ? "" : rawExcerpt;

  // Pull concrete detail paragraphs from synthesized article tldr, sections, and body (skipping boilerplate & vague filler)
  const rawSectionLines = Array.isArray(article?.sections)
    ? article.sections.flatMap((sec) => [
        ...(Array.isArray(sec?.items) ? sec.items : []),
        ...(Array.isArray(sec?.tryItems) ? sec.tryItems : []),
        ...(Array.isArray(sec?.skipItems) ? sec.skipItems : []),
      ])
    : [];
  const rawDetailBlocks = [
    ...(article?.tldr ? [article.tldr] : []),
    ...rawSectionLines,
    ...(Array.isArray(article?.body) ? article.body : []),
  ];
  const bodyParagraphs = rawDetailBlocks
    .map((p) =>
      stripVagueFillerSentences(
        stripMarkdownForSocial(scrubCompetitors(p))
          .replace(/\s*\(full story[^)]*\)\.?/gi, "")
          .replace(/\s+/g, " ")
          .trim()
      )
    )
    .filter((p) => p.length >= 45 && !GENERIC_BOILERPLATE_RE.test(p));

  const synthesizedBullets = trend ? buildSynthesizedBodyBullets(bodyParagraphs, 3, 160) : [];
  const trendBullets =
    synthesizedBullets.length > 0
      ? synthesizedBullets
      : trend
      ? buildTrendBulletLines(trend.matchedItems || [], 3, 125)
      : [];

  const excerptHead = excerpt.toLowerCase().slice(0, 36);
  const rankedDetails = bodyParagraphs
    .map((text, idx) => ({
      text,
      idx,
      score: scoreDetailParagraphForSocial(text) + (idx === 0 ? 3 : idx === 1 ? 2 : 0),
    }))
    .sort((a, b) => b.score - a.score);

  const leadDetail =
    rankedDetails.find((d) => !excerptHead || !d.text.toLowerCase().startsWith(excerptHead))?.text ||
    rankedDetails[0]?.text ||
    "";
  const secondDetail =
    rankedDetails.find(
      (d) =>
        d.text !== leadDetail &&
        (!excerptHead || !d.text.toLowerCase().startsWith(excerptHead)) &&
        d.text.length >= 45
    )?.text || "";

  // Extract structured quick facts (price, dates, where to buy, 1 promo code)
  const qf = article?.quickFacts || {};
  const structuredCodes = Array.isArray(qf.promoCodes) ? qf.promoCodes : [];
  const primaryCode =
    structuredCodes[0]?.code ||
    (article?.dealCode ? String(article.dealCode).trim() : "") ||
    (qf.promoCode && !qf.promoCode.includes("·") ? String(qf.promoCode).trim() : "");
  const hasMultipleCodes =
    structuredCodes.length > 1 || Boolean(qf.promoCode && qf.promoCode.includes("·"));

  const factBullets = [];
  if (qf.price) factBullets.push(`💵 Price: ${qf.price}`);
  if (qf.launchDate || qf.endDate) {
    const windowText = [
      qf.launchDate ? `Starts ${qf.launchDate}` : null,
      qf.endDate ? `Through ${qf.endDate}` : null,
    ]
      .filter(Boolean)
      .join(" • ");
    if (windowText) factBullets.push(`🗓️ When: ${windowText}`);
  }
  if (qf.whereToGet) factBullets.push(`📍 Where: ${qf.whereToGet}`);
  if (primaryCode) {
    factBullets.push(
      `🏷️ Promo code: ${primaryCode}${
        hasMultipleCodes ? " (plus more verified codes on our site!)" : ""
      }`
    );
  }

  const entityBrandSlug = article?.brandSlug || item?.brandSlug;
  const entityCrossoverSlugs =
    article?.crossoverBrandSlugs || item?.crossoverBrandSlugs || trend?.brandSlugs;

  const tagLine = buildTagLineForEntity({
    brand: cleanBrand,
    brandSlug: entityBrandSlug,
    crossoverBrandSlugs: entityCrossoverSlugs,
  });
  const verifiedIgTags = resolveVerifiedInstagramUserTags({
    brandSlug: entityBrandSlug,
    crossoverBrandSlugs: entityCrossoverSlugs,
  });
  const verifiedBskyHandles = resolveVerifiedBlueskyHandles({
    brandSlug: entityBrandSlug,
    crossoverBrandSlugs: entityCrossoverSlugs,
  });

  // 1. BLUESKY (<= 290 graphemes including URL):
  //    Never paste IG-only handles; only tag live-verified official Bluesky accounts!
  const bskyDetailParts = [];
  if (excerpt && !headline.toLowerCase().includes(excerpt.toLowerCase().slice(0, 28))) {
    bskyDetailParts.push(excerpt);
  } else if (trendBullets.length > 0) {
    bskyDetailParts.push(trendBullets.slice(0, 2).join("\n"));
  } else if (leadDetail) {
    bskyDetailParts.push(leadDetail);
  } else if (fallbackBody && !GENERIC_BOILERPLATE_RE.test(fallbackBody)) {
    bskyDetailParts.push(
      fallbackBody
        .replace(/(^|\s)@[a-z0-9_]{2,30}(?=\s|$)/gi, " ")
        .replace(/\s{2,}/g, " ")
        .trim()
    );
  }
  if (primaryCode && !bskyDetailParts.join(" ").toUpperCase().includes(primaryCode.toUpperCase())) {
    bskyDetailParts.push(
      `Code ${primaryCode}${hasMultipleCodes ? " (+ more codes on site)" : ""}.`
    );
  }
  const bskyMentionSuffix =
    verifiedBskyHandles.length > 0 ? ` ${verifiedBskyHandles.join(" ")}` : "";
  const bskyBodyBase =
    bskyDetailParts.length > 0
      ? `${opener}\n\n${bskyDetailParts.join(" ")}`
      : opener;
  const text = clampCaption(
    `${bskyBodyBase}${bskyMentionSuffix}`.trim(),
    appendSocialUtm(url, "bluesky"),
    290
  );

  // 2. THREADS (<= 480 chars including URL): Opener + specific excerpt/bullets + quick facts + verified @handles + site CTA + link
  const threadsParts = [opener];
  if (excerpt) {
    threadsParts.push(excerpt);
  }
  if (trendBullets.length > 0 && excerpt.length < 90) {
    threadsParts.push(trendBullets.slice(0, 2).join("\n"));
  } else if (!excerpt && leadDetail) {
    threadsParts.push(clampAtSentence(leadDetail, 240));
  }
  if (factBullets.length > 0) {
    threadsParts.push(factBullets.slice(0, 2).join("\n"));
  }
  const threadsHandlesPrefix =
    verifiedIgTags.length > 0
      ? `${verifiedIgTags.map((u) => `@${u}`).join(" ")} · `
      : "";
  const threadsCta = primaryCode
    ? `${threadsHandlesPrefix}Full guide & more codes:`
    : article?.type === "Deal"
    ? `${threadsHandlesPrefix}All deals & links:`
    : `${threadsHandlesPrefix}Full details & links:`;
  threadsParts.push(threadsCta);
  const threadsText = clampCaption(
    threadsParts.join("\n\n"),
    appendSocialUtm(url, "threads"),
    480
  );

  // 3. INSTAGRAM (rich, descriptive 450–1100 chars, strictly URL-free!):
  //    Opener + juicy specifics + bulleted highlights & facts + conversation prompt + native link-in-bio CTA + clean tags
  const igParts = [opener];
  if (excerpt) {
    igParts.push(excerpt);
  }
  if (trendBullets.length > 0) {
    igParts.push(trendBullets.join("\n"));
  } else {
    if (leadDetail && leadDetail.toLowerCase().slice(0, 36) !== excerpt.toLowerCase().slice(0, 36)) {
      igParts.push(clampAtSentence(leadDetail, 360));
    }
    if (secondDetail && igParts.join("\n\n").length < 560) {
      igParts.push(clampAtSentence(secondDetail, 280));
    }
  }
  if (factBullets.length > 0) {
    igParts.push(factBullets.join("\n"));
  }
  igParts.push(
    pickIgConversationPrompt({
      isCrossover: Boolean(article?.isCrossover || item?.isCrossover),
      type: article?.type || item?.type,
      category: article?.category || item?.category,
    })
  );
  const igCta = primaryCode
    ? "👆 Tap the link in bio for the full guide, official brand links & more verified promo codes!"
    : article?.type === "Deal"
    ? "👆 Tap the link in bio for every offer, dates & direct brand links!"
    : "👆 Tap the link in bio for the full breakdown, photos & live tracker!";
  igParts.push(igCta);
  if (tagLine) {
    igParts.push(`${tagLine} #foodnews #fastfood #brandbite`);
  }
  const instagramText = formatTextForChannel(
    clampToBudget(igParts.join("\n\n"), 1450),
    "instagram"
  );

  return {
    text,
    threadsText,
    instagramText,
    linkDescription: clampAtSentence(
      excerpt || trendBullets.join(" ") || leadDetail || headline,
      180
    ),
  };
}

function parseCliArgs(argv) {
  const opts = {
    dryRun: argv.includes("--dry-run"),
    now: argv.includes("--now"),
    slot: "auto",
    text: null,
    instagramText: null,
    threadsText: null,
    image: null,
    images: [],
    prepareOnly: null,
    publishPrepared: null,
    channels: null,
    replaceBluesky: null,
    replaceThreads: null,
    noReplace: argv.includes("--no-replace"),
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--text" && argv[i + 1]) {
      opts.text = argv[i + 1];
      i++;
    } else if (argv[i] === "--instagram-text" && argv[i + 1]) {
      opts.instagramText = argv[i + 1];
      i++;
    } else if (argv[i] === "--threads-text" && argv[i + 1]) {
      opts.threadsText = argv[i + 1];
      i++;
    } else if (argv[i] === "--channels" && argv[i + 1]) {
      const parsed = argv[i + 1]
        .split(/[\s,]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => ["instagram", "threads", "bluesky"].includes(s));
      if (parsed.length > 0) opts.channels = Array.from(new Set(parsed));
      i++;
    } else if (argv[i] === "--replace-bluesky" && argv[i + 1]) {
      opts.replaceBluesky = argv[i + 1].trim();
      i++;
    } else if (argv[i] === "--replace-threads" && argv[i + 1]) {
      opts.replaceThreads = argv[i + 1].trim();
      i++;
    } else if (argv[i] === "--image" && argv[i + 1]) {
      opts.image = argv[i + 1];
      i++;
    } else if (argv[i] === "--images" && argv[i + 1]) {
      const parsed = argv[i + 1]
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s));
      opts.images.push(...parsed);
      i++;
    } else if (argv[i] === "--prepare-only" && argv[i + 1]) {
      opts.prepareOnly = argv[i + 1];
      i++;
    } else if (argv[i] === "--publish-prepared" && argv[i + 1]) {
      opts.publishPrepared = argv[i + 1];
      i++;
    } else if (argv[i] === "--slot" && argv[i + 1]) {
      const val = argv[i + 1].toLowerCase();
      if (val === "morning" || val === "afternoon" || val === "evening" || val === "auto") {
        opts.slot = val;
      }
      i++;
    }
  }
  return opts;
}

function resolveSlot(requestedSlot, now = new Date()) {
  if (requestedSlot === "morning" || requestedSlot === "afternoon" || requestedSlot === "evening") {
    return requestedSlot;
  }
  const hr = currentEasternHour(now);
  if (hr < 13) return "morning";
  if (hr < 17) return "afternoon";
  return "evening";
}

function isRecognizedBrand(item) {
  return Boolean(item?.brandSlug && item.brandSlug !== "industry-wire");
}

function isInterestingItem(item) {
  if (!item) return false;
  const titleAndExcerpt = `${item.title || ""} ${item.excerpt || ""}`;
  if (NON_FOOD_RETAIL_REGEX.test(item.title || "")) return false;
  if (AMBULANCE_CHASING_REGEX.test(titleAndExcerpt)) return false;
  if (!isRecognizedBrand(item)) return false;
  return Boolean(
    item.isCrossover ||
      item.type === "Deal" ||
      item.type === "Limited-Time Offer"
  );
}

function getItemBrandSlugs(item) {
  const slugs = new Set();
  if (isRecognizedBrand(item)) slugs.add(item.brandSlug);
  if (Array.isArray(item?.crossoverBrandSlugs)) {
    for (const s of item.crossoverBrandSlugs) {
      if (s && s !== "industry-wire") slugs.add(s);
    }
  }
  return slugs;
}

const IMAGE_FILENAME_NOISE_TOKENS = new Set([
  "scaled",
  "header",
  "hero",
  "featured",
  "banner",
  "main",
  "default",
  "stock",
  "image",
  "img",
  "photo",
  "pic",
  "web",
  "social",
  "og",
  "thumb",
  "thumbnail",
  "lead",
  "intro",
  "news",
  "article",
  "story",
  "post",
  "cover",
  "preview",
  "desktop",
  "mobile",
  "wide",
  "full",
  "large",
  "medium",
  "small",
  "edit",
  "final",
  "v1",
  "v2",
  "v3",
  "the",
  "and",
  "for",
  "with",
  "new",
  "official",
  "company",
  "inc",
  "llc",
  "corp",
  "co",
  "usa",
  "us",
  "shop",
  "store",
  "restaurant",
  "restaurants",
  "food",
  "foods",
  "kitchen",
  "cafe",
  "bakery",
  "bagel",
  "bagels",
  "coffee",
  "pizza",
  "burger",
  "burgers",
  "chicken",
  "tacos",
  "donuts",
  "doughnuts",
  "ice",
  "cream",
]);

function extractBrandTokens(itemContext = null) {
  const tokens = new Set();
  if (!itemContext) return tokens;
  const rawSources = [
    itemContext.brandSlug,
    itemContext.brand,
    ...(Array.isArray(itemContext.crossoverBrandSlugs) ? itemContext.crossoverBrandSlugs : []),
    ...(Array.isArray(itemContext.crossoverBrands) ? itemContext.crossoverBrands : []),
  ];
  for (const raw of rawSources) {
    if (!raw || typeof raw !== "string") continue;
    const normalized = raw.toLowerCase().replace(/['’]/g, "");
    for (const tok of normalized.split(/[^a-z0-9]+/).filter(Boolean)) {
      if (tok.length >= 2) tokens.add(tok);
      // Also handle singular/plural possessive variants (e.g. mcdonalds <-> mcdonald, arbys <-> arby)
      if (tok.endsWith("s") && tok.length >= 4) tokens.add(tok.slice(0, -1));
    }
    const joined = normalized.replace(/[^a-z0-9]/g, "");
    if (joined.length >= 3) tokens.add(joined);
  }
  return tokens;
}

function extractProductKeywordsFromTitle(itemContext = null) {
  if (!itemContext?.title) return new Set();
  const brandTokens = extractBrandTokens(itemContext);
  const stop = new Set([
    ...IMAGE_FILENAME_NOISE_TOKENS,
    "just",
    "released",
    "launches",
    "launched",
    "launching",
    "brings",
    "brought",
    "back",
    "limited",
    "edition",
    "time",
    "offer",
    "collab",
    "collaboration",
    "menu",
    "item",
    "items",
    "drop",
    "drops",
    "deal",
    "deals",
    "free",
    "price",
    "review",
    "tried",
    "taste",
    "test",
    "holiday",
    "winter",
    "summer",
    "spring",
    "fall",
    "seasonal",
    "exclusive",
    "nationwide",
    "returning",
    "returns",
    "here",
    "heres",
    "what",
    "when",
    "where",
    "your",
    "this",
    "that",
    "from",
    "into",
    "over",
    "more",
    "than",
    "only",
    "spot",
    "spotted",
  ]);
  const keywords = new Set();
  const clean = String(itemContext.title)
    .toLowerCase()
    .replace(/['’]/g, "");
  for (const tok of clean.split(/[^a-z0-9]+/).filter(Boolean)) {
    if (tok.length < 4) continue;
    if (/^\d+$/.test(tok)) continue;
    if (brandTokens.has(tok) || stop.has(tok)) continue;
    keywords.add(tok);
  }
  return keywords;
}

function getNormalizedImageFilenameTokens(url) {
  try {
    const pathname = new URL(url).pathname;
    const rawBase = decodeURIComponent(pathname.split("/").pop() || "");
    const stem = rawBase
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .replace(/-\d{2,4}x\d{2,4}$/i, "")
      .toLowerCase()
      .replace(/['’]/g, "");
    const tokens = stem
      .split(/[^a-z0-9]+/)
      .filter((t) => Boolean(t) && !/^\d+$/.test(t) && !IMAGE_FILENAME_NOISE_TOKENS.has(t));
    return { stem, tokens };
  } catch {
    return { stem: "", tokens: [] };
  }
}

function isBareBrandStockFilename(url, itemContext = null) {
  if (!itemContext) return false;
  const brandTokens = extractBrandTokens(itemContext);
  if (brandTokens.size === 0) return false;
  const { tokens } = getNormalizedImageFilenameTokens(url);
  if (tokens.length === 0) return false;
  // Every meaningful filename token is just the brand name (e.g. "einstein-bros.jpg", "mcdonalds-header.jpg")
  const hasNonBrandProductToken = tokens.some((tok) => {
    if (brandTokens.has(tok)) return false;
    if (tok.endsWith("s") && brandTokens.has(tok.slice(0, -1))) return false;
    // Also check if token is a concatenated brand name like "einsteinbros"
    for (const bt of brandTokens) {
      if (bt.length >= 5 && tok === bt) return false;
    }
    return true;
  });
  return !hasNonBrandProductToken;
}

function isStaleRecycledUpload(url, itemContext = null) {
  // Match WordPress / CMS dated upload paths like /wp-content/uploads/2026/08/...
  const m = String(url).match(/\/uploads\/(?:sites\/\d+\/)?(20\d{2})\/(0[1-9]|1[0-2])\//i);
  if (!m) return false;
  const uploadYear = Number.parseInt(m[1], 10);
  const uploadMonth = Number.parseInt(m[2], 10);
  const refTs = itemContext?.publishedAt ? Date.parse(itemContext.publishedAt) : Date.now();
  const refDate = Number.isFinite(refTs) ? new Date(refTs) : new Date();
  const refYear = refDate.getUTCFullYear();
  const refMonth = refDate.getUTCMonth() + 1;
  const ageMonths = (refYear - uploadYear) * 12 + (refMonth - uploadMonth);
  if (ageMonths < 2) return false;

  // Allow older upload ONLY if the filename explicitly matches a specific non-brand product keyword
  // from the article title (e.g. returning seasonal item like /2025/11/mcdonalds-mcrib.jpg).
  const productKeywords = extractProductKeywordsFromTitle(itemContext);
  if (productKeywords.size > 0) {
    const { stem, tokens } = getNormalizedImageFilenameTokens(url);
    const tokenSet = new Set(tokens);
    for (const kw of productKeywords) {
      if (tokenSet.has(kw) || (kw.length >= 5 && stem.includes(kw))) {
        return false;
      }
    }
  }
  return true;
}

function looksLikeUsableImageUrl(url, usedImageUrls = new Set(), itemContext = null) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://")) return false;
  if (trimmed === DEFAULT_IMAGE_URL) return false;
  if (usedImageUrls.has(trimmed)) return false;
  // Reject video embeds and non-JPEG/PNG formats (Instagram via Buffer requires JPEG/PNG)
  if (
    /(?:youtube\.com\/embed|youtu\.be\/|vimeo\.com\/)/i.test(trimmed) ||
    /\.(?:svg|gif|webp|avif|mp4|webm|m3u8)(?:[?#].*)?$/i.test(trimmed)
  ) {
    return false;
  }
  // Reject generic brand logos, explainer stock headers, storefront signage, and site placeholders
  // so product posts always show a real photo of the actual food/product
  if (
    /(?:^|[/_-])(?:explainers?|what-you-cant|logo|brand-logo|storefront|exterior|signage|default-share|placeholder|favicon|avatar|site-icon|generic-header)(?:[/_.-]|$)/i.test(
      trimmed
    )
  ) {
    return false;
  }
  // Reject recycled stock/archive CMS images uploaded 2+ years ago (e.g. /uploads/2023/05/ on a 2026 drop)
  const cmsYearMatch = trimmed.match(/\/(?:wp-content\/)?uploads\/(20\d{2})\/\d{2}\//i);
  if (cmsYearMatch) {
    const uploadYear = Number.parseInt(cmsYearMatch[1], 10);
    const currentYear = new Date().getUTCFullYear();
    if (Number.isFinite(uploadYear) && uploadYear <= currentYear - 2) {
      return false;
    }
  }
  // Reject bare <brand-slug>.jpg filenames (e.g. einstein-bros.jpg) that are generic brand stock photos
  if (isBareBrandStockFilename(trimmed, itemContext)) {
    return false;
  }
  // Reject stale recycled CMS uploads (e.g. /uploads/2026/08/einstein-bros.jpg on a Dec 2026 story)
  if (isStaleRecycledUpload(trimmed, itemContext)) {
    return false;
  }
  // Reject tiny WordPress-style thumbnails (e.g. -150x150.png) that Instagram rejects (< 320px)
  const thumbMatch = trimmed.match(/-(\d{2,4})x(\d{2,4})\.(?:jpe?g|png)(?:[?#].*)?$/i);
  if (thumbMatch) {
    const w = Number.parseInt(thumbMatch[1], 10);
    const h = Number.parseInt(thumbMatch[2], 10);
    if (w < 320 || h < 320) return false;
  }
  return true;
}

function decodeHtmlAttr(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&#38;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseTotalByteLength(res) {
  // For 206 Partial Content (Range: bytes=0-1023), Content-Length is only 1024,
  // so read total object size from Content-Range: bytes 0-1023/244618.
  const contentRange = res.headers.get("content-range") || "";
  const rangeMatch = contentRange.match(/\/(\d+)$/);
  if (rangeMatch?.[1]) {
    return Number.parseInt(rangeMatch[1], 10);
  }
  if (res.status === 206) return NaN;
  return Number.parseInt(res.headers.get("content-length") || "", 10);
}

function parseImageDimensionsFromBuffer(buf) {
  if (!buf || buf.length < 24) return null;
  // PNG: 8-byte signature + IHDR chunk (width at 16..19, height at 20..23)
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
    return null;
  }
  // JPEG: scan SOF0/SOF1/SOF2/SOF3 markers (0xFFC0..0xFFC3)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break; // EOI / SOS
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
        return null;
      }
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  }
  return null;
}

async function validateSocialImageUrl(url, usedImageUrls = new Set(), itemContext = null) {
  if (!looksLikeUsableImageUrl(url, usedImageUrls, itemContext)) return null;
  const trimmed = url.trim();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  const baseHeaders = {
    "User-Agent": "Mozilla/5.0 (compatible; BrandBite-SocialBot/1.0)",
    Accept: "image/jpeg, image/png;q=0.9, */*;q=0.1",
  };
  try {
    // Fetch first 32KB via Range GET so we verify status, MIME, total size, AND width/height aspect ratio
    const res = await fetch(trimmed, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        ...baseHeaders,
        Range: "bytes=0-32767",
      },
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("image/jpeg") && !contentType.includes("image/png")) {
      return null;
    }
    const totalBytes = parseTotalByteLength(res);
    if (Number.isFinite(totalBytes) && (totalBytes < 5000 || totalBytes > 8_000_000)) {
      return null;
    }
    const arrayBuf = await res.arrayBuffer();
    const dims = parseImageDimensionsFromBuffer(Buffer.from(arrayBuf.slice(0, 32768)));
    if (dims) {
      if (dims.width < 320 || dims.height < 320) return null;
      const ratio = dims.width / dims.height;
      // Instagram requires aspect ratio between 4:5 (0.80) and 1.91:1 (1.91)
      if (ratio < 0.78 || ratio > 1.92) return null;
    }
    return trimmed;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function extractOgImageFromArticle(articleUrl, usedImageUrls = new Set(), itemContext = null) {
  if (!articleUrl || typeof articleUrl !== "string") return null;
  const trimmed = articleUrl.trim();
  if (!trimmed.startsWith("https://")) return null;
  // Google News RSS wrapper URLs don't expose the publisher's og:image directly
  if (/^https:\/\/news\.google\.com\//i.test(trimmed)) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(trimmed, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; BrandBite/1.0; +https://eatbrandbite.com)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 80_000);
    const candidates = [];
    for (const pattern of [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/gi,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/gi,
      /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/gi,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/gi,
    ]) {
      for (const m of html.matchAll(pattern)) {
        const raw = decodeHtmlAttr(m[1] || "").trim();
        if (raw && !candidates.includes(raw)) candidates.push(raw);
      }
    }
    for (const candidate of candidates.slice(0, 4)) {
      const valid = await validateSocialImageUrl(candidate, usedImageUrls, itemContext);
      if (valid) return valid;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function findShopifyProductImage(shopUrl, itemContext, usedImageUrls = new Set()) {
  try {
    const origin = new URL(shopUrl).origin;
    const keywords = extractProductKeywordsFromTitle(itemContext);
    if (keywords.size === 0) return null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${origin}/products.json?limit=20`, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; BrandBite/1.0; +https://eatbrandbite.com)",
          Accept: "application/json",
        },
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!Array.isArray(data?.products)) return null;
      let bestProduct = null;
      let bestHits = 0;
      for (const p of data.products) {
        const hay = `${p.title || ""} ${p.handle || ""}`.toLowerCase();
        let hits = 0;
        for (const kw of keywords) {
          if (hay.includes(kw)) hits++;
        }
        if (hits > bestHits) {
          bestHits = hits;
          bestProduct = p;
        }
      }
      if (!bestProduct || bestHits === 0) return null;
      for (const img of (bestProduct.images || []).slice(0, 3)) {
        const valid = await validateSocialImageUrl(img?.src, usedImageUrls, itemContext);
        if (valid) return valid;
      }
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Not a Shopify storefront or unreachable
  }
  return null;
}

async function recoverOfficialProductImage(item, extracted, usedImageUrls = new Set()) {
  const productKeywords = extractProductKeywordsFromTitle(item);

  // 1. Check in-body article images whose filename or alt text mentions the actual product
  if (Array.isArray(extracted?.bodyImages) && productKeywords.size > 0) {
    for (const img of extracted.bodyImages.slice(0, 8)) {
      const hay = `${img.url || ""} ${img.alt || ""}`.toLowerCase();
      let matched = false;
      for (const kw of productKeywords) {
        if (hay.includes(kw)) {
          matched = true;
          break;
        }
      }
      if (!matched) continue;
      const valid = await validateSocialImageUrl(img.url, usedImageUrls, item);
      if (valid) return valid;
    }
  }

  // 2. Check official outbound brand/shop/product links extracted from the article
  if (Array.isArray(extracted?.outboundLinks)) {
    for (const link of extracted.outboundLinks.slice(0, 4)) {
      // Shopify stores expose crisp product photography via /products.json
      if (/(?:^https:\/\/shop\.|\/products?\/|\/collections\/|myshopify\.com)/i.test(link)) {
        const shopImg = await findShopifyProductImage(link, item, usedImageUrls);
        if (shopImg) return shopImg;
      }
      const ogImg = await extractOgImageFromArticle(link, usedImageUrls, item);
      if (ogImg) return ogImg;
    }
  }

  return null;
}

async function pickValidImagesForTrend(trend, usedImageUrls = new Set()) {
  const validImages = [];
  const seen = new Set();
  const pushIfValid = (u) => {
    if (u && !seen.has(u)) {
      seen.add(u);
      validImages.push(u);
    }
  };

  // 1. Direct RSS candidate images first (validated against matched item context)
  for (const item of (trend?.matchedItems || []).slice(0, 8)) {
    if (!item?.image) continue;
    const valid = await validateSocialImageUrl(item.image, usedImageUrls, item);
    if (valid) {
      pushIfValid(valid);
      if (validImages.length >= 2) break;
    }
  }

  // 2. Fallback: scrape og:image from matched trend articles (recovers Sporked, etc.)
  if (validImages.length === 0) {
    for (const item of (trend?.matchedItems || []).slice(0, 6)) {
      const ogImg = await extractOgImageFromArticle(item?.url, usedImageUrls, item);
      if (ogImg) {
        pushIfValid(ogImg);
        if (validImages.length >= 2) break;
      }
    }
  }

  return {
    imageUrl: validImages[0] || DEFAULT_IMAGE_URL,
    backupImageUrls: validImages.slice(1),
  };
}

const RICH_FULLTEXT_SOURCE_IDS = new Set([
  "foodbeast",
  "delish",
  "thetakeout",
  "sporked",
  "impulsivebuy",
  "tastingtable",
  "eatthis",
  "chewboom",
  "dailymeal",
  "foodrepublic",
  "chowhound",
  "qsrmag",
  "allrecipes",
  "mashed",
]);

function scoreItem(item, { morningPost = null, usedImageUrls = new Set(), nowMs = Date.now() } = {}) {
  let score = 0;
  const ts = Date.parse(item.publishedAt || "");
  const ageHours = Number.isFinite(ts)
    ? Math.max(0, (nowMs - ts) / (60 * 60 * 1000))
    : 999;

  // Freshness boost
  if (ageHours <= 12) score += 35;
  else if (ageHours <= 24) score += 25;
  else if (ageHours <= 48) score += 12;

  // Content value boost
  if (item.isCrossover) score += 30;
  if (item.type === "Deal") score += 22;
  else if (item.type === "Limited-Time Offer") score += 20;
  if (isRecognizedBrand(item)) score += 15;
  // Strongly prioritize items with a unique, non-generic, unused product photo
  if (looksLikeUsableImageUrl(item.image, usedImageUrls, item)) score += 28;

  // Prefer direct full-text food publishers over paywalled/Google News redirect shells
  if (item.sourceId && RICH_FULLTEXT_SOURCE_IDS.has(item.sourceId)) {
    score += 10;
  } else if (typeof item.url === "string" && item.url.startsWith("https://news.google.com/")) {
    score -= 12;
  }
  if (typeof item.excerpt === "string" && item.excerpt.length >= 140) {
    score += 5;
  }

  // Diversity boost relative to morning post (so afternoon feels genuinely different)
  if (morningPost) {
    if (morningPost.category && item.category && item.category !== morningPost.category) {
      score += 18;
    }
    if (morningPost.type && item.type && item.type !== morningPost.type) {
      score += 12;
    }
  }

  return score;
}

function buildItemPayload(
  item,
  verifiedImageUrl = DEFAULT_IMAGE_URL,
  targetLink = null,
  extracted = null
) {
  const cleanBrand =
    item.brand && !/wire|desk/i.test(item.brand)
      ? scrubCompetitors(item.brand)
      : "New Drop";
  const cleanTitle = scrubCompetitors(item.title);
  const link =
    targetLink ||
    (item.isCrossover
      ? "https://eatbrandbite.com/crossovers"
      : isRecognizedBrand(item)
      ? `https://eatbrandbite.com/brands/${item.brandSlug}`
      : "https://eatbrandbite.com");

  const emoji = item.isCrossover
    ? "🤝"
    : item.type === "Deal"
    ? "💸"
    : item.category === "Cookies & Sweets"
    ? "🍪"
    : item.category === "Coffee & Drinks"
    ? "☕"
    : item.category === "Pizza & Italian"
    ? "🍕"
    : item.category === "Tacos & Burritos"
    ? "🌮"
    : "🍔";

  const handles = [];
  if (Array.isArray(item.crossoverBrandSlugs) && item.crossoverBrandSlugs.length > 0) {
    for (const slug of item.crossoverBrandSlugs) {
      if (BRAND_SOCIAL_HANDLES[slug] && !handles.includes(BRAND_SOCIAL_HANDLES[slug])) {
        handles.push(BRAND_SOCIAL_HANDLES[slug]);
      }
    }
  } else if (item.brandSlug && BRAND_SOCIAL_HANDLES[item.brandSlug]) {
    handles.push(BRAND_SOCIAL_HANDLES[item.brandSlug]);
  }

  const brandTag =
    cleanBrand !== "New Drop"
      ? `#${cleanBrand.replace(/[^a-zA-Z0-9]/g, "")}`
      : null;
  const tagLine = [...handles.slice(0, 2), brandTag].filter(Boolean).join(" ");
  const hook = pickHook(item, cleanTitle);

  const captionBody = tagLine
    ? `${emoji} ${cleanBrand}: ${cleanTitle}\n\n${hook}\n${tagLine}`
    : `${emoji} ${cleanBrand}: ${cleanTitle}\n\n${hook}`;

  return {
    kind: "item",
    item,
    extracted,
    itemId: item.id || null,
    emailDropId: item.emailDropId || null,
    brandSlug: item.brandSlug || null,
    crossoverBrandSlugs: Array.isArray(item.crossoverBrandSlugs)
      ? item.crossoverBrandSlugs
      : [],
    category: item.category || null,
    type: item.type || null,
    trendKey: null,
    originalSlug: null,
    captionBody,
    text: clampCaption(captionBody, link),
    imageUrl: verifiedImageUrl || DEFAULT_IMAGE_URL,
    backupImageUrls: Array.isArray(item.backupImages) ? item.backupImages : [],
    metaLabel: `${cleanBrand} — ${cleanTitle}`,
  };
}

async function pickBestItem({
  items,
  existingTexts,
  recentDailyPosts = [],
  recentPublishedTopics = [],
  usedImageUrls = new Set(),
  morningPost = null,
  requireFreshInteresting = false,
  now = new Date(),
}) {
  const nowMs = now.getTime();
  const freshCutoffMs = nowMs - AFTERNOON_FRESH_WINDOW_MS;

  const normalizedExisting = existingTexts.map((t) =>
    t.toLowerCase().replace(/[^a-z0-9]/g, "")
  );
  const postedItemIds = new Set(
    recentDailyPosts.map((p) => p.itemId).filter(Boolean)
  );
  const morningBrands = new Set();
  if (morningPost?.brandSlug) morningBrands.add(morningPost.brandSlug);
  if (Array.isArray(morningPost?.crossoverBrandSlugs)) {
    for (const s of morningPost.crossoverBrandSlugs) morningBrands.add(s);
  }

  const isAlreadyPostedOrQueued = (item, headline, link) => {
    if (item.id && postedItemIds.has(item.id)) return true;
    const normHead = headline.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 32);
    const normLink = link.toLowerCase().replace(/[^a-z0-9]/g, "");
    return normalizedExisting.some(
      (ex) =>
        (normHead && ex.includes(normHead)) ||
        (!item.isCrossover && normLink && normLink !== "httpseatbrandbitecom" && ex.includes(normLink))
    );
  };

  const eligible = [];
  let sameWeekDupesSkipped = 0;
  for (const item of items) {
    const cleanTitle = scrubCompetitors(item.title || "");
    if (!cleanTitle || cleanTitle.length < 12) continue;
    if (NON_FOOD_RETAIL_REGEX.test(cleanTitle)) continue;
    if (AMBULANCE_CHASING_REGEX.test(`${cleanTitle} ${item.excerpt || ""}`)) continue;
    // Skip DIY/homemade recipes (e.g. "Tortilla Soup Recipe" false-matching "chipotle" pepper)
    if (/\brecipes?\b/i.test(cleanTitle)) continue;

    if (requireFreshInteresting) {
      const ts = Date.parse(item.publishedAt || "");
      if (!Number.isFinite(ts) || ts < freshCutoffMs) continue;
      if (!isInterestingItem(item)) continue;
    }

    // Afternoon must differ from morning's brand(s)
    if (morningBrands.size > 0) {
      const itemBrands = getItemBrandSlugs(item);
      let overlapsMorningBrand = false;
      for (const b of itemBrands) {
        if (morningBrands.has(b)) {
          overlapsMorningBrand = true;
          break;
        }
      }
      if (overlapsMorningBrand) continue;
    }

    const link = item.isCrossover
      ? "https://eatbrandbite.com/crossovers"
      : isRecognizedBrand(item)
      ? `https://eatbrandbite.com/brands/${item.brandSlug}`
      : "https://eatbrandbite.com";

    if (isAlreadyPostedOrQueued(item, cleanTitle, link)) continue;

    // 7-day same-week semantic topic deduplication across ALL BrandBite Originals & daily posts
    const dupeCheck = checkSameWeekTopicDuplicate(
      { ...item, title: cleanTitle },
      recentPublishedTopics
    );
    if (dupeCheck.isDuplicate) {
      sameWeekDupesSkipped++;
      continue;
    }

    eligible.push({
      item,
      score: scoreItem(item, { morningPost, usedImageUrls, nowMs }),
    });
  }

  if (sameWeekDupesSkipped > 0) {
    console.log(
      `🛡️  7-day topic dedupe skipped ${sameWeekDupesSkipped} candidate(s) overlapping stories published within the last week.`
    );
  }

  eligible.sort((a, b) => b.score - a.score);
  if (eligible.length === 0) return null;

  // Pass 1: Prefer the highest-ranked candidate whose direct RSS JPEG/PNG product photo validates
  // (excluding generic brand-only filenames & stale recycled stock uploads)
  // AND whose source article yields rich readable body text.
  let firstPhotoFallback = null;
  let fullTextChecks = 0;
  for (const entry of eligible.slice(0, 25)) {
    const verifiedImg = await validateSocialImageUrl(entry.item.image, usedImageUrls, entry.item);
    if (!verifiedImg) continue;
    if (entry.item.preExtracted?.hasRichBody) {
      return buildItemPayload(entry.item, verifiedImg, null, entry.item.preExtracted);
    }
    if (fullTextChecks < 8) {
      fullTextChecks++;
      const extracted = await fetchFullArticleText(entry.item.url);
      if (extracted?.hasRichBody) {
        return buildItemPayload(entry.item, verifiedImg, null, extracted);
      }
      if (!firstPhotoFallback) {
        firstPhotoFallback = { item: entry.item, verifiedImg, extracted };
      }
    } else {
      if (!firstPhotoFallback) {
        firstPhotoFallback = { item: entry.item, verifiedImg, extracted: null };
      }
      break;
    }
  }

  if (firstPhotoFallback) {
    return buildItemPayload(
      firstPhotoFallback.item,
      firstPhotoFallback.verifiedImg,
      null,
      firstPhotoFallback.extracted
    );
  }

  // Pass 2: For top candidates whose RSS image was missing or rejected as generic/recycled,
  // try recovering a real product photo from og:image, product-matching body images, or official brand/shop links.
  for (const entry of eligible.slice(0, 10)) {
    const extracted = entry.item.preExtracted || (await fetchFullArticleText(entry.item.url));
    const ogImg = await extractOgImageFromArticle(entry.item.url, usedImageUrls, entry.item);
    const recoveredImg =
      ogImg || (await recoverOfficialProductImage(entry.item, extracted, usedImageUrls));
    if (recoveredImg) {
      return buildItemPayload(entry.item, recoveredImg, null, extracted);
    }
  }

  // Never fall back to the BrandBite avatar logo when no candidate has a verified product photo
  console.warn("⚠️  No eligible candidate had a verified product photo — skipping automated post.");
  return null;
}

function evaluateAfternoonInterest(items, now = new Date(), recentPublishedTopics = []) {
  const cutoffMs = now.getTime() - AFTERNOON_FRESH_WINDOW_MS;
  const freshFoodItems = items.filter((item) => {
    const titleAndExcerpt = `${item.title || ""} ${item.excerpt || ""}`;
    if (NON_FOOD_RETAIL_REGEX.test(item.title || "")) return false;
    if (AMBULANCE_CHASING_REGEX.test(titleAndExcerpt)) return false;
    const ts = Date.parse(item.publishedAt || "");
    if (!Number.isFinite(ts) || ts < cutoffMs) return false;
    if (
      recentPublishedTopics.length > 0 &&
      checkSameWeekTopicDuplicate(item, recentPublishedTopics).isDuplicate
    ) {
      return false;
    }
    return true;
  });

  const freshNotable = freshFoodItems.filter((item) => isInterestingItem(item));
  const distinctNotableBrands = new Set(
    freshNotable.map((i) => i.brandSlug).filter(Boolean)
  );
  const freshCrossovers = freshNotable.filter((i) => i.isCrossover);

  // High-signal afternoon bar:
  // Either >= 3 fresh food items today with >= 2 distinct notable brand drops (LTO/Deal/Crossover),
  // OR >= 2 fresh food items today including a fresh Brand Crossover.
  const qualified =
    (freshFoodItems.length >= 3 && distinctNotableBrands.size >= 2) ||
    (freshFoodItems.length >= 2 && freshCrossovers.length >= 1);

  return {
    qualified,
    freshFoodCount: freshFoodItems.length,
    notableBrandCount: distinctNotableBrands.size,
    freshCrossoverCount: freshCrossovers.length,
  };
}

async function readHistory() {
  try {
    const raw = JSON.parse(await fs.readFile(HISTORY_PATH, "utf8"));
    return {
      firedAlerts: Array.isArray(raw.firedAlerts) ? raw.firedAlerts : [],
      dailyPosts: Array.isArray(raw.dailyPosts) ? raw.dailyPosts : [],
      publishedBySlug:
        raw.publishedBySlug && typeof raw.publishedBySlug === "object" && !Array.isArray(raw.publishedBySlug)
          ? raw.publishedBySlug
          : {},
    };
  } catch {
    return { firedAlerts: [], dailyPosts: [], publishedBySlug: {} };
  }
}

async function writeHistory(history) {
  const slugEntries = Object.entries(history.publishedBySlug || {}).slice(-150);
  const payload = {
    firedAlerts: (history.firedAlerts || []).slice(0, 100),
    dailyPosts: (history.dailyPosts || []).slice(0, 120),
    publishedBySlug: Object.fromEntries(slugEntries),
  };
  await fs.writeFile(
    HISTORY_PATH,
    JSON.stringify(payload, null, 2) + "\n",
    "utf8"
  );
}

function extractArticleSlugFromPayload(postPayload) {
  if (postPayload?.originalSlug) return postPayload.originalSlug;
  const hay = `${postPayload?.text || ""} ${postPayload?.threadsText || ""}`;
  const m = hay.match(/eatbrandbite\.com\/reviews\/([a-z0-9-]+)/i);
  return m?.[1] || null;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const now = new Date();
  const preparedData = opts.publishPrepared
    ? JSON.parse(await fs.readFile(opts.publishPrepared, "utf8"))
    : null;
  const todayEt = preparedData?.todayEt || todayEasternDate(now);
  const slot = preparedData?.slot || resolveSlot(opts.slot, now);

  const feed = JSON.parse(await fs.readFile(FEED_PATH, "utf8"));
  const feedItems = feed.items || [];
  const history = await readHistory();
  const scheduledPosts = history.dailyPosts.filter(
    (p) => p.kind !== "custom" && p.slot !== "manual"
  );
  const todaysPosts = scheduledPosts.filter((p) => p.date === todayEt);
  const morningPost = todaysPosts.find((p) => p.slot === "morning") || todaysPosts[0] || null;

  console.log(
    `🗓️  BrandBite Social Scheduler — Date (ET): ${todayEt} | Slot: ${slot} | Scheduled posted today: ${todaysPosts.length}/${MAX_POSTS_PER_DAY}`
  );

  const isManualOverride = Boolean(
    opts.text ||
      opts.threadsText ||
      opts.instagramText ||
      opts.now ||
      preparedData?.postPayload?.kind === "custom"
  );

  // Automated slot & daily cap guard (skipped only for explicit --text / --now / custom prepared overrides)
  if (!isManualOverride && !opts.dryRun) {
    if (todaysPosts.some((p) => p.slot === slot)) {
      console.log(
        `⏭️  ${slot} post already published today (${todayEt}). Skipping redundant trigger.`
      );
      return;
    }
    if (todaysPosts.length >= MAX_POSTS_PER_DAY) {
      console.log(
        `⏭️  Daily cap of ${MAX_POSTS_PER_DAY} scheduled posts already reached for ${todayEt}. Skipping.`
      );
      return;
    }
  }

  // Short-window local ledger idempotency guard (3 hours) so dual Cloudflare + GitHub triggers
  // firing within minutes of each other never double-post the same scheduled slot.
  // Out-of-band manual/custom posts are excluded so they never disrupt the normal 3x/day schedule.
  if (!isManualOverride && !opts.dryRun) {
    const threeHoursAgo = Date.now() - 3 * 60 * 60 * 1000;
    const recentLocalHit = scheduledPosts.find((p) => {
      const ts = Date.parse(p.postedAt || "");
      return Number.isFinite(ts) && ts >= threeHoursAgo;
    });
    if (recentLocalHit) {
      console.log(
        `⏭️  A scheduled BrandBite post was already published within the last 3 hours (${recentLocalHit.postedAt}). Skipping redundant cron trigger.`
      );
      return;
    }
  }

  const creds = await loadDirectCredentials();
  const requestedChannels =
    Array.isArray(preparedData?.channels) && preparedData.channels.length > 0
      ? preparedData.channels
      : Array.isArray(opts.channels) && opts.channels.length > 0
      ? opts.channels
      : null;
  const targetServices = requestedChannels || ["instagram", "threads", "bluesky"];
  const directServices = new Set(
    targetServices.filter((svc) => Boolean(creds[svc]))
  );
  const needsBuffer = targetServices.some(
    (svc) => !directServices.has(svc)
  );

  // 1. Discover Buffer channels ONLY if any platform lacks direct API credentials
  let apiKey = creds.bufferApiKey;
  let bufferChannels = [];
  let existingPosts = [];
  let recentPosts = [];

  if (needsBuffer && apiKey) {
    try {
      const orgData = await bufferGraphQL(
        apiKey,
        `query { account { organizations { id name } } }`
      );
      const orgId = orgData?.account?.organizations?.[0]?.id;
      if (orgId) {
        const chanData = await bufferGraphQL(
          apiKey,
          `query ($orgId: OrganizationId!) {
            channels(input: { organizationId: $orgId }) {
              id
              name
              service
              displayName
            }
          }`,
          { orgId }
        );
        bufferChannels = (chanData?.channels || []).filter(
          (c) =>
            targetServices.includes(c.service) &&
            !directServices.has(c.service)
        );

        const postsData = await bufferGraphQL(
          apiKey,
          `query ($orgId: OrganizationId!) {
            scheduled: posts(first: 30, input: { organizationId: $orgId, filter: { status: [scheduled] } }) {
              edges {
                node {
                  id
                  channelId
                  text
                  createdAt
                }
              }
            }
            sent: posts(first: 15, input: { organizationId: $orgId, filter: { status: [sent] } }) {
              edges {
                node {
                  id
                  channelId
                  text
                  createdAt
                }
              }
            }
          }`,
          { orgId }
        );
        existingPosts = (postsData?.scheduled?.edges || []).map((e) => e.node);
        recentPosts = [
          ...existingPosts,
          ...(postsData?.sent?.edges || []).map((e) => e.node),
        ];
      }
    } catch (err) {
      console.warn("Note: Buffer fallback discovery failed:", err.message);
    }
  }

  const channels = [
    ...(creds.instagram && targetServices.includes("instagram")
      ? [{ id: creds.instagram.userId, name: "@eat.brand.bite", service: "instagram", mode: "direct" }]
      : []),
    ...(creds.threads && targetServices.includes("threads")
      ? [{ id: creds.threads.userId, name: "@eat.brand.bite", service: "threads", mode: "direct" }]
      : []),
    ...(creds.bluesky && targetServices.includes("bluesky")
      ? [{ id: creds.bluesky.identifier, name: creds.bluesky.identifier, service: "bluesky", mode: "direct" }]
      : []),
    ...bufferChannels.map((c) => ({ ...c, mode: "buffer" })),
  ];

  if (channels.length === 0) {
    throw new Error(
      "No social channels configured. Set direct API secrets (IG_*, THREADS_*, BSKY_*) or BUFFER_API_KEY."
    );
  }

  if (!isManualOverride && !opts.dryRun && recentPosts.length > 0) {
    const threeHoursAgo = Date.now() - 3 * 60 * 60 * 1000;
    const recentHit = recentPosts.find((p) => {
      const ts = Date.parse(p.createdAt || "");
      return Number.isFinite(ts) && ts >= threeHoursAgo;
    });
    if (recentHit) {
      console.log(
        `⏭️  A BrandBite post was already queued/sent via Buffer within the last 3 hours (${recentHit.createdAt}). Skipping redundant cron trigger.`
      );
      return;
    }
  }

  const queueCountByChannel = new Map();
  for (const p of existingPosts) {
    queueCountByChannel.set(
      p.channelId,
      (queueCountByChannel.get(p.channelId) || 0) + 1
    );
  }

  const dedupeTexts = recentPosts.map((p) => p.text || "").filter(Boolean);
  const excludeTrendKeys = new Set(
    todaysPosts.map((p) => p.trendKey).filter(Boolean)
  );
  const usedImageUrls = new Set(
    history.dailyPosts
      .slice(0, 80)
      .map((p) => p.imageUrl)
      .filter((u) => u && u !== DEFAULT_IMAGE_URL)
  );

  // 3. Determine post content (prepared handoff OR custom override OR site-first Original + social)
  let postPayload = null;
  let detectedTrend = null;
  let originalArticle = null;

  if (preparedData) {
    postPayload = preparedData.postPayload;
    detectedTrend = preparedData.detectedTrend || null;
  } else if (opts.text || opts.threadsText || opts.instagramText) {
    const carouselImages = Array.from(
      new Set([opts.image, ...(opts.images || [])].filter(Boolean))
    );
    const baseText = opts.text || opts.threadsText || opts.instagramText || "";
    postPayload = {
      kind: "custom",
      itemId: null,
      brandSlug: null,
      crossoverBrandSlugs: [],
      category: null,
      type: null,
      trendKey: null,
      originalSlug: null,
      text: scrubCompetitors(baseText),
      ...(opts.threadsText ? { threadsText: scrubCompetitors(opts.threadsText) } : {}),
      ...(opts.instagramText
        ? { instagramText: scrubCompetitors(opts.instagramText) }
        : {}),
      imageUrl: carouselImages[0] || DEFAULT_IMAGE_URL,
      ...(carouselImages.length >= 2 ? { carouselImages } : {}),
      metaLabel: "Custom CLI Post",
    };
  } else {
    const brandDomains = await loadBrandDomains();
    const dropEmailItems = await loadActionableDropEmailItems({
      brandDomains,
      now,
      limit: 25,
    });
    if (dropEmailItems.length > 0) {
      feedItems.unshift(...dropEmailItems);
      console.log(
        `📬 Loaded ${dropEmailItems.length} actionable brand-direct email drop(s) with verified images into candidate pool.`
      );
    }
    const recentPublishedTopics = await loadRecentPublishedTopics({ now });
    console.log(
      `🛡️  Loaded ${recentPublishedTopics.length} published topic record(s) from the last 7 days for same-week deduplication.`
    );

    // Check for an eligible special day / food holiday / heavy deal wave / category blitz
    // while excluding items whose topics were already covered in the last 7 days
    detectedTrend = pickEligibleTrend(
      feedItems,
      history.firedAlerts,
      excludeTrendKeys,
      now,
      {
        isItemCovered: (item) =>
          checkSameWeekTopicDuplicate(item, recentPublishedTopics).isDuplicate,
      }
    );

    if (slot === "morning") {
      let useTrend = Boolean(detectedTrend);
      let trendImages = null;
      if (useTrend) {
        trendImages = await pickValidImagesForTrend(detectedTrend, usedImageUrls);
        if (
          trendImages.imageUrl === DEFAULT_IMAGE_URL &&
          detectedTrend.trendType !== "holiday"
        ) {
          console.log(
            `⚠️  Trend "${detectedTrend.label}" has no unique verified food photo; falling back to top photo-backed item.`
          );
          useTrend = false;
        }
      }

      if (useTrend) {
        console.log(
          `🚨 Morning special-day / trend match: ${detectedTrend.label} (${detectedTrend.trendKey})`
        );
        const trendImageUrl = trendImages.imageUrl;
        originalArticle = await buildOriginalFromTrend(detectedTrend, {
          imageUrl: trendImageUrl,
          todayEt,
          brandDomains,
        });
        const originalUrl = `${SITE_URL}/reviews/${originalArticle.slug}`;
        const trendBody = detectedTrend.caption.replace(/https?:\/\/\S+/gi, "").trim();
        const rich = buildRichPlatformCaptions({
          article: originalArticle,
          trend: detectedTrend,
          url: originalUrl,
          fallbackBody: trendBody,
        });
        postPayload = {
          kind: "trend",
          itemId: null,
          brandSlug: originalArticle.brandSlug,
          crossoverBrandSlugs: detectedTrend.brandSlugs || [],
          category: originalArticle.category,
          type: "Trend",
          trendKey: detectedTrend.trendKey,
          originalSlug: originalArticle.slug,
          text: rich.text,
          threadsText: rich.threadsText,
          instagramText: rich.instagramText,
          linkDescription: rich.linkDescription,
          imageUrl: trendImageUrl,
          backupImageUrls: trendImages.backupImageUrls || [],
          metaLabel: `Special Day / Trend — ${detectedTrend.label}`,
        };
      } else {
        const picked = await pickBestItem({
          items: feedItems,
          existingTexts: dedupeTexts,
          recentDailyPosts: history.dailyPosts.slice(0, 30),
          recentPublishedTopics,
          usedImageUrls,
          morningPost: null,
          requireFreshInteresting: false,
          now,
        });
        if (picked?.item) {
          originalArticle = await buildOriginalFromItem(picked.item, {
            imageUrl: picked.imageUrl,
            todayEt,
            brandDomains,
            preExtracted: picked.extracted || null,
          });
          const originalUrl = `${SITE_URL}/reviews/${originalArticle.slug}`;
          const rich = buildRichPlatformCaptions({
            article: originalArticle,
            item: picked.item,
            url: originalUrl,
            fallbackBody: picked.captionBody,
          });
          postPayload = {
            ...picked,
            item: undefined,
            extracted: undefined,
            originalSlug: originalArticle.slug,
            text: rich.text,
            threadsText: rich.threadsText,
            instagramText: rich.instagramText,
            linkDescription: rich.linkDescription,
          };
        }
      }
    } else {
      // Afternoon slot: ONLY post if there's enough interesting content today AND it differs from morning
      let useAfternoonTrend = Boolean(detectedTrend && morningPost?.kind !== "trend");
      let afternoonTrendImages = null;
      if (useAfternoonTrend) {
        afternoonTrendImages = await pickValidImagesForTrend(detectedTrend, usedImageUrls);
        if (
          afternoonTrendImages.imageUrl === DEFAULT_IMAGE_URL &&
          detectedTrend.trendType !== "holiday"
        ) {
          console.log(
            `⚠️  Afternoon trend "${detectedTrend.label}" has no unique verified food photo; falling back to top photo-backed item.`
          );
          useAfternoonTrend = false;
        }
      }

      if (useAfternoonTrend) {
        console.log(
          `🚨 Afternoon newly-emerged special-day / trend match: ${detectedTrend.label} (${detectedTrend.trendKey})`
        );
        const trendImageUrl = afternoonTrendImages.imageUrl;
        originalArticle = await buildOriginalFromTrend(detectedTrend, {
          imageUrl: trendImageUrl,
          todayEt,
          brandDomains,
        });
        const originalUrl = `${SITE_URL}/reviews/${originalArticle.slug}`;
        const trendBody = detectedTrend.caption.replace(/https?:\/\/\S+/gi, "").trim();
        const rich = buildRichPlatformCaptions({
          article: originalArticle,
          trend: detectedTrend,
          url: originalUrl,
          fallbackBody: trendBody,
        });
        postPayload = {
          kind: "trend",
          itemId: null,
          brandSlug: originalArticle.brandSlug,
          crossoverBrandSlugs: detectedTrend.brandSlugs || [],
          category: originalArticle.category,
          type: "Trend",
          trendKey: detectedTrend.trendKey,
          originalSlug: originalArticle.slug,
          text: rich.text,
          threadsText: rich.threadsText,
          instagramText: rich.instagramText,
          linkDescription: rich.linkDescription,
          imageUrl: trendImageUrl,
          backupImageUrls: afternoonTrendImages.backupImageUrls || [],
          metaLabel: `Special Day / Trend — ${detectedTrend.label}`,
        };
      } else {
        const interest = evaluateAfternoonInterest(feedItems, now, recentPublishedTopics);
        if (!interest.qualified) {
          console.log(
            `⏭️  Skipping afternoon post: not enough fresh interesting content today (freshFood=${interest.freshFoodCount}, notableBrands=${interest.notableBrandCount}, freshCrossovers=${interest.freshCrossoverCount}).`
          );
          return;
        }

        const picked = await pickBestItem({
          items: feedItems,
          existingTexts: dedupeTexts,
          recentDailyPosts: history.dailyPosts.slice(0, 30),
          recentPublishedTopics,
          usedImageUrls,
          morningPost,
          requireFreshInteresting: true,
          now,
        });

        if (!picked?.item) {
          console.log(
            `⏭️  Skipping afternoon post: no fresh, distinct high-interest drop differs from today's morning post (${morningPost?.label || "none"}).`
          );
          return;
        }

        originalArticle = await buildOriginalFromItem(picked.item, {
          imageUrl: picked.imageUrl,
          todayEt,
          brandDomains,
          preExtracted: picked.extracted || null,
        });
        const originalUrl = `${SITE_URL}/reviews/${originalArticle.slug}`;
        const rich = buildRichPlatformCaptions({
          article: originalArticle,
          item: picked.item,
          url: originalUrl,
          fallbackBody: picked.captionBody,
        });
        postPayload = {
          ...picked,
          item: undefined,
          extracted: undefined,
          originalSlug: originalArticle.slug,
          text: rich.text,
          threadsText: rich.threadsText,
          instagramText: rich.instagramText,
          linkDescription: rich.linkDescription,
        };
      }
    }
  }

  if (!postPayload) {
    console.log("No fresh unqueued items found in live-feed.json. Skipping.");
    return;
  }

  if (originalArticle) {
    console.log(
      `\n📝 BrandBite Original [${originalArticle.type}]: ${originalArticle.title}\n   URL: ${SITE_URL}/reviews/${originalArticle.slug}`
    );
  }
  console.log(
    `\n🦋 Target Post [${slot.toUpperCase()}] — Bluesky (${postPayload.metaLabel}):\n---\n${getChannelText(postPayload, "bluesky")}\n---`
  );
  console.log(
    `\n🧵 Target Post [${slot.toUpperCase()}] — Threads (${postPayload.metaLabel}):\n---\n${getChannelText(postPayload, "threads")}\n---`
  );
  console.log(
    `\n📸 Target Post [${slot.toUpperCase()}] — Instagram (URL-free):\n---\n${getChannelText(postPayload, "instagram")}\n---`
  );
  console.log(`🖼️  Image: ${postPayload.imageUrl}`);
  console.log(
    `📡 Channels: ${channels
      .map((c) => `${c.service}(${c.name}, via=${c.mode})`)
      .join(", ")}`
  );

  if (opts.dryRun) {
    console.log("\n✅ Dry run complete — no Original written and no social posts published.");
    return;
  }

  // Always publish the Original to the site BEFORE posting to social media
  if (originalArticle) {
    await saveAutoOriginal(originalArticle);
  }

  // In --prepare-only mode, write handoff JSON so CI can deploy the Original live before Buffer posts
  if (opts.prepareOnly) {
    const handoff = {
      slot,
      todayEt,
      ...(requestedChannels ? { channels: requestedChannels } : {}),
      ...(opts.replaceBluesky ? { replaceBluesky: opts.replaceBluesky } : {}),
      ...(opts.replaceThreads ? { replaceThreads: opts.replaceThreads } : {}),
      ...(opts.noReplace ? { noReplace: true } : {}),
      originalUrl: originalArticle
        ? `${SITE_URL}/reviews/${originalArticle.slug}`
        : SITE_URL,
      postPayload,
      detectedTrend: detectedTrend
        ? { trendKey: detectedTrend.trendKey, label: detectedTrend.label }
        : null,
    };
    await fs.writeFile(
      opts.prepareOnly,
      JSON.stringify(handoff, null, 2) + "\n",
      "utf8"
    );
    console.log(`📦 Prepared site-first handoff at ${opts.prepareOnly}.`);
    return;
  }

  // 4. Publish across each eligible channel (Direct APIs first, Buffer fallback only if needed)
  const createMutation = `
    mutation CreateBrandBitePost($input: CreatePostInput!) {
      createPost(input: $input) {
        ... on PostActionSuccess {
          post {
            id
            dueAt
          }
        }
        ... on MutationError {
          message
        }
      }
    }
  `;

  const imageAttempts = Array.from(
    new Set(
      [
        postPayload.imageUrl,
        ...(Array.isArray(postPayload.backupImageUrls) ? postPayload.backupImageUrls : []),
      ].filter((u) => Boolean(u) && u !== DEFAULT_IMAGE_URL)
    )
  );
  const targetUrl =
    preparedData?.originalUrl ||
    (postPayload.originalSlug ? `${SITE_URL}/reviews/${postPayload.originalSlug}` : null);
  const threadsTopicTag = pickThreadsTopicTag(postPayload.category, postPayload.type);

  const articleSlug = extractArticleSlugFromPayload(postPayload);
  const priorBySlug = articleSlug ? history.publishedBySlug?.[articleSlug] || null : null;
  const skipAutoReplace = Boolean(opts.noReplace || preparedData?.noReplace);
  const replaceTargets = {
    bluesky:
      opts.replaceBluesky ||
      preparedData?.replaceBluesky ||
      (!skipAutoReplace ? priorBySlug?.bluesky : null) ||
      null,
    threads:
      opts.replaceThreads ||
      preparedData?.replaceThreads ||
      (!skipAutoReplace ? priorBySlug?.threads : null) ||
      null,
    instagram: !skipAutoReplace ? priorBySlug?.instagram || null : null,
  };

  let queuedCount = 0;
  const publishedIds = {};
  for (const ch of channels) {
    const channelText = getChannelText(postPayload, ch.service);

    if (ch.mode === "direct") {
      let result = { ok: false, error: "Unsupported direct service" };
      if (ch.service === "instagram") {
        const verifiedUserTags = resolveVerifiedInstagramUserTags({
          brandSlug: postPayload.brandSlug,
          crossoverBrandSlugs: postPayload.crossoverBrandSlugs,
          caption: channelText,
        });
        if (verifiedUserTags.length > 0) {
          console.log(
            `🏷️  Tagging verified Instagram brand account(s) on photo: ${verifiedUserTags.map((u) => `@${u}`).join(", ")}`
          );
        }
        result = await publishToInstagramDirect({
          userId: creds.instagram.userId,
          accessToken: creds.instagram.accessToken,
          caption: channelText,
          imageAttempts,
          carouselImages: Array.isArray(postPayload.carouselImages)
            ? postPayload.carouselImages
            : [],
          userTags: verifiedUserTags,
        });
        const wantStory =
          process.argv.includes("--ig-story") ||
          process.env.IG_ALSO_POST_STORY === "true";
        if (result.ok && wantStory && imageAttempts.length > 0) {
          const storyRes = await publishToInstagramStoryDirect({
            userId: creds.instagram.userId,
            accessToken: creds.instagram.accessToken,
            mediaUrl: imageAttempts[0],
            mediaType: "IMAGE",
          });
          if (storyRes?.ok) {
            console.log(`📖 Cross-posted to Instagram Story (id=${storyRes.id})`);
          } else {
            console.log(
              `⚠️  Instagram Story cross-post skipped/failed: ${storyRes?.error || "unknown"}`
            );
          }
        }
      } else if (ch.service === "threads") {
        result = await publishToThreadsDirect({
          userId: creds.threads.userId,
          accessToken: creds.threads.accessToken,
          text: channelText,
          imageAttempts,
          topicTag: threadsTopicTag,
        });
      } else if (ch.service === "bluesky") {
        result = await publishToBlueskyDirect({
          identifier: creds.bluesky.identifier,
          appPassword: creds.bluesky.appPassword,
          text: channelText,
          imageAttempts,
          linkUrl: targetUrl ? appendSocialUtm(targetUrl, "bluesky") : null,
          linkTitle: postPayload.metaLabel || "BrandBite",
          linkDescription:
            postPayload.linkDescription ||
            "Live fast-food menu drops, deals, and packaged snack news on BrandBite.",
          imageAlt: postPayload.metaLabel || "BrandBite food news photo",
        });
      }

      if (result.ok) {
        queuedCount++;
        publishedIds[ch.service] = result.id;
        const carouselNote = result.carouselCount
          ? ` (${result.carouselCount}-image carousel)`
          : "";
        console.log(
          `✅ Published directly on ${ch.service} (${ch.name})${carouselNote} -> id=${result.id}`
        );

        // Automatically delete prior post on the same channel when publishing an update
        if (
          ch.service === "bluesky" &&
          replaceTargets.bluesky &&
          replaceTargets.bluesky !== result.id
        ) {
          const del = await deleteBlueskyPostDirect({
            identifier: creds.bluesky.identifier,
            appPassword: creds.bluesky.appPassword,
            uriOrRkey: replaceTargets.bluesky,
          });
          console.log(
            del.ok
              ? `🗑️  Auto-deleted previous Bluesky post -> ${del.id}`
              : `⚠️  Could not auto-delete previous Bluesky post (${replaceTargets.bluesky}): ${del.error}`
          );
        } else if (
          ch.service === "threads" &&
          replaceTargets.threads &&
          replaceTargets.threads !== result.id
        ) {
          const del = await deleteThreadsPostDirect({
            accessToken: creds.threads.accessToken,
            postId: replaceTargets.threads,
          });
          console.log(
            del.ok
              ? `🗑️  Auto-deleted previous Threads post -> id=${del.id}`
              : `⚠️  Threads API could not auto-delete previous post (${replaceTargets.threads}): ${del.error} (delete manually in-app)`
          );
        } else if (
          ch.service === "instagram" &&
          replaceTargets.instagram &&
          replaceTargets.instagram !== result.id
        ) {
          console.log(
            `ℹ️  Replaced previous Instagram post (id=${replaceTargets.instagram}) — delete old IG post manually in-app (Meta API does not support IG delete).`
          );
        }
      } else {
        console.error(
          `❌ Direct publish failed on ${ch.service} (${ch.name}): ${result.error}`
        );
      }
      continue;
    }

    // Optional Buffer fallback (only used for channels without direct credentials)
    const currentCount = queueCountByChannel.get(ch.id) || 0;
    if (currentCount >= MAX_QUEUED_PER_CHANNEL) {
      console.log(
        `⏭️  Skipping ${ch.service} (${ch.name}): already has ${currentCount} posts queued.`
      );
      continue;
    }

    const buildInput = (imgUrl) => ({
      channelId: ch.id,
      text: channelText,
      schedulingType: "automatic",
      mode: "shareNow",
      needsApproval: false,
      assets: [{ image: { url: imgUrl } }],
      ...(ch.service === "instagram"
        ? {
            metadata: {
              instagram: {
                type: "post",
                shouldShareToFeed: true,
              },
            },
          }
        : {}),
    });

    let outcome = null;
    for (let i = 0; i < imageAttempts.length; i++) {
      const attemptUrl = imageAttempts[i];
      const res = await bufferGraphQL(apiKey, createMutation, {
        input: buildInput(attemptUrl),
      });
      outcome = res?.createPost;
      if (outcome?.post?.id) break;
      if (i + 1 < imageAttempts.length) {
        console.warn(
          `⚠️  ${ch.service} rejected image (${outcome?.message || "unknown error"}); retrying with next image candidate...`
        );
      }
    }

    if (outcome?.post?.id) {
      queuedCount++;
      console.log(
        `✅ Queued via Buffer on ${ch.service} (${ch.name}) -> id=${outcome.post.id} dueAt=${outcome.post.dueAt || "now"}`
      );
    } else {
      console.error(
        `❌ Failed via Buffer on ${ch.service} (${ch.name}): ${outcome?.message || JSON.stringify(outcome)}`
      );
    }
  }

  // 5. Persist ledger so afternoon runs know exactly what morning posted & updates know prior post IDs
  let historyDirty = false;
  if (queuedCount > 0 && articleSlug && Object.keys(publishedIds).length > 0) {
    history.publishedBySlug = history.publishedBySlug || {};
    history.publishedBySlug[articleSlug] = {
      ...(history.publishedBySlug[articleSlug] || {}),
      ...publishedIds,
      postedAt: now.toISOString(),
    };
    historyDirty = true;
  }
  if (queuedCount > 0 && !opts.text && postPayload.kind !== "custom") {
    if (postPayload.kind === "trend" && detectedTrend) {
      history.firedAlerts.unshift({
        date: todayEt,
        trendKey: detectedTrend.trendKey,
        label: detectedTrend.label,
        firedAt: now.toISOString(),
      });
    }
    history.dailyPosts.unshift({
      date: todayEt,
      slot,
      kind: postPayload.kind,
      itemId: postPayload.itemId,
      brandSlug: postPayload.brandSlug,
      crossoverBrandSlugs: postPayload.crossoverBrandSlugs,
      category: postPayload.category,
      type: postPayload.type,
      trendKey: postPayload.trendKey,
      originalSlug: postPayload.originalSlug || articleSlug || null,
      imageUrl: postPayload.imageUrl,
      label: postPayload.metaLabel,
      ...(Object.keys(publishedIds).length > 0 ? { publishedIds } : {}),
      postedAt: now.toISOString(),
    });
    historyDirty = true;
    if (postPayload.emailDropId) {
      const marked = await markDropEmailsProcessed([postPayload.emailDropId]).catch(() => false);
      console.log(
        marked
          ? `📬 Marked brand-direct email ${postPayload.emailDropId} as processed in D1.`
          : `⚠️  Could not mark brand-direct email ${postPayload.emailDropId} as processed.`
      );
    }
  }
  if (historyDirty) {
    await writeHistory(history);
    console.log("📒 Updated social posting ledger in src/data/trend-alerts-history.json.");
  }
}

main().catch((err) => {
  console.error("❌ Buffer automation error:", err.message);
  process.exit(1);
});
