import type { Article } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";

export type RadarKind = "coming-soon" | "spotted" | "test-market";

export interface RadarSourceRecord {
  id: string;
  brandSlug: string;
  brand: string;
  title: string;
  summary: string;
  publishedMs: number;
  dateLabel: string;
  href: string;
  isExternal: boolean;
  sourceLabel: string;
  isOriginal: boolean;
  image: string | null;
  watchSlug: string;
}

export interface LinkedLaunchMatch {
  record: RadarSourceRecord;
  monthLabel: string;
}

const EXCLUDE_NON_DROP_RE =
  /\b(?:won['’]?t\s+(?:buy|catch\s+us\s+buying)|discontinu|closing|closed|worst|recall|lawsuit|boycott|biggest\s+changes|big\s+changes|changes\s+coming\s+to|changes\s+you['’]?ll\s+see|things\s+to\s+know|ranked|best\s+items\s+to\s+buy|history\s+of|why\s+we|trends?\s+for\s+202\d|what\s+to\s+watch\s+in\s+202\d|recap\s+of\s+202\d|price\s+cuts|cutting\s+prices|dropped\s+discounts|concert\s+tickets|how\s+to\s+order|we\s+want\s+to\s+see|upside\s+to\s+chase|hot\s+takes|restaurant\s+operations|restaurant\s+tech|belong\s+at\s+your|you\s+won['’]?t\s+catch|products?\s+to\s+skip|buying\s+these)\b/i;

// Signals that an item has ALREADY launched / is out now / has been reviewed
const ALREADY_LAUNCHED_RE =
  /\b(?:now\s+available|available\s+now|out\s+now|in\s+stores\s+now|on\s+shelves\s+now|hits?\s+(?:menus?|stores?|shelves?)\s+(?:today|now)|is\s+here\b|has\s+arrived|officially\s+(?:here|launched|available|out)|we\s+tried|taste\s+test|taste\s+verdict|review\s*&?\s*details?|full\s+review|review:|hands-on|just\s+dropped\s+at|now\s+on\s+the\s+menu|debuts?\s+today|launches?\s+today)\b/i;

const TEST_MARKET_RE =
  /\b(?:test\s+market|testing\s+new|testing\s+[a-z0-9'’\-\s]{2,28}\s+at\b|select\s+(?:test\s+)?locations|regional\s+test|pilot\s+menu|spotted\s+in\s+this\s+one\s+city|testing\s+in\s+one\s+city)\b/i;

const SPOTTED_RE =
  /\b(?:spotted\s+(?:at|in|on)\b|^spotted\s*:|just\s+spotted|found\s+at\s+(?:walmart|target|costco|kroger|aldi|trader\s+joe|7-eleven|publix|meijer|amazon))\b/i;

const COMING_SOON_RE =
  /\b(?:coming\s+soon|heading\s+to\s+stores|coming\s+to\s+(?:stores|menus|shelves)|arriving\s+(?:in\s+|on\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|fall|winter|soon|early)|launching\s+(?:in\s+|on\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december|202\d)|set\s+to\s+(?:debut|launch|arrive|drop)|will\s+(?:launch|debut|arrive|hit|drop|say)|preview\b|early\s+2027|january\s+2027|january\s+finds|kicks\s+off\s+2027|2027\s+(?:season|lineup|value\s+menu|menu|finds)|revamping\s+.*2027|major\s+change\s+to\s+its\s+value\s+menu\s+in\s+2027|flavor\s*&\s*release\s+info)\b/i;

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const LAUNCH_DATE_PATTERNS = [
  // e.g. "starting January 12, 2027" / "launching Jan. 6" / "arriving February 3, 2027" / "on January 6"
  /\b(?:starting|launches?|launching|arrives?|arriving|debuts?|debuting|drops?|dropping|begins?|beginning|rolls?\s+out|hits?\s+(?:menus?|stores?|shelves?)|available|on)\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(202\d))?\b/i,
  // e.g. "January 12, 2027" anywhere in title/excerpt
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,\s*(202\d)\b/i,
];

/**
 * Extract an explicit launch date (end-of-day UTC) from a Coming Soon headline/excerpt.
 * Returns null if no explicit date is stated.
 */
export function extractExplicitLaunchDateMs(
  title: string,
  summary = "",
  publishedMs = Date.now()
): number | null {
  const text = `${title} ${summary.slice(0, 260)}`;
  const pubDate = new Date(publishedMs || Date.now());
  const pubYear = pubDate.getUTCFullYear();
  const pubMonth = pubDate.getUTCMonth();

  // Pattern 0: date range like "Drops Dec 7 – Dec 13" or "Dec 7-13, 2026" (use END of range)
  const mRange = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})\s*[–—-]\s*(?:(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?(\d{1,2})(?:,?\s*(202\d))?\b/i
  );
  if (mRange) {
    const startMonth = MONTHS[mRange[1].toLowerCase()];
    const endMonth = mRange[3] ? MONTHS[mRange[3].toLowerCase()] : startMonth;
    const endDay = Number(mRange[4]);
    if (endMonth !== undefined && endDay >= 1 && endDay <= 31) {
      let year = mRange[5] ? Number(mRange[5]) : pubYear;
      if (!mRange[5] && endMonth < pubMonth - 2) year = pubYear + 1;
      return Date.UTC(year, endMonth, endDay, 23, 59, 59);
    }
  }

  // Pattern 1: verb + Month Day (optional Year)
  const m1 = text.match(
    /\b(?:starting|launches?|launching|arrives?|arriving|debuts?|debuting|drops?|dropping|begins?|beginning|rolls?\s+out|hits?\s+(?:menus?|stores?|shelves?)|available|on)\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(202\d))?\b/i
  );
  if (m1) {
    const monthIdx = MONTHS[m1[1].toLowerCase()];
    const day = Number(m1[2]);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      let year = m1[3] ? Number(m1[3]) : pubYear;
      if (!m1[3] && monthIdx < pubMonth - 2) {
        year = pubYear + 1;
      }
      return Date.UTC(year, monthIdx, day, 23, 59, 59);
    }
  }

  // Pattern 2: explicit Month Day, Year
  const m2 = text.match(LAUNCH_DATE_PATTERNS[1]);
  if (m2) {
    const monthIdx = MONTHS[m2[1].toLowerCase()];
    const day = Number(m2[2]);
    const year = Number(m2[3]);
    if (monthIdx !== undefined && day >= 1 && day <= 31 && year >= 2025) {
      // Ignore if it's simply repeating the article's own publication date
      const candidate = Date.UTC(year, monthIdx, day, 23, 59, 59);
      if (Math.abs(candidate - publishedMs) > 2 * 24 * 60 * 60 * 1000) {
        return candidate;
      }
    }
  }

  return null;
}

export function cleanRadarDisplayTitle(title: string): string {
  return String(title || "")
    .replace(/^SPOTTED:\s*/i, "")
    .replace(/\s+-\s+[^-]+$/, "")
    .trim();
}

const TOKEN_STOPWORDS = new Set([
  "2025",
  "2026",
  "2027",
  "2028",
  "new",
  "with",
  "from",
  "just",
  "spotted",
  "review",
  "details",
  "flavor",
  "flavors",
  "release",
  "info",
  "coming",
  "soon",
  "menu",
  "items",
  "item",
  "limited",
  "time",
  "edition",
  "lineup",
  "season",
  "official",
  "officially",
  "launches",
  "launching",
  "debuts",
  "arrives",
  "arriving",
  "available",
  "stores",
  "shelves",
  "nationwide",
  "brand",
  "drop",
  "drops",
  "guide",
  "verdict",
  "first",
  "look",
  "preview",
  "announced",
  "announces",
  "returns",
  "returning",
  "returning",
  "special",
  "today",
  "heres",
  "what",
  "know",
  "about",
  "into",
  "this",
  "that",
  "their",
  "your",
  "they",
  "were",
  "will",
  "more",
  "most",
  "best",
  "full",
  "free",
  "deal",
  "deals",
]);

export function extractProductTokens(title: string, brandSlug = ""): string[] {
  const brandWords = new Set(
    String(brandSlug || "")
      .toLowerCase()
      .split("-")
      .filter((w) => w.length >= 3)
  );
  const words = cleanRadarDisplayTitle(title)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        !TOKEN_STOPWORDS.has(w) &&
        !brandWords.has(w)
    );
  return Array.from(new Set(words));
}

export function countSharedProductTokens(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setB = new Set(bTokens);
  let shared = 0;
  for (const t of aTokens) {
    if (setB.has(t)) shared++;
  }
  return shared;
}

export function classifyRadarKind(
  title: string,
  summary = "",
  publishedMs = Date.now(),
  nowMs = Date.now()
): RadarKind | null {
  const cleanTitle = cleanRadarDisplayTitle(title);
  if (EXCLUDE_NON_DROP_RE.test(cleanTitle)) return null;

  const combined = `${cleanTitle} ${summary.slice(0, 240)}`;
  if (TEST_MARKET_RE.test(combined)) return "test-market";
  if (SPOTTED_RE.test(cleanTitle)) return "spotted";

  // Coming Soon MUST NOT be already launched or past its explicit launch date!
  if (COMING_SOON_RE.test(cleanTitle)) {
    if (ALREADY_LAUNCHED_RE.test(cleanTitle)) return null;
    const explicitLaunchMs = extractExplicitLaunchDateMs(cleanTitle, summary, publishedMs);
    if (explicitLaunchMs && nowMs > explicitLaunchMs) {
      return null;
    }
    // Self-destruct TTL for undated "coming soon" teasers without a future year/month cue:
    // retire after 21 days so vague teasers never sit indefinitely
    if (
      !explicitLaunchMs &&
      publishedMs > 0 &&
      nowMs - publishedMs > 21 * 24 * 60 * 60 * 1000 &&
      !/\b202[7-9]\b/i.test(cleanTitle)
    ) {
      return null;
    }
    return "coming-soon";
  }

  return null;
}

export function isLaunchedAnnouncement(
  title: string,
  summary = "",
  publishedMs = Date.now(),
  nowMs = Date.now()
): boolean {
  const cleanTitle = cleanRadarDisplayTitle(title);
  if (TEST_MARKET_RE.test(cleanTitle)) return false;

  // If the headline/summary names an explicit FUTURE launch date (e.g. "arrive Dec. 30" on Dec. 27),
  // it has NOT launched yet!
  const explicitLaunchMs = extractExplicitLaunchDateMs(cleanTitle, summary, publishedMs);
  if (explicitLaunchMs && nowMs < explicitLaunchMs) {
    return false;
  }

  if (ALREADY_LAUNCHED_RE.test(cleanTitle)) return true;
  if (
    /\b(?:launches?|debuts?|arrives?|hits?\s+menus?|now\s+serving|rolls?\s+out)\b/i.test(
      cleanTitle
    ) &&
    !COMING_SOON_RE.test(cleanTitle)
  ) {
    return true;
  }
  if (ALREADY_LAUNCHED_RE.test(summary.slice(0, 180)) && !COMING_SOON_RE.test(cleanTitle)) {
    return true;
  }
  return false;
}

export function formatShortMonthYear(ms: number): string {
  if (!ms) return "earlier";
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "earlier";
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function stablePhraseIndex(seed: string, length: number): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % length;
}

/**
 * Friendly, varied, non-braggy callback lines for launch stories referencing an earlier preview.
 * Deterministic per article ID so SSR/hydration stays identical while consecutive reads feel fresh.
 */
export function pickEarlierCallbackPhrase(seed: string, dateLabel: string): {
  eyebrow: string;
  lead: string;
} {
  const variants = [
    { eyebrow: "Backstory", lead: `We first spotted this back on ${dateLabel}:` },
    { eyebrow: "Catch Up", lead: `Missed the early peek from ${dateLabel}?` },
    { eyebrow: "From the Radar", lead: `From our ${dateLabel} preview:` },
    { eyebrow: "Earlier Peek", lead: `We started tracking this one on ${dateLabel}:` },
    { eyebrow: "Quick Recap", lead: `Here's the original ${dateLabel} scoop:` },
    { eyebrow: "First Look", lead: `See how it started back on ${dateLabel}:` },
  ];
  return variants[stablePhraseIndex(seed, variants.length)];
}

/**
 * Fresh, varied "now live" update lines for older preview articles once a product launches.
 */
export function pickLaunchUpdatePhrase(seed: string, dateLabel: string): {
  eyebrow: string;
  lead: string;
} {
  const variants = [
    { eyebrow: "It's Here", lead: `This drop officially landed (${dateLabel}) — check out the full rundown:` },
    { eyebrow: "Now Available", lead: `Good news — it's out now! See our ${dateLabel} update:` },
    { eyebrow: "Update", lead: `This one just hit menus (${dateLabel}):` },
    { eyebrow: "Just Landed", lead: `It finally arrived! Catch the latest from ${dateLabel}:` },
  ];
  return variants[stablePhraseIndex(seed, variants.length)];
}

/**
 * Compact varied note for Just Landed cards inside ComingSoonRadar.
 */
export function pickJustLandedNote(seed: string, dateLabel: string): string {
  const variants = [
    `First spotted ${dateLabel}:`,
    `From our ${dateLabel} preview:`,
    `Tracked since ${dateLabel}:`,
    `Early peek (${dateLabel}):`,
  ];
  return variants[stablePhraseIndex(seed, variants.length)];
}

export function articleToRadarRecord(article: Article): RadarSourceRecord {
  return {
    id: `orig:${article.slug}`,
    brandSlug: article.brandSlug,
    brand: article.brand,
    title: cleanRadarDisplayTitle(article.title),
    summary: article.excerpt || "",
    publishedMs: Date.parse(article.publishedTimestamp || article.publishedAt) || 0,
    dateLabel: article.publishedDateFormatted || article.publishedAt,
    href: `/reviews/${article.slug}`,
    isExternal: false,
    sourceLabel: "BrandBite Original",
    isOriginal: true,
    image: article.image || null,
    watchSlug: article.slug.toLowerCase(),
  };
}

export function liveItemToRadarRecord(item: LiveFeedItem): RadarSourceRecord {
  return {
    id: `live:${item.id}`,
    brandSlug: item.brandSlug,
    brand: item.brand,
    title: cleanRadarDisplayTitle(item.title),
    summary: item.excerpt || "",
    publishedMs: Date.parse(item.publishedAt) || 0,
    dateLabel: item.publishedFormatted,
    href: item.url,
    isExternal: true,
    sourceLabel: item.sourceName,
    isOriginal: false,
    image: item.image || null,
    watchSlug: item.id.toLowerCase(),
  };
}

/**
 * Given a "Coming Soon" candidate, check if any NEWER article/item for the same brand
 * announces that this exact product has already launched.
 */
export function findLaunchedFollowUp(
  candidate: RadarSourceRecord,
  allRecords: RadarSourceRecord[]
): RadarSourceRecord | null {
  if (!candidate.brandSlug || candidate.brandSlug === "industry-wire") return null;
  const candTokens = extractProductTokens(candidate.title, candidate.brandSlug);
  if (candTokens.length < 2) return null;

  const minGapMs = 24 * 60 * 60 * 1000; // Must be published at least 1 day later
  let best: RadarSourceRecord | null = null;

  for (const other of allRecords) {
    if (other.id === candidate.id) continue;
    if (other.brandSlug !== candidate.brandSlug) continue;
    if (other.publishedMs <= candidate.publishedMs + minGapMs) continue;
    if (!isLaunchedAnnouncement(other.title, other.summary, other.publishedMs)) continue;

    const otherTokens = extractProductTokens(other.title, other.brandSlug);
    const shared = countSharedProductTokens(candTokens, otherTokens);
    if (shared >= 2) {
      if (!best || (other.isOriginal && !best.isOriginal) || other.publishedMs > best.publishedMs) {
        best = other;
      }
    }
  }
  return best;
}

/**
 * For a BrandBite Original article page:
 * 1) If this article is a LAUNCH/REVIEW story, find an earlier Coming Soon / Test Market
 *    report on BrandBite so we can show: "As we first reported on [Date] — [Headline →]"
 * 2) If this article is an EARLIER Coming Soon preview, find a newer launch story
 *    so we can show: "Now Available — Read our launch coverage →"
 */
export function findArticleLifecycleLinks(
  article: Article,
  allArticles: Article[],
  liveItems: LiveFeedItem[] = []
): {
  earlierReport: LinkedLaunchMatch | null;
  newerLaunch: LinkedLaunchMatch | null;
} {
  const currentRec = articleToRadarRecord(article);
  if (!currentRec.brandSlug || currentRec.brandSlug === "industry-wire") {
    return { earlierReport: null, newerLaunch: null };
  }
  const currentTokens = extractProductTokens(currentRec.title, currentRec.brandSlug);
  if (currentTokens.length < 2) {
    return { earlierReport: null, newerLaunch: null };
  }

  const allRecords: RadarSourceRecord[] = [
    ...allArticles.map(articleToRadarRecord),
    ...liveItems
      .filter((i) => i.brandSlug === currentRec.brandSlug)
      .map(liveItemToRadarRecord),
  ];

  const minGapMs = 3 * 24 * 60 * 60 * 1000; // At least 3 days apart for a meaningful "as we reported" callback

  let earlierReport: RadarSourceRecord | null = null;
  let newerLaunch: RadarSourceRecord | null = null;

  const currentLooksEarly =
    COMING_SOON_RE.test(currentRec.title) || TEST_MARKET_RE.test(currentRec.title);
  const currentLooksLaunched =
    isLaunchedAnnouncement(currentRec.title, currentRec.summary, currentRec.publishedMs) ||
    article.type === "Review" ||
    !currentLooksEarly;

  for (const other of allRecords) {
    if (other.id === currentRec.id) continue;
    if (other.brandSlug !== currentRec.brandSlug) continue;
    const otherTokens = extractProductTokens(other.title, other.brandSlug);
    if (countSharedProductTokens(currentTokens, otherTokens) < 2) continue;

    // Earlier preview -> current launched article
    if (
      currentLooksLaunched &&
      other.publishedMs > 0 &&
      other.publishedMs + minGapMs < currentRec.publishedMs &&
      (COMING_SOON_RE.test(other.title) ||
        TEST_MARKET_RE.test(other.title) ||
        SPOTTED_RE.test(other.title))
    ) {
      if (
        !earlierReport ||
        (other.isOriginal && !earlierReport.isOriginal) ||
        other.publishedMs < earlierReport.publishedMs
      ) {
        earlierReport = other;
      }
    }

    // Current preview -> newer launched article
    if (
      currentLooksEarly &&
      other.publishedMs > currentRec.publishedMs + minGapMs &&
      isLaunchedAnnouncement(other.title, other.summary, other.publishedMs)
    ) {
      if (
        !newerLaunch ||
        (other.isOriginal && !newerLaunch.isOriginal) ||
        other.publishedMs > newerLaunch.publishedMs
      ) {
        newerLaunch = other;
      }
    }
  }

  return {
    earlierReport: earlierReport
      ? {
          record: earlierReport,
          monthLabel: formatShortMonthYear(earlierReport.publishedMs),
        }
      : null,
    newerLaunch: newerLaunch
      ? {
          record: newerLaunch,
          monthLabel: formatShortMonthYear(newerLaunch.publishedMs),
        }
      : null,
  };
}
