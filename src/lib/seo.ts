import type { Article, BrandInfo } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import type { WeeklySpecial } from "@/data/weekly-specials";

const MONTH_ABBR = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const BOILERPLATE_PREFIX_RE =
  /^(?:this story was originally published on [^.]+\.\s*)?(?:to receive daily news and insights,\s*subscribe to [^.]+\.\s*)?/i;

export function formatMonthYear(dateInput?: string | number | Date | null): string {
  const parsed =
    dateInput instanceof Date
      ? dateInput
      : dateInput
      ? new Date(dateInput)
      : new Date();
  const d = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  return `${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const TRAILING_STOPWORD_RE =
  /\s+(?:a|an|and|are|as|at|by|for|from|in|into|is|of|on|or|the|to|with|&)$/i;

const LEADING_VERB_FRAGMENT_RE =
  /^(?:is|are|was|were|has|have|had|will|can|may|might|could|would|should|just|now|finally|officially|reportedly|quietly|secretly|announces?|launches?|brings?|introduces?|unveils?|debuts?|rolls?\s+out|drops?|adds?|offers?|tests?|revives?|teases?|releases?|confirms?|reveals?|plans?|gets?|gives?|makes?|takes?|wants?|goes?|serves?)\b/i;

const NON_MENU_SEO_HOOK_RE =
  /\b(?:hiring|jobs?|opens?\s+(?:new|doors)|new\s+location|store\s+opening|franchisee|acquire|acquisition|lawsuit|sued|earnings|revenue|quarter|ceo|cfo|stock|shares|footwear|sneakers?|canvas\s+vamps|clothing|apparel|boycott|recall|bankrupt)\b/i;

export function clampAtWord(text: string, maxLen: number, ellipsis = false): string {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  const budget = ellipsis ? Math.max(10, maxLen - 1) : maxLen;
  const slice = cleaned.slice(0, budget);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace >= Math.floor(budget * 0.55) ? slice.slice(0, lastSpace) : slice;
  let trimmed = cut.replace(/[\s,;:–—-]+$/g, "").trim();
  if (!ellipsis) {
    // Prevent awkward SERP title cutoffs like "hiring starts for", "Fast-Food &", or dangling opening quotes
    let prev = "";
    while (trimmed !== prev && trimmed.length > 10) {
      prev = trimmed;
      trimmed = trimmed
        .replace(TRAILING_STOPWORD_RE, "")
        .replace(/[\s,;:–—"'‘“(-]+$/g, "")
        .trim();
    }
    // Strip an unmatched opening quote if truncation cut off the closing quote
    const singleOpens = (trimmed.match(/‘/g) || []).length;
    const singleCloses = (trimmed.match(/’/g) || []).length;
    if (singleOpens > singleCloses) {
      trimmed = trimmed.replace(/\s*‘[^’]*$/, "").trim();
    }
    const doubleOpens = (trimmed.match(/“/g) || []).length;
    const doubleCloses = (trimmed.match(/”/g) || []).length;
    if (doubleOpens > doubleCloses) {
      trimmed = trimmed.replace(/\s*“[^”]*$/, "").trim();
    }
    if ((trimmed.match(/"/g) || []).length % 2 === 1) {
      trimmed = trimmed.replace(/\s*"[^"]*$/, "").trim();
    }
    trimmed = trimmed.replace(TRAILING_STOPWORD_RE, "").replace(/[\s,;:–—-]+$/g, "").trim();
  }
  return ellipsis ? `${trimmed}…` : trimmed;
}

export function sanitizeMetaText(raw: string): string {
  return String(raw || "")
    .replace(BOILERPLATE_PREFIX_RE, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Builds a clean, non-truncated SERP `<title>` for an article:
 * - Preserves rating badge for real first-hand taste-test reviews (`8.5/10 Review`)
 * - Drops robotic `(News)` / `(Limited-Time Offer)` / `(Deal)` suffixes
 * - Prefers explicit concise `seoTitle` when present
 */
export function buildArticleSeoTitle(article: Article): string {
  const base = (article.seoTitle || article.title || "").replace(/\s+/g, " ").trim();
  if (article.review) {
    const score = `${article.review.rating.toFixed(1)}/10`;
    const suffix = ` (${score} Review) | BrandBite`;
    const maxBase = Math.max(28, 64 - suffix.length);
    return `${clampAtWord(base, maxBase)}${suffix}`;
  }

  const brandSuffix = " | BrandBite";
  if (base.length + brandSuffix.length <= 65) {
    return `${base}${brandSuffix}`;
  }
  if (base.length <= 64) {
    return base;
  }
  return `${clampAtWord(base, 53)}${brandSuffix}`;
}

/**
 * Builds a 125–158 character meta description front-loading promo codes,
 * end dates, or prices when available.
 */
export function buildArticleMetaDescription(article: Article): string {
  const raw = sanitizeMetaText(article.seoDescription || article.excerpt || article.subtitle || "");
  const code = article.quickFacts?.promoCode || article.dealCode;
  const endDate = article.quickFacts?.endDate || article.ltoEndDate;
  const price = article.quickFacts?.price || article.review?.pricePaid;

  const extras: string[] = [];
  if (code && !raw.toUpperCase().includes(code.toUpperCase())) {
    extras.push(`Code: ${code}`);
  }
  if (price && !raw.includes(price)) {
    extras.push(`Price: ${price}`);
  }
  if (endDate && !raw.toLowerCase().includes(endDate.toLowerCase())) {
    extras.push(`Ends ${endDate}`);
  }

  if (extras.length > 0 && raw.length < 126) {
    const joined = `${raw.replace(/[.!?]+$/, "")}. ${extras.join(" • ")}.`;
    return clampAtWord(joined, 158, true);
  }

  return clampAtWord(raw, 158, true);
}

function stripLeadingBrand(headline: string, brandName: string): string {
  const clean = headline.replace(/\s+/g, " ").trim();
  // Match both straight and curly apostrophes/hyphens in brand names (e.g., Buc-ee's / Buc-ee’s)
  const brandPattern = brandName
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/['’]/g, "['’]");
  const stripped = clean
    .replace(new RegExp(`^${brandPattern}(?:['’]s)?\\s*[:\\-–—]?\\s*`, "i"), "")
    .replace(/^(?:spotted|new|just dropped|breaking)\s*[:\\-–—]\s*/i, "")
    .trim();
  return stripped.length >= 10 ? stripped : clean;
}

/**
 * Builds a dynamic, fresh SERP `<title>` and `<meta name="description">` for a brand hub page
 * using its latest live dispatches, dedicated single-brand Originals, and active weekly specials.
 */
export function buildBrandSeoMetadata({
  brand,
  wireItems,
  brandReviews,
  activeSpecial,
  brandCatalog,
  fallbackSyncDate,
}: {
  brand: BrandInfo;
  wireItems: LiveFeedItem[];
  brandReviews: Article[];
  activeSpecial?: WeeklySpecial;
  brandCatalog?: {
    items: { name: string; status: string; dairyFree?: boolean; oatMilk?: boolean }[];
    lastVerifiedAt: string;
  } | null;
  fallbackSyncDate?: string;
}): { title: string; description: string; latestIso: string | null } {
  const latestItem = wireItems[0];
  // Only use single-brand Originals (matching brandSlug) as title hooks — never multi-brand roundups
  const dedicatedReview = brandReviews.find((art) => art.brandSlug === brand.slug);
  const menuWireItem = wireItems.find(
    (item) =>
      item.brandSlug === brand.slug && !NON_MENU_SEO_HOOK_RE.test(item.title || "")
  );

  const wireTs = latestItem ? Date.parse(latestItem.publishedAt) : NaN;
  const reviewTs = dedicatedReview
    ? Date.parse(dedicatedReview.publishedTimestamp || dedicatedReview.publishedAt)
    : NaN;
  const catalogTs = brandCatalog ? Date.parse(brandCatalog.lastVerifiedAt) : NaN;
  const newestTs = Math.max(
    Number.isFinite(wireTs) ? wireTs : 0,
    Number.isFinite(reviewTs) ? reviewTs : 0,
    Number.isFinite(catalogTs) ? catalogTs : 0
  );
  const latestIso = newestTs > 0 ? new Date(newestTs).toISOString() : null;
  const monthYear = formatMonthYear(newestTs > 0 ? newestTs : fallbackSyncDate);

  const totalCount = wireItems.length + brandReviews.length;

  // Compact base title that stays cleanly <= 65 chars even for long chain names
  const buildDefaultBrandTitle = () => {
    if (brandCatalog && brandCatalog.items.length > 0) {
      const trackerTitle = `${brand.name} Menu Tracker & Drops (${monthYear}) | BrandBite`;
      if (trackerTitle.length <= 65) return trackerTitle;
    }
    const full = `${brand.name} New Menu Items & Deals (${monthYear}) | BrandBite`;
    if (full.length <= 65) return full;
    const medium = `${brand.name} Menu & Deals (${monthYear}) | BrandBite`;
    if (medium.length <= 65) return medium;
    return `${brand.name} Drops (${monthYear}) | BrandBite`;
  };

  let title = buildDefaultBrandTitle();
  if (activeSpecial) {
    const prefix = `${brand.name} Specials (${monthYear}): `;
    const suffix = " | BrandBite";
    const room = 65 - prefix.length - suffix.length;
    const hook = room >= 14 ? clampAtWord(activeSpecial.headline, Math.min(28, room)) : "";
    if (hook.length >= 12) {
      title = `${prefix}${hook}${suffix}`;
    } else {
      const compactSpecial = `${brand.name} Weekly Specials (${monthYear}) | BrandBite`;
      title =
        compactSpecial.length <= 65
          ? compactSpecial
          : `${brand.name} Specials (${monthYear}) | BrandBite`;
    }
  } else if (dedicatedReview || menuWireItem) {
    const rawHeadline = dedicatedReview
      ? dedicatedReview.seoTitle || dedicatedReview.title
      : menuWireItem?.title || "";
    const stripped = stripLeadingBrand(rawHeadline, brand.name);
    const startsWithVerbOrLower =
      /^[a-z]/.test(stripped) || LEADING_VERB_FRAGMENT_RE.test(stripped);
    const prefix = `${brand.name} Menu (${monthYear}): `;
    const suffix = " | BrandBite";
    const room = 65 - prefix.length - suffix.length;
    const shortHook =
      !startsWithVerbOrLower && room >= 14
        ? clampAtWord(stripped, Math.min(26, room))
        : "";
    if (
      shortHook.length >= 12 &&
      !NON_MENU_SEO_HOOK_RE.test(shortHook) &&
      `${prefix}${shortHook}${suffix}`.length <= 65
    ) {
      title = `${prefix}${shortHook}${suffix}`;
    }
  }

  // Dynamic description: surface concrete latest items, flavors, promo codes, and catalog tracker stats
  const highlights: string[] = [];
  if (activeSpecial?.flavors?.length) {
    highlights.push(activeSpecial.flavors.slice(0, 2).join(", "));
  } else if (activeSpecial?.headline) {
    highlights.push(activeSpecial.headline);
  }
  if (brandCatalog && brandCatalog.items.length > 0 && highlights.length < 2) {
    const activeCatalogItems = brandCatalog.items
      .filter((i) => i.status === "new-drop" || i.status === "upcoming")
      .slice(0, 2)
      .map((i) => i.name);
    if (activeCatalogItems.length > 0) {
      highlights.push(activeCatalogItems.join(", "));
    }
  }
  if (dedicatedReview) {
    highlights.push(clampAtWord(dedicatedReview.seoTitle || dedicatedReview.title, 54));
  }
  const cleanWirePool = wireItems.filter(
    (item) => !NON_MENU_SEO_HOOK_RE.test(item.title || "")
  );
  for (const item of (cleanWirePool.length > 0 ? cleanWirePool : wireItems).slice(0, 2)) {
    const clean = clampAtWord(stripLeadingBrand(item.title, brand.name), 52);
    if (clean && !highlights.some((h) => h.toLowerCase().includes(clean.toLowerCase().slice(0, 18)))) {
      highlights.push(clean);
    }
    if (highlights.length >= 2) break;
  }

  let description: string;
  if (brandCatalog && brandCatalog.items.length > 0) {
    const hasOat = brandCatalog.items.some((i) => i.oatMilk);
    const hasDf = brandCatalog.items.some((i) => i.dairyFree);
    const dietNote = hasOat
      ? " + oat-milk picks"
      : hasDf
      ? " + dairy-free options"
      : "";
    const highlightPart =
      highlights.length > 0 ? ` Featuring ${highlights.slice(0, 2).join("; ")}.` : "";
    description = clampAtWord(
      `Track & rate ${brandCatalog.items.length} ${brand.name} menu items${dietNote} (${monthYear}).${highlightPart} Live drops & alerts on BrandBite.`,
      158,
      true
    );
  } else if (highlights.length > 0) {
    const countPart =
      totalCount > 1
        ? ` Plus ${totalCount} live ${brand.name} drops, deals & dates.`
        : ` Live ${brand.name} menu drops, deals & dates on BrandBite.`;
    description = clampAtWord(
      `${monthYear} ${brand.name} updates: ${highlights.slice(0, 2).join("; ")}.${countPart}`,
      158,
      true
    );
  } else {
    description = clampAtWord(
      `${brand.name} menu drops, limited-time items, and deals tracked live on BrandBite. ${brand.description}`,
      158,
      true
    );
  }

  return { title, description, latestIso };
}

/**
 * Builds dynamic, search-intent-matched metadata for `/specials` from the active rotating lineup.
 */
export function buildSpecialsSeoMetadata(
  activeSpecials: WeeklySpecial[],
  lastSyncedAt?: string
): { title: string; description: string } {
  const monthYear = formatMonthYear(lastSyncedAt);
  const topBrands = activeSpecials.slice(0, 3).map((s) => s.brand);
  const brandLead =
    topBrands.length >= 3
      ? `${topBrands[0]}, ${topBrands[1]} & ${topBrands[2]}`
      : topBrands.join(" & ") || "Crumbl, Trader Joe's & PopUp Bagels";

  const candidateTitle = `${brandLead} Specials (${monthYear}) | BrandBite`;
  const title =
    candidateTitle.length <= 70
      ? candidateTitle
      : `${topBrands.slice(0, 2).join(" & ")} Weekly Specials (${monthYear}) | BrandBite`;

  const flavorSnippets = activeSpecials
    .slice(0, 4)
    .map((s) => {
      const highlight = s.flavors?.[0] || s.headline;
      return `${s.brand} (${clampAtWord(highlight, 28)})`;
    })
    .join(", ");

  const description = clampAtWord(
    `Live ${monthYear} weekly menus & drops: ${flavorSnippets} — updated live with flavors, end dates, and direct menu links on BrandBite.`,
    160,
    true
  );

  return { title, description };
}

/**
 * Builds dynamic, search-intent-matched metadata for `/crossovers` from live collabs.
 */
export function buildCrossoversSeoMetadata(
  crossoverItems: LiveFeedItem[],
  lastSyncedAt?: string
): { title: string; description: string } {
  const monthYear = formatMonthYear(lastSyncedAt);
  const count = crossoverItems.length;
  const title = `Fast Food Collabs & Brand Crossovers (${monthYear}) | BrandBite`;

  const pairLabels: string[] = [];
  for (const item of crossoverItems) {
    const label =
      item.crossoverBrands && item.crossoverBrands.length >= 2
        ? item.crossoverBrands.slice(0, 2).join(" × ")
        : clampAtWord(item.title, 36);
    if (label && !pairLabels.includes(label)) {
      pairLabels.push(label);
    }
    if (pairLabels.length >= 3) break;
  }

  const examples = pairLabels.length > 0 ? ` — including ${pairLabels.join(", ")}` : "";
  const description = clampAtWord(
    `${count} live fast-food & snack collabs in ${monthYear}${examples}. Track every limited-time brand crossover and mashup live on BrandBite.`,
    160,
    true
  );

  return { title, description };
}
