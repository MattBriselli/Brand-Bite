/**
 * Platform-native social caption formatter & verified brand handle resolver
 * for Bluesky (<= 290 graphemes), Threads (<= 480 chars), and Instagram (URL-free,
 * rich mini-guide + verified @brand photo/caption tags).
 *
 * Extracted from scripts/queue-buffer.mjs for clarity and reuse.
 */
import {
  BRAND_IG_HANDLES as BRAND_SOCIAL_HANDLES,
  BLUESKY_VERIFIED_BRAND_HANDLES,
  ensureInstagramBrandTags,
} from "./brand-ig-handles.mjs";

export const COMPETITOR_NAMES_REGEX =
  /\b(?:snack\s*wire|brand\s*eating|the\s*impulsive\s*buy|impulsive\s*buy|sporked|guilty\s*eats|chew\s*boom|snackolator|tasting\s*table|mashed|qsr\s*magazine|food\s*dive|nation'?s\s*restaurant\s*news|nosh)\b/gi;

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
  let cut = lastBreak > Math.floor(maxChars * 0.65) ? slice.slice(0, lastBreak) : slice;
  // Never end awkwardly on a dangling preposition/article/conjunction ("with free…", "to over…")
  let prev = "";
  while (cut !== prev && cut.length > 30) {
    prev = cut;
    cut = cut
      .replace(/\s+(?:a|an|and|at|by|for|from|in|into|of|on|or|over|the|to|under|with|&)$/i, "")
      .replace(/[\s,;:–—-]+$/g, "")
      .trim();
  }
  return `${cut}…`;
}

const ABBREV_DOT_RE =
  /\b(Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|Lt|vs|No|Inc|Co|Ltd|Jan|Feb|Mar|Apr|Aug|Sep|Sept|Oct|Nov|Dec)\.(?=\s)/gi;

function splitSentencesSafe(text = "") {
  const PLACEHOLDER = "\uE000";
  const protectedText = String(text || "").replace(ABBREV_DOT_RE, `$1${PLACEHOLDER}`);
  return protectedText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replaceAll(PLACEHOLDER, "."));
}

function clampAtSentence(text = "", maxChars = 340) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const PLACEHOLDER = "\uE000";
  const slice = clean.slice(0, maxChars).replace(ABBREV_DOT_RE, `$1${PLACEHOLDER}`);
  // Prefer ending cleanly on a complete sentence rather than chopping mid-clause with "…"
  const matches = [...slice.matchAll(/[.!?](?=\s|$)/g)];
  if (matches.length > 0) {
    const lastEnd = matches[matches.length - 1].index + 1;
    if (lastEnd >= Math.floor(maxChars * 0.45)) {
      return slice.slice(0, lastEnd).replaceAll(PLACEHOLDER, ".").trim();
    }
  }
  return clampToBudget(clean, maxChars);
}

const VAGUE_FILLER_SENTENCE_RE =
  /(?:have not been announced|has not been announced|not yet been announced|details are not available|pricing (?:and availability )?(?:details )?(?:are|is) not available|visit [^.]* for more information|for more information[^.]*visit|check (?:out )?the (?:official [^.]* website|details on\b)|according to recent reports|stay tuned for more details|spotted this at your local)/i;

const NEGATIVE_MISSING_INFO_CLAUSE_RE =
  /(?:,\s*)?(?:\b(?:with|and|but)\s+)?(?:no (?:verified )?promo codes?(?:\s+(?:is|are))?\s*(?:available|needed|required|found)?|pric(?:es?|ing)\s+(?:are|is)?\s*(?:not\s+(?:specified|announced|disclosed|available)|varies?(?:\s+by\s+location)?))(?=[,.;!?]|\s|$)/gi;

function stripVagueFillerSentences(text = "") {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const sentences = splitSentencesSafe(clean);
  const kept = sentences
    .filter((s) => s.trim() && !VAGUE_FILLER_SENTENCE_RE.test(s))
    .map((s) =>
      s
        .replace(NEGATIVE_MISSING_INFO_CLAUSE_RE, "")
        .replace(/,\s*(?=[.!?])/g, "")
        .replace(/,\s*,+/g, ",")
        .replace(/\s+([.,;!?])/g, "$1")
        .replace(/\s{2,}/g, " ")
        .trim()
    )
    .filter((s) => s.length >= 12);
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
    // Drop any quick-fact lines whose value became empty after stripping a raw URL (e.g. "📍 Where")
    .replace(/^[ \t]*(?:📍|💵|🗓️|🏷️)\s*(?:Where|Price|When|Promo code)\s*$/gim, "")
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
  const captionNorm = String(caption || "")
    .toLowerCase()
    .replace(/['’]/g, "");

  const isSlugMentionedInCaption = (slug, username) => {
    if (!captionNorm) return true;
    if (username && captionNorm.includes(`@${username}`)) return true;
    const phrase = String(slug || "").toLowerCase().replace(/-/g, " ").trim();
    if (phrase.length >= 3 && captionNorm.includes(phrase)) return true;
    // Match first distinctive brand word (e.g., "caribou" for "caribou-coffee", "scooters" for "scooters-coffee")
    const leadWord = phrase.split(/\s+/)[0] || "";
    if (
      leadWord.length >= 4 &&
      !["cafe", "food", "foods", "coffee", "pizza", "burger", "chicken", "taco", "sweet", "fresh", "little", "great", "golden", "black", "white", "green", "blue", "red"].includes(leadWord) &&
      captionNorm.includes(leadWord)
    ) {
      return true;
    }
    return false;
  };

  const addSlug = (slug, { requireCaptionMatch = false } = {}) => {
    const h = slug ? BRAND_SOCIAL_HANDLES[slug] : null;
    if (!h) return;
    const u = h.replace(/^@+/, "").toLowerCase();
    if (!u || tags.includes(u)) return;
    if (requireCaptionMatch && !isSlugMentionedInCaption(slug, u)) return;
    tags.push(u);
  };

  const isMultiBrand = Array.isArray(crossoverBrandSlugs) && crossoverBrandSlugs.length > 1;
  if (Array.isArray(crossoverBrandSlugs) && crossoverBrandSlugs.length > 0) {
    // On multi-brand roundups with a caption, only tag brands actually mentioned in the caption
    for (const s of crossoverBrandSlugs) {
      addSlug(s, { requireCaptionMatch: isMultiBrand && Boolean(captionNorm) });
    }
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
  // Safe fallback if a multi-brand roundup had a very terse caption with no explicit brand names
  if (tags.length === 0 && isMultiBrand) {
    for (const s of crossoverBrandSlugs) addSlug(s);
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
  const cleanWhere = qf.whereToGet
    ? String(qf.whereToGet)
        .replace(/https?:\/\/\S+/gi, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";
  if (cleanWhere.length >= 3) factBullets.push(`📍 Where: ${cleanWhere}`);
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
  //    Prefer complete sentence boundaries over awkward mid-clause "…" truncation.
  const bskyUrl = appendSocialUtm(url, "bluesky");
  const bskyMentionSuffix =
    verifiedBskyHandles.length > 0 ? ` ${verifiedBskyHandles.join(" ")}` : "";
  const bskySuffixLen = `\n\n${bskyUrl}`.length;
  const bskyTotalBodyBudget = Math.max(80, 290 - bskySuffixLen - bskyMentionSuffix.length);
  const bskyDetailBudget = bskyTotalBodyBudget - opener.length - 2; // 2 for "\n\n"

  const rawBskyCandidates = [];
  if (excerpt && !headline.toLowerCase().includes(excerpt.toLowerCase().slice(0, 28))) {
    rawBskyCandidates.push(excerpt);
  }
  if (trendBullets.length > 0) {
    rawBskyCandidates.push(trendBullets.slice(0, 2).join("\n"));
    rawBskyCandidates.push(trendBullets[0]);
  }
  if (leadDetail) rawBskyCandidates.push(leadDetail);
  if (fallbackBody && !GENERIC_BOILERPLATE_RE.test(fallbackBody)) {
    rawBskyCandidates.push(
      fallbackBody
        .replace(/(^|\s)@[a-z0-9_]{2,30}(?=\s|$)/gi, " ")
        .replace(/\s{2,}/g, " ")
        .trim()
    );
  }

  // Build crisp compact fact fallback (e.g. "$90.00 • Code SAVE10 (+ more on site).")
  const compactFactParts = [];
  if (qf.price) compactFactParts.push(qf.price);
  if (qf.endDate) compactFactParts.push(`Through ${qf.endDate}`);
  else if (qf.launchDate) compactFactParts.push(`Starts ${qf.launchDate}`);
  if (primaryCode) {
    compactFactParts.push(`Code ${primaryCode}${hasMultipleCodes ? " (+ more on site)" : ""}`);
  }
  const compactFactLine = compactFactParts.length > 0 ? `${compactFactParts.join(" · ")}.` : "";

  let chosenBskyDetail = "";
  if (bskyDetailBudget >= 32) {
    // Prefer a complete sentence that fits cleanly inside the remaining budget
    for (const cand of rawBskyCandidates) {
      const firstSentence = splitSentencesSafe(cand)[0]?.trim() || "";
      if (firstSentence.length >= 24 && firstSentence.length <= bskyDetailBudget) {
        chosenBskyDetail = firstSentence;
        break;
      }
    }
    // Otherwise try compact quick facts if clean and complete
    if (!chosenBskyDetail && compactFactLine && compactFactLine.length <= bskyDetailBudget) {
      chosenBskyDetail = compactFactLine;
    }
    // Otherwise use sentence-aware clamp on top candidate (avoiding dangling prepositions)
    if (!chosenBskyDetail && rawBskyCandidates[0]) {
      chosenBskyDetail = clampAtSentence(rawBskyCandidates[0], bskyDetailBudget);
    }
    // Append primary promo code if room allows and not already present
    if (
      primaryCode &&
      !chosenBskyDetail.toUpperCase().includes(primaryCode.toUpperCase())
    ) {
      const codeBit = ` Code ${primaryCode}${hasMultipleCodes ? " (+ more on site)" : ""}.`;
      if (chosenBskyDetail.length + codeBit.length <= bskyDetailBudget) {
        chosenBskyDetail = `${chosenBskyDetail.replace(/[.!?]+$/, "")}.${codeBit}`;
      }
    }
  }

  const bskyBodyBase = chosenBskyDetail ? `${opener}\n\n${chosenBskyDetail}` : opener;
  const text = clampCaption(
    `${bskyBodyBase}${bskyMentionSuffix}`.trim(),
    bskyUrl,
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

export {
  scrubCompetitors,
  pickHook,
  stripMarkdownForSocial,
  clampToBudget,
  clampAtSentence,
  appendSocialUtm,
  tagBrandBiteUrlsInText,
  clampCaption,
  formatTextForChannel,
  getChannelText,
  pickPostEmoji,
  buildTagLineForEntity,
  resolveVerifiedInstagramUserTags,
  resolveVerifiedBlueskyHandles,
  buildRichPlatformCaptions,
};
