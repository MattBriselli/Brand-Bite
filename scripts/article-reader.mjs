/**
 * Full-article fetcher, clean text extractor, and BrandBite editorial synthesizer.
 *
 * Actually fetches and reads source articles (skipping news.google.com redirect shells)
 * to extract real details — menu items, flavors, prices, launch dates, participating
 * locations, and verified promo codes — then synthesizes a punchy, click-worthy
 * headline paired with a full-context, zero-clickbait BrandBite article body.
 */

const SYNTHESIZE_API_URL =
  process.env.BRANDBITE_SYNTHESIZE_URL ||
  "https://api.eatbrandbite.com/synthesize-article";

const NON_FOOD_RE =
  /\b(crossbody bag|handbag|tote bag|leggings|jacket|sweater|sneakers|shoes|furniture|mattress|luggage|vacuum|air fryer recall|gift card fraud|scam|lawsuit|sued|earnings|quarterly|stock|shares|ceo|cfo|cmo|coo|bankrupt(?:cy)?|chapter 11|layoffs|store closures?|shutting down|e\.?\s*coli|salmonella|listeria|food poisoning|contaminat(?:ed|ion)|fda recall|usda recall|recalled|health violation|boycott|backlash|outraged|furious|never order|disgusting|sees?\s+growth|growth\s+opportunity|\$\d+(?:\.\d+)?\s*(?:billion|million)\s+(?:food\s+)?business|same[- ]store\s+sales|franchise(?:e|es|ing)?\s+(?:agreement|deal|expansion|growth|development)|investor\s+day|earnings\s+call|yougov\s+(?:report|poll|survey)|(?:boomers?|gen[- ]?z|millennials?|gen[- ]?x(?:ers?)?)\s+prefer(?:s)?\b|among\s+(?:boomers?|gen[- ]?z|millennials?|gen[- ]?x(?:ers?)?)\b)\b/i;

const BOILERPLATE_PARA_RE =
  /^(subscribe|sign up|follow us|read more|related:|advertisement|copyright|all rights reserved|disclosure:|affiliate|this post may contain|we may earn|click here|photo:|image:|credit:|source:|share this|leave a comment|more from|also read|get the latest|newsletter|this story was originally published|to receive daily news|if you(?:'ve| have) spotted something new)/i;

const SOURCE_REPRINT_PREFIX_RE =
  /^(?:this story was originally published on [^.]+\.\s*)?(?:to receive daily news and insights,\s*subscribe to [^.]+\.\s*)?/i;

// Require explicit promo/discount/coupon/offer/use/enter/with context and an UPPERCASE/digit code token
// so phrases like "ZIP code stock" or "dress code" never trigger false-positive promo codes.
const PROMO_CODE_RE =
  /\b(?:(?:promo|discount|coupon|offer|voucher|redemption)\s+code|(?:use|enter|with|apply)\s+code)\s*(?:is\s*)?[:\s"“'`]*([A-Z0-9][A-Z0-9-]{2,17})\b/g;

const PROMO_STOPWORDS = new Set([
  "CODE",
  "PROMO",
  "OFFER",
  "DEAL",
  "HERE",
  "ONLINE",
  "ONLY",
  "TODAY",
  "FREE",
  "MENU",
  "ORDER",
  "WITH",
  "FROM",
  "THAT",
  "THIS",
  "YOUR",
  "THEIR",
  "VALID",
  "ENDS",
  "UNTIL",
  "USING",
  "ENTER",
  "APPLY",
  "CHECKOUT",
  "STOCK",
  "STORE",
  "LOCAL",
  "AREA",
  "POSTAL",
  "ITEMS",
  "NONE",
  "NULL",
]);

export function isNonFoodNoise(item) {
  const text = `${item?.title || ""} ${item?.excerpt || ""}`;
  return NON_FOOD_RE.test(text);
}

export function decodeHtmlEntities(str = "") {
  return String(str)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&rsquo;/gi, "’")
    .replace(/&lsquo;/gi, "‘")
    .replace(/&rdquo;/gi, "”")
    .replace(/&ldquo;/gi, "“")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&hellip;/gi, "…")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    });
}

function stripTags(html = "") {
  return decodeHtmlEntities(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
      .replace(/<figcaption[\s\S]*?<\/figcaption>/gi, " ")
      .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
      .replace(/<header[\s\S]*?<\/header>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function extractJsonLdArticleBody(html) {
  const scripts = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const match of scripts) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
        ? parsed["@graph"]
        : [parsed];
      for (const node of nodes) {
        if (typeof node?.articleBody === "string" && node.articleBody.length >= 250) {
          return decodeHtmlEntities(node.articleBody).replace(/\s+/g, " ").trim();
        }
      }
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  return "";
}

function extractMetaDescription(html) {
  const patterns = [
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      const cleaned = decodeHtmlEntities(m[1])
        .replace(SOURCE_REPRINT_PREFIX_RE, "")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned.length >= 30) return cleaned;
    }
  }
  return "";
}

function getArticleScopeHtml(html) {
  const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = !articleMatch ? html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) : null;
  return (articleMatch?.[1] || mainMatch?.[1] || html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ");
}

function extractParagraphsFromHtml(html) {
  // Narrow to <article> or <main> when available to avoid sidebar/footer clutter
  const scope = getArticleScopeHtml(html);

  const paragraphs = [];
  const seen = new Set();
  for (const match of scope.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi)) {
    const text = stripTags(match[1]);
    if (text.length < 45 || text.length > 1400) continue;
    if (BOILERPLATE_PARA_RE.test(text)) continue;
    if (/cookies?|privacy policy|terms of service|all rights reserved/i.test(text)) continue;
    const key = text.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    paragraphs.push(text);
    if (paragraphs.length >= 24) break;
  }
  return paragraphs;
}

const SKIP_OUTBOUND_HOST_RE =
  /(?:facebook\.com|instagram\.com|twitter\.com|x\.com|tiktok\.com|youtube\.com|youtu\.be|pinterest\.com|reddit\.com|linkedin\.com|threads\.net|threads\.com|bsky\.app|amazon\.com|amzn\.to|apple\.com|play\.google\.com|google\.com|bit\.ly|t\.co|sporked\.com|eatthis\.com|tastingtable\.com|mashed\.com|thetakeout\.com|delish\.com|allrecipes\.com|foodbeast\.com|chewboom\.com|qsrmagazine\.com|fastfoodpost\.com|theimpulsivebuy\.com|chowhound\.com|foodrepublic\.com|thedailymeal\.com)/i;

function extractOutboundBrandLinks(html, sourceUrl) {
  const scope = getArticleScopeHtml(html);
  let sourceHost = "";
  try {
    sourceHost = new URL(sourceUrl).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    sourceHost = "";
  }
  const links = [];
  const seen = new Set();
  for (const m of scope.matchAll(/<a\b[^>]+href=["'](https:\/\/[^"'#\s]+)["'][^>]*>/gi)) {
    const raw = decodeHtmlEntities(m[1]).trim();
    if (!raw || seen.has(raw)) continue;
    try {
      const u = new URL(raw);
      const host = u.hostname.replace(/^www\./i, "").toLowerCase();
      if (!host || host === sourceHost || SKIP_OUTBOUND_HOST_RE.test(host)) continue;
      if (/\.(?:pdf|xml|rss|zip)$/i.test(u.pathname)) continue;
      seen.add(raw);
      links.push(raw);
      if (links.length >= 10) break;
    } catch {
      // ignore invalid URLs
    }
  }
  // Prefer direct shop/product/store/menu/press URLs first
  links.sort((a, b) => {
    const score = (u) =>
      (/(?:^https:\/\/shop\.|\/products?\/|\/menu\/|\/newsroom|\/press)/i.test(u) ? 2 : 0) +
      (u.length > 35 ? 1 : 0);
    return score(b) - score(a);
  });
  return links;
}

function extractBodyImagesFromHtml(html) {
  const scope = getArticleScopeHtml(html);
  const images = [];
  const seen = new Set();
  for (const m of scope.matchAll(/<img\b[^>]+>/gi)) {
    const tag = m[0];
    const srcMatch =
      tag.match(/data-lazy-src=["'](https:\/\/[^"']+)["']/i) ||
      tag.match(/data-src=["'](https:\/\/[^"']+)["']/i) ||
      tag.match(/\bsrc=["'](https:\/\/[^"']+)["']/i);
    if (!srcMatch?.[1]) continue;
    const raw = decodeHtmlEntities(srcMatch[1]).trim();
    if (!raw || seen.has(raw)) continue;
    if (/(?:gravatar|avatar|emoji|pixel|quantserve|doubleclick|scorecard|badge|icon|logo)/i.test(raw)) {
      continue;
    }
    const alt = decodeHtmlEntities((tag.match(/\balt=["']([^"']*)["']/i) || [])[1] || "").trim();
    seen.add(raw);
    images.push({ url: raw, alt });
    if (images.length >= 12) break;
  }
  return images;
}

export function extractPromoCodes(text = "") {
  const found = new Set();
  // Match keyword case-insensitively while requiring the extracted code token itself to be uppercase/digits
  const re = new RegExp(PROMO_CODE_RE.source, "gi");
  for (const match of String(text).matchAll(re)) {
    const rawCode = (match[1] || "").trim();
    if (!/^[A-Z0-9][A-Z0-9-]{2,17}$/.test(rawCode)) continue;
    if (rawCode.length >= 4 && rawCode.length <= 18 && !PROMO_STOPWORDS.has(rawCode)) {
      found.add(rawCode);
    }
  }
  return Array.from(found).slice(0, 4);
}

/**
 * Fetches and extracts clean full text from a source article URL.
 * Skips news.google.com redirect shells (which do not serve article HTML).
 */
export async function fetchFullArticleText(url) {
  if (!url || !/^https:\/\//i.test(url)) return null;
  if (url.startsWith("https://news.google.com/")) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return null;
    }

    const html = (await res.text()).slice(0, 350000);
    const metaDescription = extractMetaDescription(html);
    const paragraphs = extractParagraphsFromHtml(html);
    const jsonLdBody = extractJsonLdArticleBody(html);
    const outboundLinks = extractOutboundBrandLinks(html, url);
    const bodyImages = extractBodyImagesFromHtml(html);

    let fullText = paragraphs.join("\n\n");
    if (fullText.length < 300 && jsonLdBody.length > fullText.length) {
      fullText = jsonLdBody;
    }

    if (fullText.length < 200) {
      return metaDescription
        ? {
            url,
            metaDescription,
            paragraphs: [metaDescription],
            fullText: metaDescription,
            promoCodes: extractPromoCodes(metaDescription),
            outboundLinks,
            bodyImages,
            hasRichBody: false,
          }
        : null;
    }

    const trimmedText = fullText.slice(0, 6500);
    return {
      url,
      metaDescription,
      paragraphs,
      fullText: trimmedText,
      promoCodes: extractPromoCodes(trimmedText),
      outboundLinks,
      bodyImages,
      hasRichBody: trimmedText.length >= 400,
    };
  } catch {
    return null;
  }
}

const NUTRITION_COUNT_RE =
  /\b(?:\d[\d,]*(?:\.\d+)?\s*(?:calories?|kcals?)|\d[\d,]*(?:\.\d+)?\s*(?:g|grams?)\s+(?:of\s+)?(?:protein|(?:saturated\s+|trans\s+|total\s+)?fat|(?:added\s+)?sugars?|(?:net\s+|total\s+)?carbs?|(?:total\s+)?carbohydrates?)|nutrition\s+facts)\b/gi;

const EDITORIAL_FILLER_SENTENCE_RE =
  /(?:^|\s)(?:No\s+(?:specific\s+)?(?:promo\s+codes?|discount\s+codes?|coupons?|prices?|pricing|launch\s+dates?|end\s+dates?|dairy-free|plant-based)(?:\s+or\s+(?:promo\s+codes?|prices?|pricing|dates?))?[^.!?]{0,90}(?:mentioned|announced|specified|available|provided|required|listed|found)\.?|For\s+more\s+information(?:\s+on\s+[^,]{3,80})?,\s*visit[^.!?]{0,90}\.?)/gi;

export function trimSeoTitleAtWord(value = "", maxLen = 60) {
  let clean = stripNutritionCounts(String(value || "").replace(/\s+/g, " ").trim());
  if (!clean) return "";
  // Drop dangling partial year like "Dec 20", open paren, or dangling bare currency token like "... $6"
  clean = clean
    .replace(/\s*\([^)]*$/, "")
    .replace(/\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+\d{1,2}$/i, "")
    .replace(/\s+[&\-–—]\s+[^&\-–—]{1,28}\s+\$\d+(?:\.\d{1,2})?$/, "")
    .replace(/[,;:\-–—\s]+$/, "")
    .trim();
  if (clean.length <= maxLen) return clean;

  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(" ");
  let cut = lastSpace >= Math.floor(maxLen * 0.55) ? slice.slice(0, lastSpace) : slice;
  let prev = "";
  while (cut !== prev && cut.length > 16) {
    prev = cut;
    cut = cut
      .replace(/\s*\([^)]*$/, "")
      .replace(/\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s*\d{0,3}$/i, "")
      .replace(/\s+\$\d+(?:\.\d{1,2})?$/, "")
      .replace(/\s+(?:a|an|and|at|by|for|from|in|into|of|on|or|the|to|with|&)$/i, "")
      .replace(/[\s,;:–—-]+$/g, "")
      .trim();
  }
  return cut;
}

export function stripEditorialFiller(value = "") {
  if (typeof value !== "string" || !value) return "";
  return value
    .replace(EDITORIAL_FILLER_SENTENCE_RE, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const NEGATIVE_PROMO_FILLER_RE =
  /(?:,\s*|\s+)?\b(?:with\s+)?no\s+(?:verified\s+)?promo\s+codes?\s+(?:available|needed|required|at\s+this\s+time)\b(?:\s+for\s+this\s+(?:deal|offer|promotion))?/gi;

export function stripNegativePromoFiller(value = "") {
  if (typeof value !== "string" || !value) return "";
  return value
    .replace(NEGATIVE_PROMO_FILLER_RE, "")
    .replace(/,\s*(?=[.;:!?]|$)/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function stripNutritionCounts(value = "") {
  if (typeof value !== "string" || !value) return "";
  let out = stripNegativePromoFiller(value)
    // Remove parentheticals containing only nutrition counts/punctuation
    .replace(/\(([^()]*)\)/g, (match, inner) => {
      const stripped = inner.replace(NUTRITION_COUNT_RE, "").replace(/[,;/\s·–—-]+/g, "").trim();
      return stripped ? match : "";
    })
    // Remove individual calorie, macro, and "Nutrition Facts" tokens
    .replace(NUTRITION_COUNT_RE, "")
    // Clean up orphaned connectors & punctuation left behind
    .replace(/\(\s*[,;/\s·–—-]*\)/g, "")
    .replace(/([:*])\s*(?:[,;]\s*)+(?:and\s+)?/g, "$1 ")
    .replace(/(?:^|\s)(?:,\s*){2,}/g, ", ")
    .replace(/,\s*(?:and\s+)?(?=[.;:!?]|$)/g, "")
    .replace(/\b(?:with|has|packs|contains|at)\s*(?:,\s*)+(?=(?:and\s+)?(?:costs?|around|\$))/gi, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  // If stripping left a dangling leading comma/conjunction after a bold label (e.g. "**Item:** and costs $2"), tidy it
  out = out.replace(/(\*\*[^*]+:\*\*)\s*(?:[,;]+\s*)?(?:and\s+)?/gi, "$1 ");
  return out.replace(/\s{2,}/g, " ").trim();
}

function sanitizeQuickFacts(qf) {
  if (!qf || typeof qf !== "object") return undefined;
  const cleaned = {};
  for (const [key, val] of Object.entries(qf)) {
    if (typeof val === "string") {
      const next = stripNutritionCounts(val);
      if (next) cleaned[key] = next;
    } else if (Array.isArray(val)) {
      const nextArr = val
        .map((entry) => {
          if (typeof entry === "string") return stripNutritionCounts(entry);
          if (entry && typeof entry === "object") {
            const copy = { ...entry };
            for (const [k, v] of Object.entries(copy)) {
              if (typeof v === "string") copy[k] = stripNutritionCounts(v);
            }
            return copy;
          }
          return entry;
        })
        .filter(Boolean);
      if (nextArr.length > 0) cleaned[key] = nextArr;
    } else if (val !== undefined && val !== null) {
      cleaned[key] = val;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

const PUBLISHER_HOSTS_SET = new Set([
  "delish.com",
  "qsrmagazine.com",
  "tastingtable.com",
  "foodrepublic.com",
  "thetakeout.com",
  "sporked.com",
  "theimpulsivebuy.com",
  "brandeating.com",
  "mashed.com",
  "eatthis.com",
  "parade.com",
  "foxnews.com",
  "people.com",
  "allrecipes.com",
  "chewboom.com",
  "fastfoodpost.com",
]);

export function upgradeBarePublisherLinks(text = "", knownSourceUrls = []) {
  if (typeof text !== "string" || !text.includes("](")) return text;
  const byHost = new Map();
  for (const raw of knownSourceUrls || []) {
    if (!raw || typeof raw !== "string") continue;
    try {
      const u = new URL(raw);
      const host = u.hostname.replace(/^www\./i, "").toLowerCase();
      if (u.pathname && u.pathname !== "/" && !byHost.has(host)) {
        byHost.set(host, raw);
      }
    } catch {
      // Ignore malformed source URL
    }
  }
  return text.replace(/\[([^\]]{1,80})\]\((https?:\/\/[^)\s]+)\)/g, (match, label, href) => {
    try {
      const u = new URL(href);
      const host = u.hostname.replace(/^www\./i, "").toLowerCase();
      const isBareRoot = !u.pathname || u.pathname === "/";
      if (isBareRoot && PUBLISHER_HOSTS_SET.has(host)) {
        const deepUrl = byHost.get(host);
        return deepUrl ? `[${label}](${deepUrl})` : label;
      }
    } catch {
      // Keep original if unparseable
    }
    return match;
  });
}

function sanitizeSections(sections, knownSourceUrls = []) {
  if (!Array.isArray(sections)) return undefined;
  const cleaned = sections
    .map((sec) => {
      if (!sec || typeof sec !== "object") return null;
      const next = { ...sec };
      if (typeof next.heading === "string") {
        next.heading = stripNutritionCounts(next.heading);
      }
      if (Array.isArray(next.items)) {
        next.items = next.items
          .map((item) => upgradeBarePublisherLinks(stripNutritionCounts(String(item || "")), knownSourceUrls))
          .filter(Boolean);
      }
      if (Array.isArray(next.tryItems)) {
        next.tryItems = next.tryItems
          .map((item) => upgradeBarePublisherLinks(stripNutritionCounts(String(item || "")), knownSourceUrls))
          .filter(Boolean);
      }
      if (Array.isArray(next.skipItems)) {
        next.skipItems = next.skipItems
          .map((item) => upgradeBarePublisherLinks(stripNutritionCounts(String(item || "")), knownSourceUrls))
          .filter(Boolean);
      }
      return next;
    })
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Calls BrandBite's Cloudflare Workers AI endpoint to synthesize a punchy,
 * click-worthy headline + full-context, zero-clickbait article body from
 * the extracted source article text.
 */
export async function synthesizeRichArticle({
  mode = "single", // "single" | "roundup"
  brand,
  brandUrl,
  articleType,
  sourceTitle,
  sourceName,
  sourceUrl,
  extractedText,
  promoCodes = [],
  roundupSources = [],
}) {
  const payload = {
    mode,
    brand,
    brandUrl: brandUrl || "",
    articleType,
    sourceTitle,
    sourceName: sourceName || "",
    sourceUrl: sourceUrl || "",
    extractedText: String(extractedText || "").slice(0, 6000),
    promoCodes,
    roundupSources: roundupSources.slice(0, 6),
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    const res = await fetch(SYNTHESIZE_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (
        data?.ok &&
        typeof data.title === "string" &&
        data.title.length >= 16 &&
        ((Array.isArray(data.sections) && data.sections.length >= 1) ||
          (Array.isArray(data.body) && data.body.length >= 3))
      ) {
        const cleanTitle = stripNutritionCounts(data.title.trim());
        const cleanSeoTitle = trimSeoTitleAtWord(data.seoTitle || "", 60) || undefined;
        const cleanSubtitle = stripEditorialFiller(
          stripNutritionCounts(
            String(data.subtitle || "")
              .replace(SOURCE_REPRINT_PREFIX_RE, "")
              .replace(/\s+/g, " ")
              .trim()
          )
        );
        const cleanTldr = stripEditorialFiller(
          stripNutritionCounts(
            String(data.tldr || "")
              .replace(SOURCE_REPRINT_PREFIX_RE, "")
              .replace(/\.,(?=\S)/g, ". ")
              .replace(/\s+/g, " ")
              .trim()
          )
        );
        const knownSourceUrls = [
          sourceUrl,
          ...(Array.isArray(roundupSources) ? roundupSources.map((s) => s?.sourceUrl) : []),
        ].filter(Boolean);
        const cleanQuickFacts = sanitizeQuickFacts(data.quickFacts);
        const cleanSections = sanitizeSections(data.sections, knownSourceUrls);
        const cleanBody = Array.isArray(data.body)
          ? data.body
              .map((p) =>
                upgradeBarePublisherLinks(
                  stripNutritionCounts(String(p).replace(/\.,(?=\S)/g, ". ").trim()),
                  knownSourceUrls
                )
              )
              .filter(Boolean)
          : [];
        return {
          title: cleanTitle,
          seoTitle: cleanSeoTitle,
          subtitle: cleanSubtitle,
          ...(cleanTldr.length >= 24 ? { tldr: cleanTldr } : {}),
          quickFacts: cleanQuickFacts,
          ...(cleanSections ? { sections: cleanSections } : {}),
          body: cleanBody,
          synthesizedByAi: true,
        };
      }
    }
  } catch {
    // Fall back to deterministic full-text extraction below
  }

  return null;
}

/**
 * Deterministic fallback when Workers AI is unavailable: still uses the
 * actual fetched article paragraphs (not just the headline!) to build a
 * genuinely informative, multi-paragraph BrandBite update.
 */
export function buildExtractiveFallbackBody({
  brand,
  brandUrl,
  sourceTitle,
  sourceName,
  sourceUrl,
  articleType,
  extracted,
}) {
  const brandMd = brandUrl ? `[${brand}](${brandUrl})` : brand;
  const paragraphs = (extracted?.paragraphs || []).filter(
    (p) => p.length >= 60 && !/^reported by/i.test(p)
  );
  const promoCodes = extracted?.promoCodes || [];
  const body = [];

  if (paragraphs.length >= 2) {
    body.push(
      `${brandMd} is making waves with a new ${articleType.toLowerCase()} update — here is the full breakdown of what is launching, how it works, and where to find it.`
    );
    // Pick up to 4 most informative paragraphs (preferring ones with prices, dates, or flavor details)
    const scored = paragraphs.slice(0, 10).map((text, idx) => {
      let score = idx < 3 ? 6 : 2;
      if (/\$\d+|\bprice|\bcost|\bfree\b|\b%\s*off\b/i.test(text)) score += 5;
      if (/\b(available|starting|beginning|through|until|nationwide|participating|limited time|december|january|november|stores?|locations?)\b/i.test(text)) score += 4;
      if (/\b(flavor|made with|features?|includes?|topped with|crispy|spicy|sweet|sauce|chocolate|vanilla|chicken|burger|pizza|drink)\b/i.test(text)) score += 3;
      return { text, idx, score };
    });
    const chosen = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .sort((a, b) => a.idx - b.idx);

    for (const c of chosen) {
      body.push(c.text);
    }
  } else {
    body.push(
      `${brandMd} has a fresh ${articleType.toLowerCase()} rolling out: "${sourceTitle}."`
    );
    if (extracted?.metaDescription) {
      body.push(extracted.metaDescription);
    }
  }

  if (promoCodes.length > 0) {
    const codeBadges = promoCodes.map((c) => `\`${c}\``).join(", ");
    body.push(
      `**Verified promo ${promoCodes.length === 1 ? "code" : "codes"}:** Use ${codeBadges} at checkout on ${brandMd} where eligible.`
    );
  }

  const links = [];
  if (brandUrl) links.push(`check the latest menu and app offers directly at [${brand}](${brandUrl})`);
  if (sourceUrl && /^https?:\/\//.test(sourceUrl)) {
    const srcLabel = sourceName ? `${sourceName}'s full report` : "the original report";
    links.push(`read [${srcLabel}](${sourceUrl})`);
  }
  if (links.length > 0) {
    body.push(`**Where to check availability:** You can ${links.join(" or ")}.`);
  }

  body.push(
    `Spotted this at your local drive-thru or grocery aisle? Drop a comment below and let fellow BrandBite readers know if it's worth grabbing!`
  );

  return body;
}
