import {
  classifyRadarKind,
  isLaunchedAnnouncement,
} from "./radar-lifecycle";

export type DropTimeline = "current" | "upcoming" | "past";

export interface MapDropEntry {
  id: string;
  countryCode: string;
  timeline: DropTimeline;
  title: string;
  brand: string;
  brandSlug: string;
  dateLabel: string;
  publishedMs: number;
  image: string | null;
  href: string;
  isExternal: boolean;
  sourceLabel: string;
  isOriginal: boolean;
}

export interface CountryMeta {
  code: string;
  name: string;
  flag: string;
  /** Pin X coordinate on the 1000x480 world map viewBox */
  x: number;
  /** Pin Y coordinate on the 1000x480 world map viewBox */
  y: number;
  region: "Americas" | "Europe" | "Asia-Pacific";
}

export const TRACKED_COUNTRIES: CountryMeta[] = [
  { code: "US", name: "United States", flag: "🇺🇸", x: 218, y: 174, region: "Americas" },
  { code: "CA", name: "Canada", flag: "🇨🇦", x: 212, y: 112, region: "Americas" },
  { code: "MX", name: "Mexico", flag: "🇲🇽", x: 205, y: 230, region: "Americas" },
  { code: "BR", name: "Brazil", flag: "🇧🇷", x: 332, y: 325, region: "Americas" },
  { code: "IE", name: "Ireland", flag: "🇮🇪", x: 454, y: 132, region: "Europe" },
  { code: "UK", name: "United Kingdom", flag: "🇬🇧", x: 472, y: 132, region: "Europe" },
  { code: "FR", name: "France", flag: "🇫🇷", x: 486, y: 158, region: "Europe" },
  { code: "DE", name: "Germany", flag: "🇩🇪", x: 512, y: 140, region: "Europe" },
  { code: "IN", name: "India", flag: "🇮🇳", x: 706, y: 228, region: "Asia-Pacific" },
  { code: "TH", name: "Thailand", flag: "🇹🇭", x: 762, y: 256, region: "Asia-Pacific" },
  { code: "CN", name: "China", flag: "🇨🇳", x: 766, y: 186, region: "Asia-Pacific" },
  { code: "KR", name: "South Korea", flag: "🇰🇷", x: 822, y: 176, region: "Asia-Pacific" },
  { code: "JP", name: "Japan", flag: "🇯🇵", x: 856, y: 178, region: "Asia-Pacific" },
  { code: "PH", name: "Philippines", flag: "🇵🇭", x: 816, y: 254, region: "Asia-Pacific" },
  { code: "AU", name: "Australia", flag: "🇦🇺", x: 846, y: 364, region: "Asia-Pacific" },
];

export const COUNTRY_BY_CODE: Record<string, CountryMeta> = Object.fromEntries(
  TRACKED_COUNTRIES.map((c) => [c.code, c])
);

const COUNTRY_MATCHERS: Array<{ code: string; include: RegExp; exclude?: RegExp }> = [
  {
    code: "JP",
    include: /\b(?:japan|japanese\s+(?:mcdonald|starbucks|kfc|oreo|kit\s*kat|fanta|7-eleven|menu|exclusive)|tokyo)\b/i,
  },
  {
    code: "CA",
    include: /\b(?:canada|canadian|toronto|vancouver|montreal|tim\s+hortons\s+canada)\b/i,
    exclude: /\bcanada\s+dry\b/i,
  },
  {
    code: "IE",
    include: /\b(?:ireland|dublin|irish\s+(?:mcdonald|starbucks|kfc|burger\s+king|menu|exclusive))\b/i,
    exclude: /\birish\s+(?:cream|coffee|whiskey)\b/i,
  },
  {
    code: "UK",
    include: /\b(?:united\s+kingdom|\bu\.?k\.?\b|britain|british|london|greggs|cadbury\s+uk|england|scotland)\b/i,
  },
  {
    code: "TH",
    include: /\b(?:thailand|bangkok|thai\s+(?:mcdonald|starbucks|kfc|burger\s+king|menu|exclusive))\b/i,
    exclude: /\bthai\s+(?:tea|chili|basil|peanut|curry)\b/i,
  },
  {
    code: "AU",
    include: /\b(?:australia|australian|maccas|sydney|melbourne)\b/i,
  },
  {
    code: "KR",
    include: /\b(?:south\s+korea|seoul|korean\s+(?:mcdonald|starbucks|kfc|burger\s+king|oreo|menu|exclusive))\b/i,
  },
  {
    code: "CN",
    include: /\b(?:china|beijing|shanghai|chinese\s+(?:mcdonald|starbucks|kfc|pizza\s+hut|menu))\b/i,
  },
  {
    code: "DE",
    include: /\b(?:germany|berlin|munich|german\s+(?:mcdonald|aldi|lidl|menu|exclusive))\b/i,
    exclude: /\bgerman\s+chocolate\b/i,
  },
  {
    code: "FR",
    include: /\b(?:france|paris(?:ian)?\s+(?:mcdonald|starbucks|burger\s+king|kfc|menu)|french\s+(?:mcdonald|burger\s+king|kfc|menu))\b/i,
    exclude: /\bfrench\s+(?:fries|toast|vanilla|onion|dip|bread|press|roast|silk|cruller)\b/i,
  },
  {
    code: "MX",
    include: /\b(?:in\s+mexico|mexico\s+city|mexican\s+(?:mcdonald|starbucks|kfc|burger\s+king|coca-cola|menu))\b/i,
    exclude: /\bmexican\s+(?:pizza|street\s+corn|hot\s+chocolate|mocha|coke)\b/i,
  },
  {
    code: "IN",
    include: /\b(?:in\s+india|mumbai|delhi|bengaluru|indian\s+(?:mcdonald|kfc|domino|starbucks|pizza\s+hut|menu))\b/i,
    exclude: /\bindiana(?:polis)?\b/i,
  },
  {
    code: "PH",
    include: /\b(?:philippines|manila|filipino\s+(?:mcdonald|jollibee|kfc|menu))\b/i,
  },
  {
    code: "BR",
    include: /\b(?:brazil|brazilian\s+(?:mcdonald|burger\s+king|kfc|menu)|s[aã]o\s+paulo)\b/i,
  },
];

export function detectDropCountry(title: string, excerpt = ""): string {
  const headline = String(title || "").replace(/\s+-\s+[^-]+$/, "").trim();
  const sample = `${headline} ${String(excerpt || "").slice(0, 180)}`;
  for (const matcher of COUNTRY_MATCHERS) {
    if (matcher.exclude && matcher.exclude.test(headline)) continue;
    if (matcher.include.test(headline) || matcher.include.test(sample)) {
      return matcher.code;
    }
  }
  return "US";
}

const CURRENT_WINDOW_MS = 21 * 24 * 60 * 60 * 1000;

export function detectDropTimeline(
  title: string,
  excerpt = "",
  publishedMs = 0,
  nowMs = Date.now()
): DropTimeline {
  const radarKind = classifyRadarKind(title, excerpt, publishedMs, nowMs);
  if (
    radarKind === "coming-soon" &&
    !isLaunchedAnnouncement(title, excerpt, publishedMs, nowMs) &&
    (!publishedMs || nowMs - publishedMs <= 45 * 24 * 60 * 60 * 1000)
  ) {
    return "upcoming";
  }
  if (publishedMs && nowMs - publishedMs <= CURRENT_WINDOW_MS) {
    return "current";
  }
  return "past";
}

export function buildSlimMapDrops(
  articles: Array<{
    slug: string;
    title: string;
    excerpt?: string;
    brand: string;
    brandSlug: string;
    publishedAt: string;
    publishedTimestamp?: string;
    publishedDateFormatted?: string;
    image?: string | null;
  }>,
  liveItems: Array<{
    id: string;
    title: string;
    excerpt?: string;
    brand: string;
    brandSlug: string;
    publishedAt: string;
    publishedFormatted: string;
    image?: string | null;
    url: string;
    sourceName: string;
  }>,
  nowMs = Date.now()
): MapDropEntry[] {
  const out: MapDropEntry[] = [];
  const seen = new Set<string>();

  for (const article of articles) {
    const publishedMs = Date.parse(article.publishedTimestamp || article.publishedAt) || 0;
    const countryCode = detectDropCountry(article.title, article.excerpt || "");
    const timeline = detectDropTimeline(article.title, article.excerpt || "", publishedMs, nowMs);
    const key = `orig:${article.slug}`;
    seen.add(key);
    out.push({
      id: key,
      countryCode,
      timeline,
      title: article.title,
      brand: article.brand,
      brandSlug: article.brandSlug,
      dateLabel: article.publishedDateFormatted || article.publishedAt,
      publishedMs,
      image: article.image || null,
      href: `/reviews/${article.slug}`,
      isExternal: false,
      sourceLabel: "BrandBite Original",
      isOriginal: true,
    });
  }

  // Keep 100% of international drops & upcoming drops; cap US live-wire archive items
  // to keep the /map HTML payload slim (~120 KB instead of ~2.4 MB).
  let usCurrentCount = 0;
  let usPastCount = 0;
  const MAX_US_CURRENT = 260;
  const MAX_US_PAST = 180;

  for (const item of liveItems) {
    if (!item?.title) continue;
    const publishedMs = Date.parse(item.publishedAt) || 0;
    const countryCode = detectDropCountry(item.title, item.excerpt || "");
    const timeline = detectDropTimeline(item.title, item.excerpt || "", publishedMs, nowMs);
    const cleanTitle = item.title.replace(/\s+-\s+[^-]+$/, "").trim();
    const key = `${countryCode}:${cleanTitle.toLowerCase().slice(0, 48)}`;
    if (seen.has(key)) continue;

    if (countryCode === "US") {
      if (timeline === "current") {
        if (usCurrentCount >= MAX_US_CURRENT) continue;
        usCurrentCount++;
      } else if (timeline === "past") {
        if (usPastCount >= MAX_US_PAST) continue;
        usPastCount++;
      }
    }

    seen.add(key);
    out.push({
      id: `live:${item.id}`,
      countryCode,
      timeline,
      title: cleanTitle,
      brand: item.brand,
      brandSlug: item.brandSlug,
      dateLabel: item.publishedFormatted,
      publishedMs,
      image: item.image || null,
      href: item.url,
      isExternal: true,
      sourceLabel: item.sourceName,
      isOriginal: false,
    });
  }

  out.sort((a, b) => {
    if (a.isOriginal !== b.isOriginal) return a.isOriginal ? -1 : 1;
    return b.publishedMs - a.publishedMs;
  });

  return out;
}
