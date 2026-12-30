import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FEED_PATH = path.resolve(__dirname, "../src/data/live-feed.json");
const HISTORY_PATH = path.resolve(__dirname, "../src/data/trend-alerts-history.json");

export const TREND_WINDOW_MS = 36 * 60 * 60 * 1000; // 36h rolling window for same-day trends
export const HOLIDAY_COOLDOWN_DAYS = 7;
export const WAVE_COOLDOWN_HOURS = 168; // 7-day cooldown so waves/blitzes never repeat in the same week

export const NON_FOOD_RETAIL_REGEX =
  /\b(?:tvs?|television|hisense|samsung|laptop|macbook|iphone|ipad|airpods|mattress|tires?|vacuum|electronics|furniture|appliance|area rug|floral rug|angel reese|holiday hours|open on thanksgiving|bath collection|lawsuit|jensen huang|nvidia|holiday decor|christmas decor|tree collars?|gifts?\s+under\s+\$)\b/i;

// Anti-"ambulance chasing" guardrail: keep BrandBite upbeat & useful — never auto-post
// recalls, food-poisoning scares, outrage/backlash rage-bait, lawsuits, or store-closure doom.
export const AMBULANCE_CHASING_REGEX =
  /\b(?:e\.?\s*coli|salmonella|listeria|norovirus|food\s+poisoning|contaminat(?:ed|ion)|recall(?:ed|s)?\b|health\s+(?:code\s+)?violation|roach(?:es)?|rodent|rat\s+droppings|boycott(?:ed|ing|s)?|strike|walkout|layoffs?|bankrupt(?:cy)?|chapter\s+11|closing\s+(?:dozens|hundreds|\d+)\s+(?:stores?|locations?|restaurants?)|store\s+closures?|shutting\s+down|sued|lawsuit|class[- ]action|scandal|backlash|outraged|furious|slams?|blasts?|sparks?\s+(?:outrage|fury)|never\s+order|worst\s+mistake|disgusting|filthy|why\s+[a-z0-9'’\s]+\s+is\s+(?:dying|failing|doomed))\b/i;

// Skip corporate B2B QSR business news and generic demographic-poll filler that isn't a real menu drop or deal.
export const B2B_AND_FLUFF_REGEX =
  /\b(?:sees?\s+growth|growth\s+opportunity|\$\d+(?:\.\d+)?\s*(?:billion|million)\s+(?:food\s+)?business|quarterly\s+earnings|same[- ]store\s+sales|franchise(?:e|es|ing)?\s+(?:agreement|deal|expansion|growth|development|partner)|c-suite|names?\s+(?:new\s+)?(?:ceo|cfo|cmo|coo|president|chief)|appoints?\s+(?:new\s+)?(?:ceo|cfo|cmo|coo|president)|investor\s+day|earnings\s+call|wall\s+street|accounting\s+for\s+nearly\s+\d+%|yougov\s+(?:report|poll|survey)|(?:boomers?|gen[- ]?z|millennials?|gen[- ]?x(?:ers?)?)\s+prefer(?:s)?\b|among\s+(?:boomers?|gen[- ]?z|millennials?|gen[- ]?x(?:ers?)?)\b)\b/i;

export const BRAND_HANDLES = {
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
  "crumbl": "@crumblcookies",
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
  "jamba": "@jambajuice",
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
  "target": "@target",
  "sams-club": "@samsclub",
};

export const FOOD_HOLIDAY_PATTERNS = [
  { key: "national-donut-day", label: "National Donut Day", re: /\bnational\s+dough?nut\s+day\b/i },
  { key: "national-hot-dog-day", label: "National Hot Dog Day", re: /\bnational\s+hot\s*dog\s+day\b/i },
  { key: "national-pizza-day", label: "National Pizza Day", re: /\bnational\s+pizza\s+day\b/i },
  { key: "national-burger-day", label: "National Burger Day", re: /\bnational\s+(?:cheese)?burger\s+day\b/i },
  { key: "national-taco-day", label: "National Taco Day", re: /\bnational\s+taco\s+day\b/i },
  { key: "national-coffee-day", label: "National Coffee Day", re: /\bnational\s+coffee\s+day\b/i },
  { key: "national-fry-day", label: "National French Fry Day", re: /\bnational\s+(?:french\s+)?fry\s+day\b/i },
  { key: "national-ice-cream-day", label: "National Ice Cream Day", re: /\bnational\s+ice\s+cream\s+day\b/i },
  { key: "national-wing-day", label: "National Chicken Wing Day", re: /\bnational\s+(?:chicken\s+)?wing\s+day\b/i },
  { key: "national-cookie-day", label: "National Cookie Day", re: /\bnational\s+(?:chocolate\s+chip\s+)?cookie\s+day\b/i },
  { key: "national-sandwich-day", label: "National Sandwich Day", re: /\bnational\s+(?:fried\s+chicken\s+)?sandwich\s+day\b/i },
  { key: "pi-day", label: "Pi Day ($3.14 Pizza Deals)", re: /\bpi\s+day\b/i },
  { key: "black-friday", label: "Black Friday Fast-Food Deals", re: /\bblack\s+friday\b/i },
  { key: "cyber-monday", label: "Cyber Monday Fast-Food Deals", re: /\bcyber\s+monday\b/i },
  { key: "free-cone-day", label: "Free Cone Day", re: /\bfree\s+cone\s+day\b/i },
  { key: "free-slurpee-day", label: "7-Eleven Day", re: /\b(?:7-eleven\s+day|free\s+slurpee\s+day)\b/i },
  { key: "cinco-de-mayo", label: "Cinco de Mayo Deals", re: /\bcinco\s+de\s+mayo\b/i },
  { key: "super-bowl", label: "Super Bowl Food Deals", re: /\bsuper\s+bowl\b/i },
  { key: "halloween", label: "Halloween Fast-Food Deals", re: /\bhalloween\b/i },
  { key: "valentines-day", label: "Valentine's Day Food Deals", re: /\bvalentine'?s\s+day\b/i },
];

export function todayEasternDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function currentEasternHour(now = new Date()) {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    hour12: false,
  }).format(now);
  const parsed = Number.parseInt(hourStr, 10);
  return Number.isFinite(parsed) ? parsed % 24 : now.getUTCHours();
}

function formatBrandMentions(items, max = 3) {
  const seen = new Set();
  const labels = [];
  for (const item of items) {
    if (!item.brandSlug || item.brandSlug === "industry-wire") continue;
    if (seen.has(item.brandSlug)) continue;
    seen.add(item.brandSlug);
    labels.push(BRAND_HANDLES[item.brandSlug] || item.brand);
    if (labels.length >= max) break;
  }
  return labels;
}

export function isTrendOnCooldown(candidate, firedAlerts = [], now = new Date()) {
  const trendKey = typeof candidate === "string" ? candidate : candidate.trendKey;
  const trendType = typeof candidate === "string" ? "holiday" : candidate.trendType;
  const todayEt = todayEasternDate(now);
  const cooldownMs =
    trendType === "holiday"
      ? HOLIDAY_COOLDOWN_DAYS * 24 * 60 * 60 * 1000
      : WAVE_COOLDOWN_HOURS * 60 * 60 * 1000;
  const cutoffMs = now.getTime() - cooldownMs;
  return firedAlerts.some((alert) => {
    if (!alert) return false;
    if (alert.trendKey !== trendKey) return false;
    if (alert.date === todayEt) return true;
    const firedMs = Date.parse(alert.firedAt || alert.date || "");
    return Number.isFinite(firedMs) && firedMs >= cutoffMs;
  });
}

function collectCandidateImages(items) {
  const seen = new Set();
  const urls = [];
  for (const item of items) {
    const img = typeof item?.image === "string" ? item.image.trim() : "";
    if (!img || !img.startsWith("https://") || seen.has(img)) continue;
    seen.add(img);
    urls.push(img);
  }
  return urls;
}

function buildSpecificTrendHighlights(items = [], limit = 3) {
  const seenBrands = new Set();
  const bullets = [];
  for (const item of items) {
    const slug = item.brandSlug || "";
    if (slug && slug !== "industry-wire" && seenBrands.has(slug)) continue;
    if (slug) seenBrands.add(slug);
    const cleanTitle = String(item.title || "")
      .replace(/\s+[-–—]\s+[A-Za-z0-9 .,'&|]+$/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleanTitle) continue;
    const shortTitle =
      cleanTitle.length > 78 ? `${cleanTitle.slice(0, 77).trimEnd()}…` : cleanTitle;
    const brand =
      item.brand && !/wire|desk/i.test(item.brand) ? item.brand.trim() : "";
    const line =
      brand && !shortTitle.toLowerCase().includes(brand.toLowerCase())
        ? `• ${brand}: ${shortTitle}`
        : `• ${shortTitle}`;
    bullets.push(line);
    if (bullets.length >= limit) break;
  }
  return bullets;
}

export function detectSameDayTrends(items = [], now = new Date(), { isItemCovered = null } = {}) {
  const cutoffMs = now.getTime() - TREND_WINDOW_MS;
  const recentItems = items.filter((item) => {
    const titleAndExcerpt = `${item.title || ""} ${item.excerpt || ""}`;
    if (NON_FOOD_RETAIL_REGEX.test(item.title || "")) return false;
    if (AMBULANCE_CHASING_REGEX.test(titleAndExcerpt)) return false;
    if (B2B_AND_FLUFF_REGEX.test(titleAndExcerpt)) return false;
    const ts = Date.parse(item.publishedAt);
    if (!Number.isFinite(ts) || ts < cutoffMs) return false;
    if (typeof isItemCovered === "function" && isItemCovered(item)) return false;
    return true;
  });

  const candidates = [];

  // 1. Same-day National Food Holiday / Major Shopping Day (strictly > 2 fresh items)
  for (const holiday of FOOD_HOLIDAY_PATTERNS) {
    const matches = recentItems.filter((i) =>
      holiday.re.test(`${i.title || ""} ${i.excerpt || ""}`)
    );
    if (matches.length > 2) {
      const highlights = buildSpecificTrendHighlights(matches, 3);
      const highlightBlock = highlights.length > 0 ? `\n\n${highlights.join("\n")}` : "";
      candidates.push({
        trendKey: holiday.key,
        trendType: "holiday",
        category: "Special Day",
        label: holiday.label,
        brandSlugs: [...new Set(matches.map((i) => i.brandSlug).filter(Boolean))],
        candidateImages: collectCandidateImages(matches),
        matchedItems: matches.slice(0, 8),
        caption: `🎉 ${holiday.label} deals are live today:${highlightBlock}\n\nFull list, promo codes & direct links:\nhttps://eatbrandbite.com/?type=Deal#feed`,
      });
    }
  }

  // 2. Heavy Sales Wave (>= 5 distinct brands running Deals in last 36h)
  const recentDeals = recentItems.filter((i) => i.type === "Deal");
  const distinctDealBrands = new Set(
    recentDeals
      .map((i) => i.brandSlug)
      .filter((s) => s && s !== "industry-wire")
  );
  if (distinctDealBrands.size >= 5) {
    const highlights = buildSpecificTrendHighlights(recentDeals, 3);
    const highlightBlock = highlights.length > 0 ? `\n\n${highlights.join("\n")}` : "";
    candidates.push({
      trendKey: "sales-wave",
      trendType: "sales-wave",
      category: "Deals",
      label: `Heavy Fast-Food Deal Wave (${distinctDealBrands.size} chains)`,
      brandSlugs: [...distinctDealBrands],
      candidateImages: collectCandidateImages(recentDeals),
      matchedItems: recentDeals.slice(0, 8),
      caption: `💸 ${distinctDealBrands.size} chains have live deals today:${highlightBlock}\n\nAll ${distinctDealBrands.size} deals, dates & brand links:\nhttps://eatbrandbite.com/?type=Deal#feed`,
    });
  }

  // 3. Single-Category Industry Blitz (>= 3 distinct brands in the SAME category running deals/LTOs)
  const byCategory = new Map();
  for (const item of recentItems) {
    if (item.type !== "Deal" && item.type !== "Limited-Time Offer") continue;
    if (!item.brandSlug || item.brandSlug === "industry-wire") continue;
    if (!byCategory.has(item.category)) byCategory.set(item.category, []);
    byCategory.get(item.category).push(item);
  }
  for (const [category, list] of byCategory.entries()) {
    const uniqueBrands = new Set(list.map((i) => i.brandSlug));
    if (uniqueBrands.size >= 3) {
      const highlights = buildSpecificTrendHighlights(list, 3);
      const highlightBlock = highlights.length > 0 ? `\n\n${highlights.join("\n")}` : "";
      const catSlug = category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      candidates.push({
        trendKey: `category-blitz-${catSlug}`,
        trendType: "category-blitz",
        category,
        label: `${category} Blitz (${uniqueBrands.size} brands)`,
        brandSlugs: [...uniqueBrands],
        candidateImages: collectCandidateImages(list),
        matchedItems: list.slice(0, 8),
        caption: `✨ ${uniqueBrands.size} fresh ${category} drops live today:${highlightBlock}\n\nFull details & live tracker:\nhttps://eatbrandbite.com/?type=Deal#feed`,
      });
    }
  }

  return candidates;
}

export function pickEligibleTrend(
  items = [],
  firedAlerts = [],
  excludeTrendKeys = new Set(),
  now = new Date(),
  options = {}
) {
  const candidates = detectSameDayTrends(items, now, options);
  return (
    candidates.find(
      (c) =>
        !excludeTrendKeys.has(c.trendKey) &&
        !isTrendOnCooldown(c, firedAlerts, now)
    ) || null
  );
}

// Allow standalone CLI inspection (`node scripts/detect-same-day-trends.mjs --dry-run`)
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  (async () => {
    const feed = JSON.parse(await fs.readFile(FEED_PATH, "utf8"));
    const history = JSON.parse(
      await fs.readFile(HISTORY_PATH, "utf8").catch(() => '{"firedAlerts":[],"dailyPosts":[]}')
    );
    const firedAlerts = Array.isArray(history.firedAlerts) ? history.firedAlerts : [];
    const trend = pickEligibleTrend(feed.items || [], firedAlerts);
    if (!trend) {
      console.log("ℹ️  No eligible special day, >=5-brand deal wave, or 3-brand category blitz detected.");
      return;
    }
    console.log(`\n🚨 Eligible Special Day / Trend: ${trend.label} (${trend.trendKey})`);
    console.log(`---\n${trend.caption}\n---`);
    console.log("ℹ️  Note: Same-day trend posting is now merged into scripts/queue-buffer.mjs (social-queue.yml).");
  })().catch((err) => {
    console.error("❌ Same-day trend detector error:", err.message);
    process.exit(1);
  });
}
