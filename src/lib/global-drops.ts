export type DropTimeline = "current" | "upcoming" | "past";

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
  { code: "UK", name: "United Kingdom", flag: "🇬🇧", x: 472, y: 132, region: "Europe" },
  { code: "FR", name: "France", flag: "🇫🇷", x: 486, y: 158, region: "Europe" },
  { code: "DE", name: "Germany", flag: "🇩🇪", x: 512, y: 140, region: "Europe" },
  { code: "IN", name: "India", flag: "🇮🇳", x: 706, y: 228, region: "Asia-Pacific" },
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
    code: "UK",
    include: /\b(?:united\s+kingdom|\bu\.?k\.?\b|britain|british|london|greggs|cadbury\s+uk|england|scotland)\b/i,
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

const UPCOMING_RE =
  /\b(?:2027\b|coming\s+soon|heading\s+to\s+stores|arriving\s+(?:in\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|fall|winter|soon|early)|launching\s+(?:in\s+)?(?:january|february|2027)|set\s+to\s+(?:debut|launch|arrive|drop)|preview|early\s+2027|january\s+2027|january\s+finds|kicks\s+off\s+2027|on\s+january\s+\d+)\b/i;

const CURRENT_WINDOW_MS = 21 * 24 * 60 * 60 * 1000;

export function detectDropTimeline(
  title: string,
  excerpt = "",
  publishedMs = 0,
  nowMs = Date.now()
): DropTimeline {
  const clean = `${title} ${excerpt.slice(0, 160)}`;
  if (UPCOMING_RE.test(clean) && (!publishedMs || nowMs - publishedMs <= 45 * 24 * 60 * 60 * 1000)) {
    return "upcoming";
  }
  if (publishedMs && nowMs - publishedMs <= CURRENT_WINDOW_MS) {
    return "current";
  }
  return "past";
}
