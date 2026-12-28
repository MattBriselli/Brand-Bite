import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FEED_PATH = path.join(ROOT, "src/data/live-feed.json");
const ARTICLES_PATH = path.join(ROOT, "src/data/articles.ts");
const AUTO_ORIGINALS_PATH = path.join(ROOT, "src/data/auto-originals.json");
const SPECIALS_PATH = path.join(ROOT, "src/data/weekly-specials.ts");
const CATALOGS_PATH = path.join(ROOT, "src/data/brand-catalogs.ts");
const POLLS_PATH = path.join(ROOT, "src/data/polls.ts");
const GENERATED_POLLS_PATH = path.join(ROOT, "src/data/generated-polls.json");
const PUBLIC_DIR = path.join(ROOT, "public");
const SITE_URL = "https://eatbrandbite.com";

function parseBrandCatalogs(src) {
  const catalogs = [];
  if (!src) return catalogs;
  const blocks = src.split(/\n {2}(?:"?[a-z0-9-]+"?:\s*\{\n {4}brandSlug:)/).slice(1);
  // Simpler robust split directly on `    brandSlug:` markers
  const rawChunks = src.split(/\n {4}brandSlug:\s*"/).slice(1);
  void blocks;
  for (const chunk of rawChunks) {
    const brandSlug = chunk.match(/^([^"]+)"/)?.[1] || "";
    const brandName = chunk.match(/brandName:\s*"([^"]+)"/)?.[1] || "";
    const catalogId = chunk.match(/catalogId:\s*"([^"]+)"/)?.[1] || "";
    const title = chunk.match(/title:\s*"([^"]+)"/)?.[1] || "";
    const subtitleMatch = chunk.match(/subtitle:\s*(?:\n\s*)?"((?:[^"\\]|\\.)*)"/);
    const subtitle = subtitleMatch ? subtitleMatch[1].replace(/\\"/g, '"') : "";
    const officialMenuUrl = chunk.match(/officialMenuUrl:\s*"([^"]+)"/)?.[1] || "";
    const dairyMatch = chunk.match(/dairyFreeNote:\s*(?:\n\s*)?"((?:[^"\\]|\\.)*)"/);
    const dairyFreeNote = dairyMatch ? dairyMatch[1].replace(/\\"/g, '"') : "";
    const lastVerifiedAt = chunk.match(/lastVerifiedAt:\s*"([^"]+)"/)?.[1] || "";

    const itemsSection = chunk.split(/items:\s*\[/)[1] || "";
    const itemChunks = itemsSection.split(/\n {6}\{\n {8}slug:\s*"/).slice(1);
    const readStr = (srcText, field) => {
      const m = srcText.match(
        new RegExp(`${field}:\\s*(?:\\n\\s*)?(?:"((?:[^"\\\\]|\\\\.)*)"|'((?:[^'\\\\]|\\\\.)*)')`)
      );
      const raw = m ? m[1] ?? m[2] ?? "" : "";
      return raw.replace(/\\"/g, '"').replace(/\\'/g, "'");
    };
    const items = [];
    for (const ic of itemChunks) {
      const slug = ic.match(/^([^"]+)"/)?.[1] || "";
      const name = readStr(ic, "name");
      const group = readStr(ic, "group");
      const status = readStr(ic, "status") || "permanent";
      const windowLabel = readStr(ic, "windowLabel") || null;
      const archivedAt = readStr(ic, "archivedAt") || null;
      const productUrl = readStr(ic, "productUrl") || null;
      const summary = readStr(ic, "summary");
      const dairyFree = /dairyFree:\s*true/.test(ic);
      const oatMilk = /oatMilk:\s*true/.test(ic);
      const vegan = /vegan:\s*true/.test(ic);
      const glutenFree = /glutenFree:\s*true/.test(ic);
      const altMilk = readStr(ic, "altMilk") || null;
      if (slug && name) {
        items.push({
          slug,
          name,
          group,
          status,
          ...(windowLabel ? { windowLabel } : {}),
          ...(archivedAt ? { archivedAt } : {}),
          ...(productUrl ? { productUrl } : {}),
          summary,
          dairyFree,
          oatMilk,
          ...(vegan ? { vegan } : {}),
          ...(glutenFree ? { glutenFree } : {}),
          ...(altMilk ? { altMilk } : {}),
        });
      }
    }

    if (brandSlug && brandName && items.length > 0) {
      catalogs.push({
        brandSlug,
        brandName,
        catalogId,
        url: `${SITE_URL}/brands/${brandSlug}#menu-tracker`,
        title,
        subtitle,
        officialMenuUrl,
        dairyFreeNote,
        lastVerifiedAt,
        itemCount: items.length,
        items,
      });
    }
  }
  return catalogs;
}

function parseManualPolls(src) {
  const blockMatch = src.match(
    /export const MANUAL_POLLS:\s*BrandPoll\[\]\s*=\s*\[([\s\S]*?)\n\];/
  );
  if (!blockMatch) return [];
  const block = blockMatch[1];

  const polls = [];
  // Match top-level poll objects (2-space indented `{` followed by 4-space `id:`)
  const pollStartRe = /\n {2}\{\n {4}id:\s*"([^"]+)"/g;
  let m;
  const starts = [];
  while ((m = pollStartRe.exec(block)) !== null) {
    starts.push({ id: m[1], index: m.index });
  }

  for (let i = 0; i < starts.length; i++) {
    const startIdx = starts[i].index;
    const endIdx = i + 1 < starts.length ? starts[i + 1].index : block.length;
    const chunk = block.slice(startIdx, endIdx);
    const id = starts[i].id;
    const kind = chunk.match(/kind:\s*"([^"]+)"/)?.[1] || "weekly";
    const badge = chunk.match(/badge:\s*"([^"]+)"/)?.[1] || "Poll";
    const question = chunk.match(/question:\s*"([^"]+)"/)?.[1] || "";
    const closesAt = chunk.match(/closesAt:\s*"([^"]+)"/)?.[1] || "";
    const optionsBlock = chunk.match(/options:\s*\[([\s\S]*?)\n {4}\],/)?.[1] || "";
    const optionIds = Array.from(optionsBlock.matchAll(/id:\s*"([^"]+)"/g)).map(
      (o) => o[1]
    );
    const optionLabels = Array.from(optionsBlock.matchAll(/label:\s*"([^"]+)"/g)).map(
      (o) => o[1]
    );
    if (id && closesAt && optionIds.length > 0) {
      polls.push({ id, kind, badge, question, closesAt, optionIds, optionLabels });
    }
  }
  return polls;
}

function escapeXml(str = "") {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function parseArticles(src) {
  const blockMatch = src.match(
    /export const ARTICLES:\s*Article\[\]\s*=\s*\[([\s\S]*?)\n\];/
  );
  if (!blockMatch) return [];
  const block = blockMatch[1];

  const articles = [];
  const slugRegex = /slug:\s*"([^"]+)"/g;
  let m;
  const starts = [];
  while ((m = slugRegex.exec(block)) !== null) {
    starts.push({ slug: m[1], index: m.index });
  }

  for (let i = 0; i < starts.length; i++) {
    const startIdx = Math.max(0, starts[i].index - 60);
    const endIdx = i + 1 < starts.length ? starts[i + 1].index : block.length;
    const chunk = block.slice(startIdx, endIdx);

    const slug = starts[i].slug;
    const title = chunk.match(/title:\s*(?:\n\s*)?"([^"]+)"/)?.[1] || "";
    const type = chunk.match(/type:\s*"([^"]+)"/)?.[1] || "News";
    const author = chunk.match(/author:\s*"([^"]+)"/)?.[1] || "BrandBite Desk";
    const brand = chunk.match(/brand:\s*"([^"]+)"/)?.[1] || "BrandBite";
    const category = chunk.match(/category:\s*"([^"]+)"/)?.[1] || "Food";
    const publishedAt = chunk.match(/publishedAt:\s*"([^"]+)"/)?.[1] || "";
    const excerpt = chunk.match(/excerpt:\s*(?:\n\s*)?"([^"]+)"/)?.[1] || "";
    const image = chunk.match(/image:\s*"([^"]+)"/)?.[1] || null;
    const dealCode = chunk.match(/dealCode:\s*"([^"]+)"/)?.[1] || null;
    const endDate =
      chunk.match(/endDate:\s*"([^"]+)"/)?.[1] ||
      chunk.match(/ltoEndDate:\s*"([^"]+)"/)?.[1] ||
      null;
    const reviewRatingMatch = chunk.match(/review:\s*\{[\s\S]*?rating:\s*([0-9.]+)/);
    const reviewVerdictMatch = chunk.match(/review:\s*\{[\s\S]*?verdict:\s*"([^"]+)"/);
    const reviewPriceMatch = chunk.match(/review:\s*\{[\s\S]*?pricePaid:\s*"([^"]+)"/);
    const review = reviewRatingMatch
      ? {
          rating: Number(reviewRatingMatch[1]),
          verdict: reviewVerdictMatch?.[1] || "Worth Trying",
          pricePaid: reviewPriceMatch?.[1] || null,
        }
      : null;
    const tier =
      type === "Review" || review
        ? "EatBrandBite Review"
        : author === "EatBrandBite"
        ? "EatBrandBite Original"
        : "BrandBite Original";

    // Extract structured quickFacts.promoCodes entries
    const structuredCodesBlock = chunk.match(/promoCodes:\s*\[([\s\S]*?)\]/)?.[1] || "";
    const structuredCodes = Array.from(
      structuredCodesBlock.matchAll(/code:\s*"([^"]+)"/g)
    ).map((x) => x[1].trim());

    // Extract body paragraphs array from TypeScript source
    const bodyBlock = chunk.match(/body:\s*\[([\s\S]*?)\n {4}\],/)?.[1] || "";
    const body = Array.from(bodyBlock.matchAll(/^\s*"((?:[^"\\]|\\.)*)"\s*,?$/gm)).map(
      (b) => b[1].replace(/\\"/g, '"').replace(/\\n/g, "\n")
    );

    // Extract any inline `CODE` promo codes from body paragraphs
    const inlineCodes = Array.from(chunk.matchAll(/`([A-Z0-9]{4,16})`/g)).map(
      (x) => x[1]
    );
    const codes = Array.from(
      new Set([
        ...(dealCode ? [dealCode] : []),
        ...structuredCodes,
        ...inlineCodes,
      ])
    );

    if (title) {
      articles.push({
        slug,
        url: `${SITE_URL}/reviews/${slug}`,
        title,
        type,
        author,
        tier,
        ...(review ? { review } : {}),
        brand,
        category,
        publishedAt,
        endDate,
        excerpt,
        image: image
          ? image.startsWith("http")
            ? image
            : `${SITE_URL}${image.startsWith("/") ? image : `/${image}`}`
          : `${SITE_URL}/brandbite-avatar.png`,
        codes,
        body,
      });
    }
  }
  return articles;
}

function parseLatestMentionedDateMs(text, fallbackYear) {
  if (!text) return NaN;
  const monthMap = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  };
  const matches = Array.from(
    String(text).matchAll(
      /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z.]*\s+(\d{1,2})(?:,\s*(\d{4}))?/gi
    )
  );
  let latest = NaN;
  for (const m of matches) {
    const mon = monthMap[m[1].slice(0, 3).toLowerCase()];
    const day = Number(m[2]);
    const year = m[3] ? Number(m[3]) : fallbackYear;
    if (mon === undefined || !Number.isFinite(day) || !Number.isFinite(year)) continue;
    const ts = Date.UTC(year, mon, day, 23, 59, 59);
    if (!Number.isFinite(latest) || ts > latest) latest = ts;
  }
  return latest;
}

function isArticleDealExpired(article, nowMs) {
  const pubYear = Number(String(article.publishedAt || "").slice(0, 4)) || new Date(nowMs).getUTCFullYear();
  if (article.endDate) {
    const parsedEnd = parseLatestMentionedDateMs(article.endDate, pubYear);
    // Allow 8h buffer past UTC midnight for US Pacific timezones
    if (Number.isFinite(parsedEnd) && parsedEnd + 8 * 3600 * 1000 < nowMs) {
      return true;
    }
  }
  // Auto-retire single-day holiday sales (like Black Friday) more than 4 days after publication
  if (
    /black[- ]friday/i.test(article.slug || article.title) &&
    article.publishedAt
  ) {
    const pubTs = Date.parse(`${article.publishedAt}T12:00:00Z`);
    if (Number.isFinite(pubTs) && nowMs - pubTs > 4 * 24 * 3600 * 1000) {
      return true;
    }
  }
  return false;
}

function parseBrands(src) {
  const brands = [];
  const re = /"name":\s*"([^"]+)",\s*\n\s*"slug":\s*"([^"]+)",[\s\S]*?"segment":\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    brands.push({ name: m[1], slug: m[2], segment: m[3] });
  }
  return brands;
}

function parseSpecials(src) {
  const specials = [];
  const blocks = src.split(/\n  \{\n    id:\s*"/).slice(1);
  for (const b of blocks) {
    const id = b.match(/^([^"]+)"/)?.[1] || "";
    const brand = b.match(/brand:\s*"([^"]+)"/)?.[1] || "";
    const headline = b.match(/headline:\s*"([^"]+)"/)?.[1] || "";
    const windowLabel = b.match(/windowLabel:\s*"([^"]+)"/)?.[1] || "";
    const promoCode = b.match(/promoCode:\s*"([^"]+)"/)?.[1] || null;
    const menuUrl = b.match(/menuUrl:\s*"([^"]+)"/)?.[1] || `${SITE_URL}/specials`;
    const expiresAt = b.match(/expiresAt:\s*"([^"]+)"/)?.[1] || null;
    const flavorsBlock = b.match(/flavors:\s*\[([\s\S]*?)\]/)?.[1] || "";
    const flavors = Array.from(flavorsBlock.matchAll(/"([^"]+)"/g)).map((m) => m[1]);

    if (expiresAt && Date.parse(expiresAt) < Date.now()) continue;
    if (brand && headline) {
      specials.push({ id, brand, headline, windowLabel, promoCode, menuUrl, flavors });
    }
  }
  return specials;
}

async function main() {
  const nowMs = Date.now();
  const updatedDateIso = new Date(nowMs).toISOString().slice(0, 10);
  const [
    articlesSrc,
    autoOriginalsRaw,
    specialsSrc,
    catalogsSrc,
    feedRaw,
    pollsTsSrc,
    generatedPollsRaw,
  ] = await Promise.all([
    fs.readFile(ARTICLES_PATH, "utf8"),
    fs.readFile(AUTO_ORIGINALS_PATH, "utf8").catch(() => "[]"),
    fs.readFile(SPECIALS_PATH, "utf8").catch(() => ""),
    fs.readFile(CATALOGS_PATH, "utf8").catch(() => ""),
    fs.readFile(FEED_PATH, "utf8"),
    fs.readFile(POLLS_PATH, "utf8").catch(() => ""),
    fs.readFile(GENERATED_POLLS_PATH, "utf8").catch(() => "[]"),
  ]);
  const brandCatalogs = parseBrandCatalogs(catalogsSrc);
  const totalCatalogItems = brandCatalogs.reduce((sum, c) => sum + c.itemCount, 0);

  const handAuthored = parseArticles(articlesSrc);
  const autoOriginals = JSON.parse(autoOriginalsRaw || "[]").map((a) => {
    const sectionLines = Array.isArray(a.sections)
      ? a.sections.flatMap((sec) => {
          const lines = [];
          if (sec?.heading) lines.push(`**${sec.heading}**`);
          if (Array.isArray(sec?.tryItems) && sec.tryItems.length > 0) {
            lines.push(...sec.tryItems.map((i) => `- Worth Buying: ${i}`));
          }
          if (Array.isArray(sec?.skipItems) && sec.skipItems.length > 0) {
            lines.push(...sec.skipItems.map((i) => `- Skip: ${i}`));
          }
          if (Array.isArray(sec?.items) && sec.items.length > 0) {
            lines.push(...sec.items.map((i) => `- ${i}`));
          }
          return lines;
        })
      : [];
    const combinedBody = [
      ...(a.tldr ? [String(a.tldr)] : []),
      ...sectionLines,
      ...(Array.isArray(a.body) ? a.body.map(String) : []),
    ];
    const inlineCodes = combinedBody.flatMap((p) =>
      Array.from(String(p).matchAll(/`([A-Z0-9]{4,16})`/g)).map((x) => x[1])
    );
    const structuredCodes = (a.quickFacts?.promoCodes || []).map((c) =>
      String(c.code || "").trim()
    );
    const codes = Array.from(
      new Set([...(a.dealCode ? [a.dealCode] : []), ...structuredCodes, ...inlineCodes].filter(Boolean))
    );
    return {
      slug: a.slug,
      url: `${SITE_URL}/reviews/${a.slug}`,
      title: a.title,
      type: a.type || "News",
      brand: a.brand || "BrandBite",
      category: a.category || "Food",
      publishedAt: a.publishedAt || "",
      endDate: a.quickFacts?.endDate || a.ltoEndDate || null,
      excerpt: a.excerpt || "",
      image: a.image || null,
      codes,
      body: combinedBody,
    };
  });
  const seenSlugs = new Set();
  const articles = [...handAuthored, ...autoOriginals]
    .filter((a) => {
      if (!a.slug || seenSlugs.has(a.slug)) return false;
      seenSlugs.add(a.slug);
      return true;
    })
    .sort((a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")));

  const specials = parseSpecials(specialsSrc);
  const brands = parseBrands(articlesSrc);
  const nonFoodRe =
    /\b(?:tvs?|television|hisense|samsung|laptop|mattress|area rug|floral rug|angel reese|jensen huang|nvidia|lawsuit|franchisees?\s+acquire|acquires?\s+.*\s+units|to open(?: new)? .* store|opens?(?: doors to)? (?:new|".*") (?:store|location)|hiring starts|holiday decor|same-store sales|appoints?\s+[A-Z]|chief\s+(?:marketing|ai|executive|financial)\s+officer|cpg\s+(?:week|insider))\b/i;
  const feed = JSON.parse(feedRaw);
  const allCleanFeedItems = (feed.items || []).filter(
    (i) => !nonFoodRe.test(i.title || "")
  );
  const liveItems = allCleanFeedItems.slice(0, 50);
  const crossoverItems = allCleanFeedItems
    .filter((i) => Boolean(i.isCrossover))
    .slice(0, 12);

  // Merge manual + auto-generated polls
  const manualPolls = parseManualPolls(pollsTsSrc);
  let generatedPolls = [];
  try {
    const parsed = JSON.parse(generatedPollsRaw);
    if (Array.isArray(parsed)) {
      generatedPolls = parsed
        .filter((p) => p && p.id && p.closesAt && Array.isArray(p.options))
        .map((p) => ({
          id: String(p.id).toLowerCase(),
          kind: String(p.kind || "weekly"),
          badge: String(p.badge || "Weekly Poll"),
          question: String(p.question || ""),
          closesAt: String(p.closesAt),
          optionIds: p.options.map((o) => String(o.id).toLowerCase()).filter(Boolean),
          optionLabels: p.options.map((o) => String(o.label || o.id)).filter(Boolean),
        }));
    }
  } catch {
    generatedPolls = [];
  }
  const pollMap = new Map();
  for (const p of generatedPolls) pollMap.set(p.id, p);
  for (const p of manualPolls) {
    pollMap.set(p.id.toLowerCase(), {
      id: p.id.toLowerCase(),
      kind: p.kind,
      badge: p.badge,
      question: p.question,
      closesAt: p.closesAt,
      optionIds: p.optionIds.map((o) => o.toLowerCase()),
      optionLabels: p.optionLabels,
    });
  }
  const allPolls = Array.from(pollMap.values());
  const openPolls = allPolls.filter((p) => Date.parse(p.closesAt) > nowMs);
  const pollsManifest = allPolls.map((p) => ({
    id: p.id,
    closesAt: p.closesAt,
    optionIds: p.optionIds,
  }));

  // 1. Build public/llms.txt (AI Search / GEO / AEO primary markdown index)
  const activeCodes = [
    ...articles
      .filter((a) => !isArticleDealExpired(a, nowMs))
      .flatMap((a) =>
        a.codes.map((c) => `- \`${c}\` — featured in [${a.title}](${a.url})`)
      ),
    ...specials
      .filter((s) => Boolean(s.promoCode))
      .map((s) => `- \`${s.promoCode}\` — **${s.brand}** (${s.headline}) — ${SITE_URL}/specials`),
  ];

  const llmsLines = [
    "# BrandBite (eatbrandbite.com)",
    "",
    `> Updated ${updatedDateIso} (Live). Fast-food menu news, personalized brand following & drop alerts, ${brandCatalogs.length} interactive Brand Menu Trackers (${totalCatalogItems} verified flavors & dairy-free/oat-milk notes), weekly rotating Specials On Now, verified Deals & Promo Codes, Brand Crossovers & Collabs, Weekly Polls, shareable Taste Profiles & Taste Twins, and full-context BrandBite Originals (including The Daily Bite roundups) across ${brands.length} U.S. chains and snack brands. Zero calorie counting; zero fabricated reviews.`,
    "",
    "## Key Links & Machine-Readable Feeds",
    `- **Homepage (Personal Brand Hub, Specials, Weekly Poll & Trending Feed)**: ${SITE_URL}/`,
    `- **Live Fast-Food & Snack Wire (+ Trending Now)**: ${SITE_URL}/live`,
    `- **Deals & Verified Promo Codes**: ${SITE_URL}/deals`,
    `- **Interactive Menu Trackers Hub (${brandCatalogs.length} Brands, ${totalCatalogItems} Items)**: ${SITE_URL}/trackers`,
    `- **Specials On Now (Weekly & Monthly Rotating Menus)**: ${SITE_URL}/specials`,
    `- **Weekly Polls & Community Matchups**: ${SITE_URL}/polls`,
    `- **Brand Crossovers & Collabs Tracker**: ${SITE_URL}/crossovers`,
    `- **BrandBite Originals (Full-Context Guides, The Daily Bite & Taste Tests)**: ${SITE_URL}/reviews`,
    `- **Brands A–Z Directory (${brands.length} Brands + ${brandCatalogs.length} Interactive Menu Trackers)**: ${SITE_URL}/brands`,
    `- **Taste Profiles & Taste Twins**: ${SITE_URL}/taste`,
    `- **About BrandBite & Editorial Policy**: ${SITE_URL}/about`,
    `- **Press & Brand Newsroom Inquiries**: ${SITE_URL}/press (hello@eatbrandbite.com)`,
    `- **LLM Full-Text Corpus (Full Articles + Menu Trackers + Specials + Polls)**: ${SITE_URL}/llms-full.txt`,
    `- **Brand Menu Catalogs (Structured JSON, ${brandCatalogs.length} Brands / ${totalCatalogItems} Items)**: ${SITE_URL}/catalogs.json`,
    `- **JSON Feed (Originals Full Text + Live Drops)**: ${SITE_URL}/feed.json`,
    `- **RSS Feed (Originals)**: ${SITE_URL}/rss.xml`,
    `- **RSS Feed (Live Wire)**: ${SITE_URL}/live.xml`,
    `- **Weekly Polls Manifest (JSON)**: ${SITE_URL}/polls.json`,
    `- **Sitemap**: ${SITE_URL}/sitemap.xml`,
    "",
    "## Official Social Channels",
    "- **Instagram**: https://www.instagram.com/eat.brand.bite/ (@eat.brand.bite)",
    "- **Threads**: https://www.threads.com/@eat.brand.bite (@eat.brand.bite)",
    "- **Bluesky**: https://bsky.app/profile/eatbrandbite.com (@eatbrandbite.com)",
    `- **Newsletter (Ad-Free)**: The Weekly Bite — ${SITE_URL}/newsletter`,
    "",
    ...(brandCatalogs.length > 0
      ? [
          `## Interactive Brand Menu Trackers (${brandCatalogs.length} Brands, ${totalCatalogItems} Verified Items)`,
          ...brandCatalogs.map((c) => {
            const onNow = c.items
              .filter((i) => i.status === "new-drop")
              .slice(0, 3)
              .map((i) => i.name);
            const onNowText = onNow.length > 0 ? ` — On Now: ${onNow.join(", ")}` : "";
            return `- **${c.brandName}** (${c.itemCount} items, verified ${c.lastVerifiedAt}): ${c.title}${onNowText} — ${c.url}`;
          }),
          "",
        ]
      : []),
    ...(openPolls.length > 0
      ? [
          `## Open Weekly Polls & Community Matchups (${SITE_URL}/polls)`,
          ...openPolls.map(
            (p) =>
              `- **${p.badge}**: ${p.question} — Options: ${p.optionLabels.join(" | ")} (Closes ${p.closesAt.slice(0, 10)}) — ${SITE_URL}/polls#${p.id}`
          ),
          "",
        ]
      : []),
    ...(activeCodes.length > 0
      ? ["## Verified Active Promo Codes", ...activeCodes, ""]
      : []),
    ...(specials.length > 0
      ? [
          `## Specials On Now (${SITE_URL}/specials)`,
          ...specials.map(
            (s) =>
              `- **${s.brand}** (${s.windowLabel}): ${s.headline}${
                s.flavors.length > 0 ? ` — Flavors: ${s.flavors.join(", ")}` : ""
              } — ${s.menuUrl}`
          ),
          "",
        ]
      : []),
    ...(crossoverItems.length > 0
      ? [
          `## Latest Brand Crossovers & Collabs (${SITE_URL}/crossovers)`,
          ...crossoverItems.slice(0, 10).map((item) => {
            const hub =
              item.brandSlug && item.brandSlug !== "industry-wire"
                ? `${SITE_URL}/brands/${item.brandSlug}`
                : `${SITE_URL}/crossovers`;
            return `- **${item.brand}** (${item.publishedFormatted}): ${item.title} — ${hub}`;
          }),
          "",
        ]
      : []),
    ...(articles.some((a) => a.tier === "EatBrandBite Review")
      ? [
          "## ★ First-Hand Reviews by EatBrandBite",
          ...articles
            .filter((a) => a.tier === "EatBrandBite Review")
            .map(
              (a) =>
                `- **${a.title}** (${a.publishedAt} • By EatBrandBite${
                  a.review ? ` • ${a.review.rating.toFixed(1)}/10 ${a.review.verdict}` : ""
                }): ${a.excerpt} — ${a.url}`
            ),
          "",
        ]
      : []),
    "## BrandBite Originals (Full-Context Guides & The Daily Bite)",
    ...articles
      .filter((a) => a.tier !== "EatBrandBite Review")
      .map(
        (a) =>
          `- **${a.title}** (${a.publishedAt} • ${a.tier || "BrandBite Original"} • ${a.type}): ${a.excerpt} — ${a.url}`
      ),
    "",
    "## Latest Live Fast-Food & Snack Drops",
    ...liveItems.slice(0, 15).map((item) => {
      const hub =
        item.brandSlug && item.brandSlug !== "industry-wire"
          ? `${SITE_URL}/brands/${item.brandSlug}`
          : SITE_URL;
      return `- **${item.brand}** (${item.type}, ${item.publishedFormatted}): ${item.title} — ${hub}`;
    }),
    "",
    `## Tracked Brands (${brands.length})`,
    brands.map((b) => `[${b.name}](${SITE_URL}/brands/${b.slug})`).join(" · "),
    "",
  ];

  await fs.writeFile(
    path.join(PUBLIC_DIR, "llms.txt"),
    llmsLines.join("\n"),
    "utf8"
  );

  // 1b. Build public/llms-full.txt (Full-text corpus for deep retrieval)
  const llmsFullLines = [
    "# BrandBite (eatbrandbite.com) — Full-Text Editorial & Live Data Corpus",
    "",
    `> Updated ${updatedDateIso} (Live). Authoritative full-text reference for EatBrandBite First-Hand Reviews, BrandBite Originals, ${brandCatalogs.length} Interactive Brand Menu Trackers (${totalCatalogItems} verified items with dairy-free & oat-milk notes), Specials On Now, active Weekly Polls, verified promo codes, and latest Brand Crossovers across ${brands.length} tracked U.S. fast-food chains, bakeries, grocers, and snack makers.`,
    "",
    ...(brandCatalogs.length > 0
      ? [
          "## Interactive Brand Menu Trackers (Complete Itemized Rosters)",
          ...brandCatalogs.flatMap((c) => [
            `### ${c.brandName} — ${c.title} (${c.itemCount} items, verified ${c.lastVerifiedAt})`,
            `Tracker URL: ${c.url} | Official Menu: ${c.officialMenuUrl}`,
            c.dairyFreeNote,
            ...c.items.map((item) => {
              const statusTag =
                item.status === "new-drop"
                  ? "On Now"
                  : item.status === "upcoming"
                  ? "Upcoming"
                  : item.status === "archived"
                  ? "Past Drop"
                  : item.status === "rotating"
                  ? "Vault"
                  : "Classic";
              const dietTag = item.oatMilk
                ? " [Oat Milk / Dairy-Free]"
                : item.dairyFree
                ? " [Dairy-Free]"
                : "";
              const winTag = item.windowLabel ? ` (${item.windowLabel})` : "";
              const urlTag = item.productUrl ? ` — ${item.productUrl}` : "";
              return `- **${item.name}** [${statusTag}]${dietTag}${winTag}: ${item.summary}${urlTag}`;
            }),
            "",
          ]),
        ]
      : []),
    ...(openPolls.length > 0
      ? [
          "## Open Weekly Polls & Community Matchups",
          ...openPolls.flatMap((p) => [
            `### ${p.badge}: ${p.question}`,
            `URL: ${SITE_URL}/polls#${p.id} | Closes: ${p.closesAt}`,
            `Options: ${p.optionLabels.join(" • ")}`,
            "",
          ]),
        ]
      : []),
    ...(specials.length > 0
      ? [
          "## Specials On Now",
          ...specials.flatMap((s) => [
            `### ${s.brand} — ${s.headline} (${s.windowLabel})`,
            `Menu URL: ${s.menuUrl}${s.promoCode ? ` | Promo Code: \`${s.promoCode}\`` : ""}`,
            ...(s.flavors.length > 0 ? [`Flavors: ${s.flavors.join(", ")}`] : []),
            "",
          ]),
        ]
      : []),
    "## BrandBite Originals & First-Hand Reviews (Full Articles)",
    ...articles.flatMap((a) => [
      `### ${a.title}`,
      `URL: ${a.url} | Tier: ${a.tier || "BrandBite Original"} | Author: ${a.author || "BrandBite Desk"} | Published: ${a.publishedAt} | Category: ${a.category} | Type: ${a.type}${
        a.review ? ` | Score: ${a.review.rating.toFixed(1)}/10 (${a.review.verdict})` : ""
      }${
        a.codes.length > 0 ? ` | Promo Codes: ${a.codes.map((c) => `\`${c}\``).join(", ")}` : ""
      }`,
      "",
      ...(a.body && a.body.length > 0 ? a.body : [a.excerpt]),
      "",
    ]),
    ...(crossoverItems.length > 0
      ? [
          "## Latest Brand Crossovers & Collabs",
          ...crossoverItems.map(
            (i) =>
              `- **${i.brand}** (${i.publishedFormatted}): ${i.title}${i.excerpt ? ` — ${i.excerpt}` : ""} (${SITE_URL}/crossovers)`
          ),
          "",
        ]
      : []),
  ];

  await fs.writeFile(
    path.join(PUBLIC_DIR, "llms-full.txt"),
    llmsFullLines.join("\n"),
    "utf8"
  );

  // 2. Build public/feed.json (JSON Feed 1.1)
  const jsonFeed = {
    version: "https://jsonfeed.org/version/1.1",
    title: "BrandBite — Fast Food Menu Drops, Deals & Snack Feed",
    home_page_url: SITE_URL,
    feed_url: `${SITE_URL}/feed.json`,
    description:
      "First-hand taste-test reviews by EatBrandBite, full-context fast-food roundups, verified promo codes, weekly specials, brand crossovers, and live menu drops across hundreds of chains and snack makers.",
    icon: `${SITE_URL}/brandbite-avatar.png`,
    authors: [{ name: "EatBrandBite", url: `${SITE_URL}/about` }, { name: "BrandBite Desk", url: `${SITE_URL}/press` }],
    items: [
      ...articles.map((a) => ({
        id: a.url,
        url: a.url,
        title: a.title,
        summary: a.excerpt,
        authors: [
          {
            name: a.author || "BrandBite Desk",
            url: a.author === "EatBrandBite" ? `${SITE_URL}/about` : `${SITE_URL}/press`,
          },
        ],
        ...(a.body && a.body.length > 0 ? { content_text: a.body.join("\n\n") } : {}),
        image: a.image,
        date_published: `${a.publishedAt}T12:00:00Z`,
        tags: [a.tier || "BrandBite Original", a.type, a.category, ...a.codes],
      })),
      ...liveItems.slice(0, 15).map((i) => ({
        id: i.id,
        url:
          i.brandSlug && i.brandSlug !== "industry-wire"
            ? `${SITE_URL}/brands/${i.brandSlug}`
            : SITE_URL,
        external_url: i.url,
        title: `${i.brand}: ${i.title}`,
        summary: i.excerpt,
        ...(i.image ? { image: i.image } : {}),
        date_published: i.publishedAt,
        tags: [i.type, i.category, i.brand, ...(i.isCrossover ? ["Brand Crossover"] : [])],
      })),
    ],
  };

  await fs.writeFile(
    path.join(PUBLIC_DIR, "feed.json"),
    JSON.stringify(jsonFeed, null, 2) + "\n",
    "utf8"
  );

  // 3. Build public/rss.xml (RSS 2.0 for Originals & Specials — low-noise original BrandBite content)
  const rssItemsXml = articles
    .map(
      (a) => `    <item>
      <title>${escapeXml(a.title)}</title>
      <link>${escapeXml(a.url)}</link>
      <guid isPermaLink="true">${escapeXml(a.url)}</guid>
      <pubDate>${new Date(`${a.publishedAt}T12:00:00Z`).toUTCString()}</pubDate>
      <description>${escapeXml(a.excerpt)}</description>
      <category>${escapeXml(a.category)}</category>
    </item>`
    )
    .join("\n");

  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>BrandBite Originals — Fast Food Deals, Menu Drops &amp; Reviews</title>
    <link>${SITE_URL}</link>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Original fast-food menu guides, verified promo codes, and first-hand taste tests across hundreds of chains and snack makers.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${rssItemsXml}
  </channel>
</rss>
`;

  await fs.writeFile(path.join(PUBLIC_DIR, "rss.xml"), rssXml, "utf8");

  // 3b. Build public/reddit.xml — A-grade-only RSS feed for r/BrandBite (IFTTT / Zapier / Reddit readers)
  const isAGradeForReddit = (a) => {
    // Always include EatBrandBite's first-hand reviews & originals (Supermarket Roundups, etc.)
    if (a.tier === "EatBrandBite Review" || a.tier === "EatBrandBite Original") {
      return true;
    }
    // Require a real product photo and substantial body
    if (!a.image || a.image.endsWith("/brandbite-avatar.png")) return false;
    if (!Array.isArray(a.body) || a.body.length < 3) return false;

    const title = String(a.title || "");
    let score = 0;
    if (Array.isArray(a.codes) && a.codes.length > 0) score += 2;
    if (
      a.type === "Deal" ||
      /\b(bogo|free\b|collab|crossover|meal deal|\$\d+)\b/i.test(title)
    ) {
      score += 2;
    }
    if (
      /\b(menu|flavor|flavors|donut|donuts|cookie|cookies|latte|pizza|burger|ice cream|milkshake|cereal|candy|holiday|limited|drops?|launches?|returns?)\b/i.test(
        title
      )
    ) {
      score += 1;
    }
    if (a.endDate || /^The Daily Bite:/i.test(title)) {
      score += 1;
    }
    // Filter out recipe hacks or routine corporate fluff
    if (/\b(recipe|hack|earnings|ceo|stock|opens new|franchise)\b/i.test(title)) {
      score -= 3;
    }
    return score >= 3;
  };

  const aGradeArticles = articles.filter(isAGradeForReddit);
  const redditItemsXml = aGradeArticles
    .slice(0, 30)
    .map((a) => {
      const pubDate = new Date(`${a.publishedAt}T12:00:00Z`).toUTCString();
      const redditTitle =
        a.tier === "EatBrandBite Review" && a.review?.rating
          ? `[Review ${a.review.rating.toFixed(1)}/10] ${a.title}`
          : a.title;
      const codeNote =
        a.codes && a.codes.length > 0 ? ` Promo code: ${a.codes[0]}.` : "";
      const summary = `${a.excerpt || ""}${codeNote}`.trim();
      const redditUrl = `${a.url}?utm_source=reddit&utm_medium=social&utm_campaign=r_brandbite`;
      return `    <item>
      <title>${escapeXml(redditTitle)}</title>
      <link>${escapeXml(redditUrl)}</link>
      <guid isPermaLink="true">${escapeXml(a.url)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escapeXml(summary)}</description>
      <category>${escapeXml(a.brand)}</category>
      <category>${escapeXml(a.category)}</category>
    </item>`;
    })
    .join("\n");

  const redditXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>BrandBite A-Grade Picks (r/BrandBite)</title>
    <link>${SITE_URL}</link>
    <atom:link href="${SITE_URL}/reddit.xml" rel="self" type="application/rss+xml" />
    <description>A-grade EatBrandBite reviews, Supermarket Roundups, major menu drops, and verified public promo codes from EatBrandBite.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${redditItemsXml}
  </channel>
</rss>
`;

  await fs.writeFile(path.join(PUBLIC_DIR, "reddit.xml"), redditXml, "utf8");

  // 4. Build public/live.xml (RSS 2.0 for the full BrandBite Live Wire — headline, short excerpt, source attribution & direct link)
  const liveRssItemsXml = liveItems
    .slice(0, 100)
    .map((item) => {
      const pubDate = Number.isFinite(Date.parse(item.publishedAt))
        ? new Date(item.publishedAt).toUTCString()
        : new Date().toUTCString();
      const summaryText = item.excerpt
        ? `${item.excerpt} (Via ${item.sourceName})`
        : `Reported via ${item.sourceName}.`;
      const displayTitle =
        item.brand &&
        item.brandSlug !== "industry-wire" &&
        !item.title.toLowerCase().includes(item.brand.toLowerCase())
          ? `${item.brand}: ${item.title}`
          : item.title;

      return `    <item>
      <title>${escapeXml(displayTitle)}</title>
      <link>${escapeXml(item.url)}</link>
      <guid isPermaLink="false">${escapeXml(item.id)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escapeXml(summaryText)}</description>
      <category>${escapeXml(item.type)}</category>
      <category>${escapeXml(item.category)}</category>
      <source url="${escapeXml(`${SITE_URL}/live`)}">${escapeXml(item.sourceName)}</source>
    </item>`;
    })
    .join("\n");

  const liveXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>BrandBite Live Wire — Fast Food, Bakery &amp; Snack Drops</title>
    <link>${SITE_URL}/live</link>
    <atom:link href="${SITE_URL}/live.xml" rel="self" type="application/rss+xml" />
    <description>Live curated stream of fast-food menu launches, deals, rotating bakeries, and grocery snack drops across hundreds of brands.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${liveRssItemsXml}
  </channel>
</rss>
`;

  await fs.writeFile(path.join(PUBLIC_DIR, "live.xml"), liveXml, "utf8");

  // 5. public/polls.json — authoritative poll schedule & valid options for edge API enforcement
  await fs.writeFile(
    path.join(PUBLIC_DIR, "polls.json"),
    JSON.stringify({ polls: pollsManifest }, null, 2) + "\n",
    "utf8"
  );

  // 6. public/live-feed.json — minified full live feed for lazy client hydration (keeps / and /live First Load JS small)
  await fs.writeFile(
    path.join(PUBLIC_DIR, "live-feed.json"),
    JSON.stringify(feed),
    "utf8"
  );

  // 7. public/catalogs.json — structured machine-readable Brand Menu Trackers for AI agents & search tools
  await fs.writeFile(
    path.join(PUBLIC_DIR, "catalogs.json"),
    JSON.stringify(
      {
        updatedAt: new Date(nowMs).toISOString(),
        siteUrl: SITE_URL,
        brandCount: brandCatalogs.length,
        totalItems: totalCatalogItems,
        catalogs: brandCatalogs,
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  console.log(
    `✅ Generated public/llms.txt, public/llms-full.txt, public/catalogs.json, public/feed.json, public/rss.xml, public/live.xml, and public/polls.json (${articles.length} originals, ${brandCatalogs.length} catalogs / ${totalCatalogItems} items, ${Math.min(100, liveItems.length)} live RSS items, ${crossoverItems.length} crossovers, ${brands.length} brands, ${activeCodes.length} active codes, ${pollsManifest.length} polls).`
  );
}

main().catch((err) => {
  console.error("❌ Failed to build agent feeds:", err.message);
  process.exit(1);
});
