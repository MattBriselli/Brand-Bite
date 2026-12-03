#!/usr/bin/env node
/**
 * Automated Weekly Poll Generator for BrandBite.
 *
 * Checks if an open `weekly` poll already exists (either hand-crafted in
 * `src/data/polls.ts` or auto-generated in `src/data/generated-polls.json`).
 * If none is open (or `--force` is passed), selects the top 4 distinct-brand
 * menu/snack drops from the past 7 days using `src/data/live-feed.json` plus
 * live reader engagement from `https://api.eatbrandbite.com/trending?hours=168`,
 * and prepends a fresh 7-day Weekly Poll to `src/data/generated-polls.json`.
 *
 * Usage:
 *   node scripts/generate-weekly-poll.mjs             # Generate only if no open weekly poll
 *   node scripts/generate-weekly-poll.mjs --dry-run   # Preview without writing
 *   node scripts/generate-weekly-poll.mjs --force     # Generate even if a weekly poll is open
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const LIVE_FEED_PATH = path.join(ROOT, "src/data/live-feed.json");
const MANUAL_POLLS_PATH = path.join(ROOT, "src/data/polls.ts");
const GENERATED_POLLS_PATH = path.join(ROOT, "src/data/generated-polls.json");
const TRENDING_API_URL = "https://api.eatbrandbite.com/trending?hours=168";

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const FORCE = args.has("--force");

const GENERIC_BRAND_SLUGS = new Set([
  "",
  "various",
  "multiple",
  "fast-food",
  "grocery",
  "snacks",
  "general",
  "other",
  "unknown",
  "industry-wire",
  "snack-wire",
  "brandbite",
]);

const EXCLUDE_TITLE_RE =
  /\b(earnings|revenue|quarter|q[1-4]\b|ceo|cfo|executive|lawsuit|sued|settlement|recall|recalled|listeria|salmonella|bankrupt|bankruptcy|chapter 11|closing|shuttering|closures|layoffs|franchisee|stock|shares|investor|ipo|acquisition|acquired|merger|store count|sec filing|union|strike|boycott|health inspection|rat|roach|mold)\b/i;

const LISTICLE_RE =
  /^(\d+\s+\S+|every\s+.+\s+ranked|we tried\s+(every|all)|all\s+the\s+new|ranked:|ranking\s+|the\s+\d+\s+(best|worst))/i;

const LAUNCH_SIGNAL_RE =
  /\b(new|launches?|launching|debuts?|debuting|returns?|returning|brings? back|introduces?|introducing|releases?|releasing|drops?|dropping|unveils?|limited[- ]time|seasonal|holiday|collab|collaboration|flavor|menu|meal|box|bucket|bundle|combo|exclusive|officially)\b/i;

const QUESTION_TEMPLATES = [
  "Which new drop this week are you trying first?",
  "Which menu or snack launch this week wins your vote?",
  "You can only grab one of this week’s drops — which is it?",
  "Which new release this week is going straight to the top of your list?",
];

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function formatMonthDay(date) {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatFullDate(date) {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatDateRangeBadge(startDate, endDate) {
  const startMonth = startDate.toLocaleDateString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  const endMonth = endDate.toLocaleDateString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  const startDay = startDate.getUTCDate();
  const endDay = endDate.getUTCDate();
  if (startMonth === endMonth) {
    return `Weekly Poll • ${startMonth} ${startDay}–${endDay}`;
  }
  return `Weekly Poll • ${startMonth} ${startDay}–${endMonth} ${endDay}`;
}

function getIsoWeekNumber(date) {
  const tmp = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp - yearStart) / 86400000 + 1) / 7);
}

function pickEmoji(item) {
  const text = `${item.title || ""} ${item.category || ""} ${(item.tags || []).join(" ")}`.toLowerCase();
  if (/\b(doughnut|donut|krispy kreme|dunkin)\b/.test(text)) return "🍩";
  if (/\b(coffee|latte|espresso|matcha|cold brew|frappuccino|starbucks|dutch bros|tea)\b/.test(text)) return "☕";
  if (/\b(pizza|calzone|breadstick|domino|pizza hut|little caesars|papa john)\b/.test(text)) return "🍕";
  if (/\b(taco|burrito|quesadilla|nacho|chalupa|crunchwrap|chipotle|taco bell|del taco)\b/.test(text)) return "🌮";
  if (/\b(fries|fry|tots|hash brown|onion ring)\b/.test(text)) return "🍟";
  if (/\b(chicken|wings?|nuggets?|tenders?|strips?|popeyes|chick-fil-a|kfc|wingstop|raising cane)\b/.test(text)) return "🍗";
  if (/\b(burger|whopper|big mac|cheeseburger|sandwich|sub|melt|slider|mcdonald|wendy|burger king|culver|shake shack|in-n-out|five guys)\b/.test(text)) return "🍔";
  if (/\b(ice cream|mcflurry|frosty|blizzard|gelato|sundae|milkshake|shake|pint|ben & jerry|dairy queen|baskin)\b/.test(text)) return "🍦";
  if (/\b(cookie|brownie|cake|pie|oreo|crumbl|cinnamon roll|churro|pastry|candy|chocolate|reese|hershey|m&m)\b/.test(text)) return "🍪";
  if (/\b(soda|cola|pepsi|coke|mountain dew|dr pepper|sprite|fanta|energy drink|lemonade|slush|boba|drink|beverage)\b/.test(text)) return "🥤";
  if (/\b(chips?|doritos|lays|cheetos|pringles|pretzel|popcorn|crackers?|cheez-it|goldfish|takis|snack)\b/.test(text)) return "🥨";
  if (/\b(breakfast|pancake|waffle|bagel|biscuit|egg|bacon|sausage|cereal)\b/.test(text)) return "🥞";
  if (/\b(ramen|noodle|soup|pasta|mac and cheese|mac & cheese)\b/.test(text)) return "🍜";
  if (/\b(trader joe|aldi|costco|sam'?s club|food court|walmart|target|grocery|frozen)\b/.test(text)) return "🛒";
  return "✨";
}

function cleanOptionLabel(item) {
  let title = String(item.title || "")
    .replace(/\s+/g, " ")
    .replace(/^(review|news|sighting|spotted|report|update|deal|fast food|grocery|snack)\s*:\s*/i, "")
    .replace(/\s*[\|–—-]\s*(brand eating|foodbeast|chew boom|delish|mashed|sporked|tasting table|eat this|nosh|qsr magazine).*$/i, "")
    .trim();

  // Trim trailing editorial sub-clauses (" — And One Treat...", ", Plans ...") when long
  if (title.length > 56 && /\s+—\s+/.test(title)) {
    const beforeDash = title.split(/\s+—\s+/)[0].trim();
    if (beforeDash.length >= 24) title = beforeDash;
  }

  const brand = String(item.brand || "").trim();
  const hasBrand =
    brand &&
    title.toLowerCase().includes(brand.toLowerCase().replace(/['’]/g, "")) ||
    (brand && title.toLowerCase().includes(brand.toLowerCase()));

  if (brand && !hasBrand) {
    title = `${brand}: ${title}`;
  }

  const MAX_LEN = 64;
  if (title.length > MAX_LEN) {
    const cut = title.slice(0, MAX_LEN - 1);
    const lastSpace = cut.lastIndexOf(" ");
    title = (lastSpace > 24 ? cut.slice(0, lastSpace) : cut).replace(/[,:;–—-]+$/, "").trim() + "…";
  }
  return title;
}

function findOpenManualWeeklyPoll(nowMs) {
  if (!fs.existsSync(MANUAL_POLLS_PATH)) return null;
  const src = fs.readFileSync(MANUAL_POLLS_PATH, "utf8");
  // Parse simple object blocks inside MANUAL_POLLS for id, kind, and closesAt
  const blockRe =
    /id:\s*"([^"]+)"[\s\S]*?kind:\s*"([^"]+)"[\s\S]*?closesAt:\s*"([^"]+)"/g;
  let match;
  while ((match = blockRe.exec(src)) !== null) {
    const [, id, kind, closesAt] = match;
    if (kind === "weekly") {
      const closeTs = Date.parse(closesAt);
      if (Number.isFinite(closeTs) && closeTs > nowMs) {
        return { id, closesAt, source: "manual" };
      }
    }
  }
  return null;
}

function readGeneratedPolls() {
  if (!fs.existsSync(GENERATED_POLLS_PATH)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(GENERATED_POLLS_PATH, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchTrendingMap() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(TRENDING_API_URL, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return new Map();
    const data = await res.json();
    const map = new Map();
    const rows = Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.trending)
      ? data.trending
      : [];
    for (const row of rows) {
      const key = row.articleId || row.id;
      if (!key) continue;
      const engagement =
        Number(row.clicks || 0) * 1.5 +
        Number(row.upvotes || 0) * 3 +
        Number(row.reactions || 0) * 2 +
        Number(row.comments || 0) * 4 +
        Number(row.score || 0);
      map.set(key, engagement);
    }
    return map;
  } catch {
    return new Map();
  }
}

function pickTopDrops(items, trendingMap, nowMs, recentBrandSlugs) {
  const windows = [7, 14, 30];
  for (const days of windows) {
    const cutoff = nowMs - days * 24 * 60 * 60 * 1000;
    const recent = items.filter((item) => {
      const ts = Date.parse(item.publishedAt);
      if (!Number.isFinite(ts) || ts < cutoff) return false;
      const slug = String(item.brandSlug || "").toLowerCase().trim();
      if (!slug || GENERIC_BRAND_SLUGS.has(slug)) return false;
      const title = String(item.title || "").trim();
      if (title.length < 12) return false;
      if (EXCLUDE_TITLE_RE.test(title)) return false;
      if (LISTICLE_RE.test(title)) return false;
      return true;
    });

    // Group by brandSlug to measure cross-source buzz
    const byBrand = new Map();
    for (const item of recent) {
      const slug = item.brandSlug.toLowerCase();
      if (!byBrand.has(slug)) byBrand.set(slug, []);
      byBrand.get(slug).push(item);
    }

    const brandCandidates = [];
    for (const [slug, brandItems] of byBrand.entries()) {
      const uniqueSources = new Set(brandItems.map((i) => i.sourceId)).size;
      // Score each item for this brand and pick its best representative headline
      let bestItem = null;
      let bestItemScore = -Infinity;
      let totalEngagement = 0;

      for (const item of brandItems) {
        const eng = trendingMap.get(item.id) || 0;
        totalEngagement += eng;
        const ageHours = Math.max(0, (nowMs - Date.parse(item.publishedAt)) / 3600000);
        const recencyBonus = Math.max(0, 24 - ageHours / 8); // up to +24 for very fresh items
        const typeBonus =
          item.type === "Limited-Time Offer"
            ? 22
            : item.isCrossover
            ? 20
            : item.type === "News"
            ? 14
            : item.type === "Review"
            ? 6
            : 4;
        const launchBonus = LAUNCH_SIGNAL_RE.test(item.title || "") ? 15 : 0;
        const imageBonus = item.image ? 4 : 0;
        const itemScore = eng * 2 + recencyBonus + typeBonus + launchBonus + imageBonus;

        if (itemScore > bestItemScore) {
          bestItemScore = itemScore;
          bestItem = item;
        }
      }

      if (!bestItem) continue;

      // Slight variety nudge if a brand appeared in last week's poll
      const repeatPenalty = recentBrandSlugs.has(slug) ? -12 : 0;
      const multiSourceBonus = (uniqueSources - 1) * 18;
      const brandScore = bestItemScore + multiSourceBonus + totalEngagement + repeatPenalty;

      brandCandidates.push({
        slug,
        item: bestItem,
        score: brandScore,
        uniqueSources,
      });
    }

    brandCandidates.sort((a, b) => b.score - a.score);

    if (brandCandidates.length >= 4) {
      return brandCandidates.slice(0, 4);
    }
  }
  return [];
}

async function main() {
  const now = new Date();
  const nowMs = now.getTime();

  const generatedPolls = readGeneratedPolls();
  const openManual = findOpenManualWeeklyPoll(nowMs);
  const openGenerated = generatedPolls.find(
    (p) => p && p.kind === "weekly" && Date.parse(p.closesAt) > nowMs
  );

  if (!FORCE && (openManual || openGenerated)) {
    const active = openManual || openGenerated;
    console.log(
      `✅ Active weekly poll already open (${active.id}, closes ${active.closesAt}). Nothing to generate.`
    );
    return;
  }

  if (!fs.existsSync(LIVE_FEED_PATH)) {
    console.error(`❌ Missing ${LIVE_FEED_PATH}`);
    process.exit(1);
  }

  const liveFeed = JSON.parse(fs.readFileSync(LIVE_FEED_PATH, "utf8"));
  const items = Array.isArray(liveFeed.items) ? liveFeed.items : [];
  const trendingMap = await fetchTrendingMap();

  const lastPoll = generatedPolls[0];
  const recentBrandSlugs = new Set(
    (lastPoll?.options || []).map((o) => String(o.brandSlug || "").toLowerCase()).filter(Boolean)
  );

  const winners = pickTopDrops(items, trendingMap, nowMs, recentBrandSlugs);
  if (winners.length < 4) {
    console.error(`❌ Could not find 4 distinct brand drops (found ${winners.length}).`);
    process.exit(1);
  }

  const startDate = now;
  const endDate = new Date(nowMs + 7 * 24 * 60 * 60 * 1000);
  endDate.setUTCHours(23, 59, 59, 0);

  const isoDay = startDate.toISOString().slice(0, 10);
  const pollId = `weekly-${isoDay}-drops`;
  const weekNum = getIsoWeekNumber(startDate);
  const month = startDate.getUTCMonth(); // 0-indexed

  let question = QUESTION_TEMPLATES[weekNum % QUESTION_TEMPLATES.length];
  if (month === 11 || (month === 10 && startDate.getUTCDate() >= 20)) {
    question = "Which holiday drop this week are you grabbing first?";
  } else if (month === 9) {
    question = "Which fall or Halloween drop this week wins your vote?";
  }

  const options = winners.map(({ slug, item }) => ({
    id: `${slug}-${slugify(item.title).slice(0, 20) || "drop"}`,
    label: cleanOptionLabel(item),
    emoji: pickEmoji(item),
    brandSlug: slug,
  }));

  const newPoll = {
    id: pollId,
    kind: "weekly",
    badge: formatDateRangeBadge(startDate, endDate),
    question,
    subtitle:
      "Cast your vote in this week’s BrandBite Weekly Poll — tallies update live right here.",
    options,
    publishedAt: startDate.toISOString(),
    publishedFormatted: formatFullDate(startDate),
    closesAt: endDate.toISOString(),
    featured: true,
    relatedHref: "/live",
    relatedLabel: "See Live Feed",
  };

  if (DRY_RUN) {
    console.log("🧪 [DRY RUN] Generated Weekly Poll:\n");
    console.log(JSON.stringify(newPoll, null, 2));
    return;
  }

  // Demote `featured` on previously generated polls while preserving full archive history
  const updatedPolls = [
    newPoll,
    ...generatedPolls
      .filter((p) => p && p.id !== pollId)
      .map((p) => ({ ...p, featured: false })),
  ];

  fs.writeFileSync(
    GENERATED_POLLS_PATH,
    JSON.stringify(updatedPolls, null, 2) + "\n",
    "utf8"
  );

  console.log(
    `🗳️ Generated Weekly Poll "${newPoll.id}" (${newPoll.badge}) with ${options.length} options -> ${path.relative(ROOT, GENERATED_POLLS_PATH)}`
  );
}

main().catch((err) => {
  console.error("❌ Weekly poll generation failed:", err);
  process.exit(1);
});
