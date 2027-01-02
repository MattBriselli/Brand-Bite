#!/usr/bin/env node
/**
 * BrandBite Editorial Quality Audit & Email Reporter
 *
 * Audits all auto-originals published within the last N hours (default: 26h)
 * across 17 editorial quality rules, computes 3 north-star quality metrics
 * (first-pass clean rate, real-drop share, crossover precision), generates a
 * ready-to-paste "Copy for Antigravity" prompt for any findings, and optionally
 * emails Matt via api.eatbrandbite.com/admin/send-editorial-audit.
 *
 * Usage:
 *   node scripts/audit-recent-posts.mjs [--hours 26] [--dry-run] [--send]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { classifyBrand } from "./sync-feeds.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SEND_ENDPOINT =
  process.env.BRANDBITE_AUDIT_EMAIL_URL ||
  "https://api.eatbrandbite.com/admin/send-editorial-audit";

const BARE_PUBLISHER_RE =
  /\]\((https?:\/\/(?:www\.)?(?:delish|qsrmagazine|tastingtable|foodrepublic|thetakeout|sporked|theimpulsivebuy|brandeating|mashed|eatthis|parade|foxnews)\.com\/?)\)/i;
const SLOP_RE =
  /Check Availability|Use Official Apps|Verify deals at your local|\*\*Check Your Local Store:\*\*|Happy ordering!|Stay up-to-date on the latest fast food|offering something for every taste/i;
const NEGATIVE_FILLER_RE =
  /`CODE`\s+not\s+required|\*\*Promo Code:\*\*\s*None|with no (?:verified )?promo code|prices? not (?:yet )?(?:announced|specified)|spotted by [A-Z][a-z]+/i;
const CALORIE_RE = /\b\d{2,4}\s*calories\b|\bNutrition Facts\b/i;
const DAIRY_PRODUCT_RE =
  /\b(ice cream|milkshakes?|protein shakes?|frozen shakes?|malted shakes?|(?:chocolate|vanilla|strawberry|oreo|caramel|mint|cookie|pumpkin|peppermint)\s+shakes?|lattes?|cold foam|creamers?|frozen custard|custard|gelato|frozen yogurt|frappuccinos?|blizzards?|mcflurrys?|sundaes?)\b/i;
const DAIRY_FREE_MENTION_RE = /\b(dairy[- ]free|oat\s*milk|plant[- ]based|non[- ]dairy|almond\s*milk|vegan)\b/i;
const RETROSPECTIVE_RE =
  /\bevery\s+new\s+menu\s+item\b|\beverything\s+.*\bdropped\s+in\s+20\d{2}\b|\byear\s+in\s+review\b/i;
const FAKE_CROSSOVER_TITLE_RE =
  /\b(vs\.?|versus|beats?|tops?|outperforms?|outshines?|eclipses?|crushes?|trounces?|bests?|surpasses?|dethrones?|wins?\s+over|prefers?|prefer|dupe|knockoff|copycat|heavier than|cheaper than|better than|tastier|not\s+(?:starbucks|dunkin|mcdonald|wendy|costco|aldi|trader joe)|among\s+(?:boomers|millennials|gen\s*z)|ranks?\s+no\.?\s*\d|taste test)\b/i;
const IMAGE_BRAND_TOKENS = [
  { token: "starbucks", re: /starbucks/i },
  { token: "mcdonalds", re: /mcdonald/i },
  { token: "dunkin", re: /dunkin/i },
  { token: "wendys", re: /wendy/i },
  { token: "tacobell", re: /taco\s*bell/i },
  { token: "chipotle", re: /chipotle/i },
  { token: "popeyes", re: /popeyes/i },
  { token: "dominos", re: /domino/i },
  { token: "pizzahut", re: /pizza\s*hut/i },
  { token: "burgerking", re: /burger\s*king/i },
  { token: "chickfila", re: /chick-?fil-?a/i },
  { token: "krispykreme", re: /krispy\s*kreme/i },
  { token: "crumbl", re: /crumbl/i },
];

const KNOWN_BRAND_HOSTS = [
  { name: /papa john/i, host: "papajohns.com" },
  { name: /pizza hut/i, host: "pizzahut.com" },
  { name: /domino/i, host: "dominos.com" },
  { name: /costco/i, host: "costco.com" },
  { name: /starbucks/i, host: "starbucks.com" },
  { name: /taco bell/i, host: "tacobell.com" },
  { name: /chipotle/i, host: "chipotle.com" },
  { name: /mcdonald/i, host: "mcdonalds.com" },
  { name: /wendy/i, host: "wendys.com" },
  { name: /culver/i, host: "culvers.com" },
  { name: /aldi/i, host: "aldi.us" },
  { name: /dunkin/i, host: "dunkindonuts.com" },
];

export function auditPost(art, { history = null, nowDate = new Date() } = {}) {
  const findings = [];
  const sectionText = (art.sections || [])
    .flatMap((s) => [
      s?.heading || "",
      ...(s?.items || []),
      ...(s?.tryItems || []),
      ...(s?.skipItems || []),
    ])
    .join(" ");
  const bodyText = (art.body || []).join(" ");
  const fullText = `${art.title || ""} ${art.subtitle || ""} ${art.tldr || ""} ${art.quickFacts?.dietaryNote || ""} ${sectionText} ${bodyText}`;

  // 1. Calorie / nutrition leak (FAIL)
  if (CALORIE_RE.test(fullText)) {
    findings.push({
      severity: "FAIL",
      code: "CALORIE_LEAK",
      msg: "Contains calorie/nutrition counts (violates Zero Calorie Counting rule).",
    });
  }

  // 2. Dupe / retailer attribution check (FAIL)
  if (
    /\bdupe|knockoff|copycat|own version of\b/i.test(fullText) &&
    /costco|aldi|trader joe|sam's club|target|walmart/i.test(fullText) &&
    /starbucks|crumbl|chick-fil-a|dunkin/i.test(art.title || "") &&
    !/costco|aldi|trader joe|sam's club|target|walmart/i.test(art.title || "")
  ) {
    findings.push({
      severity: "FAIL",
      code: "DUPE_ATTRIBUTION",
      msg: "Headline mentions the mimicked brand without naming the actual retailer selling the dupe.",
    });
  }

  // 3. Brand-domain link mismatch (FAIL)
  for (const m of fullText.matchAll(/\[([^\]]{2,50})\]\((https?:\/\/[^)]+)\)/g)) {
    const anchor = m[1];
    const url = m[2].toLowerCase();
    for (const rule of KNOWN_BRAND_HOSTS) {
      if (rule.name.test(anchor) && !url.includes(rule.host)) {
        const wrongBrand = KNOWN_BRAND_HOSTS.find((other) => url.includes(other.host));
        if (wrongBrand) {
          findings.push({
            severity: "FAIL",
            code: "BRAND_LINK_MISMATCH",
            msg: `Link text "${anchor}" points to ${wrongBrand.host} instead of ${rule.host}.`,
          });
        }
      }
    }
  }

  // 4. Raw URLs in whereToGet / markdown link text / bare publisher homepages (FAIL/WARN)
  if (/^https?:\/\//i.test(art.quickFacts?.whereToGet || "")) {
    findings.push({
      severity: "FAIL",
      code: "RAW_URL_WHERETOGET",
      msg: `quickFacts.whereToGet contains raw URL "${art.quickFacts.whereToGet}".`,
    });
  }
  if (/\[https?:\/\/[^\]]+\]\(https?:\/\//.test(fullText)) {
    findings.push({
      severity: "FAIL",
      code: "RAW_URL_LINK_TEXT",
      msg: "Body/sections use a raw URL as markdown link text.",
    });
  }
  const barePub = bodyText.match(BARE_PUBLISHER_RE);
  if (barePub) {
    findings.push({
      severity: "WARN",
      code: "BARE_PUBLISHER_LINK",
      msg: `Links to bare publisher homepage (${barePub[1]}) instead of the specific article URL.`,
    });
  }

  // 5. Negative / fake promo-code filler (FAIL)
  if (NEGATIVE_FILLER_RE.test(fullText)) {
    findings.push({
      severity: "FAIL",
      code: "NEGATIVE_INFO_FILLER",
      msg: "Contains missing-info filler ('Promo Code: None', 'prices not announced', or blog tipster name).",
    });
  }

  // 6. Generic AI slop (WARN)
  if (SLOP_RE.test(fullText)) {
    findings.push({
      severity: "WARN",
      code: "GENERIC_SLOP",
      msg: "Contains generic filler tips or AI closing cliché ('Check Availability', 'Use Official Apps', 'Happy ordering!').",
    });
  }

  // 7. Vague teaser without named items (WARN)
  const vagueMatch = fullText.match(/\b(?:adds?|drops?|launches?|features?)\s+(\d+)\s+(?:new\s+)?(?:value\s+)?(?:menu\s+)?(?:items?|flavors?|drinks?)\b/i);
  if (vagueMatch && Number(vagueMatch[1]) >= 2) {
    const boldCount = (sectionText.match(/\*\*[^*]{3,50}\*\*/g) || []).length;
    if (boldCount < Number(vagueMatch[1])) {
      findings.push({
        severity: "WARN",
        code: "VAGUE_UNLISTED_ITEMS",
        msg: `Mentions "${vagueMatch[0]}" but may not name all specific items in the sections.`,
      });
    }
  }

  // 8. Stale month/year or mid-word chop in seoTitle (FAIL/WARN)
  if (
    nowDate.getUTCMonth() >= 10 &&
    new RegExp(`\\bJan(?:uary)?\\s+${nowDate.getUTCFullYear()}\\b`, "i").test(art.seoTitle || "")
  ) {
    findings.push({
      severity: "FAIL",
      code: "STALE_SEO_DATE",
      msg: `seoTitle "${art.seoTitle}" cites Jan ${nowDate.getUTCFullYear()} (stale date).`,
    });
  }
  if (art.seoTitle && /\b(?:Decemb|Novemb|Octob|Septem|Februa)$/i.test(art.seoTitle.trim())) {
    findings.push({
      severity: "WARN",
      code: "CHOPPED_SEO_TITLE",
      msg: `seoTitle "${art.seoTitle}" appears truncated mid-word.`,
    });
  }

  // 9. Truncated mid-clause subtitle (WARN)
  if (art.subtitle && art.subtitle.endsWith("…")) {
    findings.push({
      severity: "WARN",
      code: "TRUNCATED_SUBTITLE",
      msg: "Subtitle ends mid-sentence with '…' instead of a clean complete sentence.",
    });
  }

  // 10. Retrospective labeled as active LTO (FAIL)
  if (RETROSPECTIVE_RE.test(art.title || "") && art.type === "Limited-Time Offer") {
    findings.push({
      severity: "FAIL",
      code: "RETROSPECTIVE_AS_LTO",
      msg: "Year-in-review recap is tagged as an active Limited-Time Offer instead of News.",
    });
  }

  // 11. Empty section / Daily Bite misuse / double '&' (FAIL/WARN)
  if (
    Array.isArray(art.sections) &&
    art.sections.some(
      (s) =>
        !(Array.isArray(s?.items) && s.items.length > 0) &&
        !(Array.isArray(s?.tryItems) && s.tryItems.length > 0) &&
        !(Array.isArray(s?.skipItems) && s.skipItems.length > 0)
    )
  ) {
    findings.push({
      severity: "FAIL",
      code: "EMPTY_SECTION",
      msg: "Contains an empty section heading with 0 items.",
    });
  }
  if (/^The Daily Bite:/i.test(art.title || "") && art.brandSlug !== "industry-wire") {
    findings.push({
      severity: "WARN",
      code: "SINGLE_BRAND_DAILY_BITE",
      msg: `Single-brand post (${art.brand}) uses 'The Daily Bite:' roundup prefix.`,
    });
  }
  const titleWithoutBrandAmps = String(art.title || "").replace(/\b(?:Ben & Jerry's|Mac & Cheese|A&W|B&J|PB&J)\b/gi, "BRAND");
  if (((titleWithoutBrandAmps).match(/\s&\s/g) || []).length >= 2) {
    findings.push({
      severity: "WARN",
      code: "DOUBLE_AMPERSAND_TITLE",
      msg: `Title uses multiple '&' separators: "${art.title}".`,
    });
  }

  // 12. Dairy-free / oat-milk watch check (WARN)
  if (DAIRY_PRODUCT_RE.test(art.title || "") && !DAIRY_FREE_MENTION_RE.test(fullText)) {
    findings.push({
      severity: "WARN",
      code: "MISSING_DAIRY_FREE_NOTE",
      msg: "Covers a dairy item without checking/noting dairy-free or oat-milk options.",
    });
  }

  // 13. Brand vs. title mismatch (FAIL)
  if (
    art.brandSlug &&
    art.brandSlug !== "industry-wire" &&
    art.brand &&
    !/the daily bite/i.test(art.brand)
  ) {
    const normBrand = String(art.brand).toLowerCase().replace(/[^a-z0-9]/g, "");
    const normTitle = String(art.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const brandCore = normBrand.replace(/(?:drivethru|coffee|restaurants?|bakery|inc|llc|usa)$/g, "");
    if (brandCore.length >= 3 && !normTitle.includes(brandCore.slice(0, Math.min(6, brandCore.length)))) {
      const titleBrand = classifyBrand(art.title || "");
      if (
        titleBrand.brandSlug !== "industry-wire" &&
        titleBrand.brandSlug !== art.brandSlug
      ) {
        findings.push({
          severity: "FAIL",
          code: "BRAND_TITLE_MISMATCH",
          msg: `Tagged as brand "${art.brand}" (${art.brandSlug}) but title is about "${titleBrand.brand}" (${titleBrand.brandSlug}).`,
        });
      }
    }
  }

  // 14. Hero image basename names a different brand not in the post (FAIL)
  if (art.image && typeof art.image === "string") {
    try {
      const imgFile = path.posix
        .basename(new URL(art.image).pathname)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const postBrandContext = `${art.brand || ""} ${art.title || ""} ${(art.crossoverBrands || []).join(" ")} ${sectionText}`;
      for (const b of IMAGE_BRAND_TOKENS) {
        if (imgFile.includes(b.token) && !b.re.test(postBrandContext)) {
          findings.push({
            severity: "FAIL",
            code: "IMAGE_BRAND_MISMATCH",
            msg: `Hero image filename references "${b.token}" which is not covered in this post.`,
          });
          break;
        }
      }
    } catch {
      // Ignore malformed image URL
    }
  }

  // 15. Dangling truncated seoTitle (WARN)
  if (
    art.seoTitle &&
    /(?:\$\d+(?:\.\d{1,2})?|[:&]|\b(?:a|an|and|at|by|for|from|in|of|on|or|the|to|with))$/i.test(
      art.seoTitle.trim()
    )
  ) {
    findings.push({
      severity: "WARN",
      code: "DANGLING_SEO_TITLE",
      msg: `seoTitle "${art.seoTitle}" ends awkwardly on a dangling price, preposition, or punctuation.`,
    });
  }

  // 16. Fake crossover flag on comparison/dupe/negation post (FAIL)
  if (art.isCrossover && FAKE_CROSSOVER_TITLE_RE.test(art.title || "")) {
    findings.push({
      severity: "FAIL",
      code: "FAKE_CROSSOVER",
      msg: `Flagged isCrossover=true on a comparison/dupe/negation headline ("${art.title}").`,
    });
  }

  // 17. Obvious category vs. title mismatch (WARN)
  if (
    art.category === "Burgers & Sandwiches" &&
    /\b(cookie|cookies|donut|doughnut|brownie|cake|cupcake|ice cream|gelato|pastry|candy|chocolate)\b/i.test(
      art.title || ""
    ) &&
    !/\b(burger|sandwich|sub|hoagie|slider|melt)\b/i.test(art.title || "")
  ) {
    findings.push({
      severity: "WARN",
      code: "CATEGORY_TITLE_MISMATCH",
      msg: `Categorized as "${art.category}" despite sweet/dessert headline ("${art.title}").`,
    });
  }

  const socialEntry = history?.publishedBySlug?.[art.slug] || null;
  const failCount = findings.filter((f) => f.severity === "FAIL").length;
  const warnCount = findings.filter((f) => f.severity === "WARN").length;
  const status = failCount > 0 ? "FAIL" : warnCount > 0 ? "WARN" : "PASS";

  return {
    slug: art.slug,
    title: art.title,
    url: `https://eatbrandbite.com/reviews/${art.slug}?ignore_analytics=1`,
    publishedAt: art.publishedTimestamp || art.publishedAt,
    brand: art.brand,
    type: art.type,
    status,
    failCount,
    warnCount,
    findings,
    postedToSocials: Boolean(socialEntry),
  };
}

export function computeQualityMetrics(recentPosts, results, recentGateEvents = []) {
  const total = recentPosts.length;
  const repairedSlugs = new Set(
    recentGateEvents
      .filter((e) => e.action === "repaired" && e.slug)
      .map((e) => e.slug)
  );
  const blockedCount = recentGateEvents.filter((e) => e.action === "blocked").length;

  const firstPassCleanCount = results.filter(
    (r) => r.findings.length === 0 && !repairedSlugs.has(r.slug)
  ).length;
  const firstPassCleanPct =
    total > 0 ? Math.round((firstPassCleanCount / total) * 100) : 100;

  const realDropCount = recentPosts.filter(
    (p) =>
      ["Deal", "Limited-Time Offer", "New Drop", "Review"].includes(p.type) ||
      /^The Daily Bite:/i.test(p.title || "")
  ).length;
  const realDropPct = total > 0 ? Math.round((realDropCount / total) * 100) : 100;
  const aggregatorNewsCount = total - realDropCount;

  const crossoverPublishedCount = recentPosts.filter((p) => Boolean(p.isCrossover)).length;
  const falseCrossoverCount = results.filter((r) =>
    r.findings.some((f) => f.code === "FAKE_CROSSOVER")
  ).length;
  const falseCrossoversBlockedOrRepaired = recentGateEvents.filter(
    (e) => Array.isArray(e.codes) && e.codes.includes("FAKE_CROSSOVER")
  ).length;

  return {
    total,
    firstPassCleanCount,
    firstPassCleanPct,
    repairedCount: repairedSlugs.size,
    blockedCount,
    realDropCount,
    realDropPct,
    aggregatorNewsCount,
    crossoverPublishedCount,
    falseCrossoverCount,
    falseCrossoversBlockedOrRepaired,
  };
}

async function runCli() {
  const args = process.argv.slice(2);
  const hoursIdx = args.indexOf("--hours");
  const hoursEq = args.find((a) => a.startsWith("--hours="));
  const rawHours = hoursEq ? hoursEq.split("=")[1] : hoursIdx >= 0 ? args[hoursIdx + 1] : null;
  const HOURS =
    rawHours !== null && Number.isFinite(Number(rawHours))
      ? Math.min(Math.max(Number(rawHours), 1), 168)
      : 26;
  const SHOULD_SEND = args.includes("--send") && !args.includes("--dry-run");
  const ONLY_ISSUES = args.includes("--only-issues");

  const originals = JSON.parse(
    fs.readFileSync(path.join(ROOT, "src/data/auto-originals.json"), "utf8")
  );
  const history = JSON.parse(
    fs.readFileSync(path.join(ROOT, "src/data/trend-alerts-history.json"), "utf8")
  );

  const nowMs = Date.now();
  const cutoffMs = nowMs - HOURS * 3600 * 1000;
  const nowDate = new Date(nowMs);

  const recentPosts = originals.filter((o) => {
    const ts = Date.parse(o.publishedTimestamp || `${o.publishedAt}T12:00:00Z`);
    return Number.isFinite(ts) && ts >= cutoffMs;
  });

  const recentGateEvents = (history.gateEvents || []).filter((e) => {
    const ts = Date.parse(e.at || "");
    return Number.isFinite(ts) && ts >= cutoffMs;
  });

  const results = recentPosts.map((art) => auditPost(art, { history, nowDate }));
  const metrics = computeQualityMetrics(recentPosts, results, recentGateEvents);
  const failedPosts = results.filter((r) => r.status === "FAIL");
  const warnedPosts = results.filter((r) => r.status === "WARN");
  const passedPosts = results.filter((r) => r.status === "PASS");

  const escHtml = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  // Build ready-to-paste "Copy for Antigravity" block
  const flagged = results.filter((r) => r.findings.length > 0);
  const copyForAntigravity =
    flagged.length > 0
      ? [
          `Fix these BrandBite editorial audit findings in src/data/auto-originals.json, patch the upstream generator/guardrails, and add a regression fixture to scripts/test-editorial-pipeline.mjs so they never recur:`,
          ...flagged.map(
            (r) =>
              `- ${r.slug} (${r.status}): ${r.findings.map((f) => `[${f.code}] ${f.msg}`).join(" | ")}`
          ),
          `Then rebuild, verify with node scripts/verify-site-integrity.mjs, commit, push, and deploy live.`,
        ].join("\n")
      : `All ${results.length} BrandBite post(s) from the last ${HOURS}h passed all 17 editorial quality checks — no fixes needed!`;

  const dateLabel = nowDate.toISOString().slice(0, 10);
  const statusLabel =
    results.length === 0
      ? "NO NEW POSTS"
      : failedPosts.length > 0
      ? `${failedPosts.length} FAIL / ${warnedPosts.length} WARN`
      : warnedPosts.length > 0
      ? `${warnedPosts.length} WARN`
      : "ALL CLEAN";
  const subject = `[BrandBite Editorial Audit] ${dateLabel} — ${statusLabel}`;

  const metricsSummaryLine =
    metrics.total > 0
      ? `North-Star Quality: ${metrics.firstPassCleanPct}% first-pass clean (${metrics.firstPassCleanCount}/${metrics.total}), ${metrics.realDropPct}% real drops/deals/roundups (${metrics.realDropCount}/${metrics.total} vs ${metrics.aggregatorNewsCount} news/comparisons), ${metrics.falseCrossoverCount} false crossovers (${metrics.crossoverPublishedCount} published${metrics.falseCrossoversBlockedOrRepaired ? `, ${metrics.falseCrossoversBlockedOrRepaired} caught pre-publish` : ""}).`
      : null;

  const gateSummaryLine =
    recentGateEvents.length > 0
      ? `- Pre-publish gate auto-repaired/blocked ${recentGateEvents.length} issue(s) before publishing: ${recentGateEvents
          .slice(0, 5)
          .map((e) => `${e.action}:${(e.codes || []).join("+")}`)
          .join(", ")}.`
      : null;

  const knowText = [
    `- Audited ${results.length} new post(s) from the last ${HOURS}h: ${passedPosts.length} PASS, ${warnedPosts.length} WARN, ${failedPosts.length} FAIL.`,
    ...(metricsSummaryLine ? [`- ${metricsSummaryLine}`] : []),
    ...(gateSummaryLine ? [gateSummaryLine] : []),
    ...results.map((r) => {
      const icon = r.status === "PASS" ? "✅" : r.status === "WARN" ? "⚠️" : "❌";
      const detail =
        r.findings.length > 0
          ? ` — ${r.findings.map((f) => f.msg).join(" ")}`
          : " — passed all 17 quality checks.";
      return `- ${icon} ${r.title} (${r.url})${detail}`;
    }),
  ];

  const doText =
    flagged.length > 0
      ? [
          `- Copy the "Copy for Antigravity" block below into BrandBite chat to fix all ${flagged.length} flagged post(s) and tighten the pipeline.`,
        ]
      : [`- Nothing — every post from the last ${HOURS}h passed all 17 quality checks cleanly.`];

  const text = [
    `Matt commissioned his AI assistant to run this ${HOURS}-hour BrandBite editorial quality audit:`,
    ``,
    `1. WHAT YOU NEED TO KNOW`,
    ...knowText,
    ``,
    `2. WHAT YOU NEED TO DO`,
    ...doText,
    ``,
    `3. COPY FOR ANTIGRAVITY`,
    copyForAntigravity,
    ``,
    `— BrandBite AI Assistant`,
  ].join("\n");

  const knowHtml = [
    `<strong>Summary:</strong> Audited ${results.length} post(s) from the last ${HOURS}h — <strong>${passedPosts.length} PASS</strong>, ${warnedPosts.length} WARN, ${failedPosts.length} FAIL.`,
    ...(metricsSummaryLine ? [`<strong>${escHtml(metricsSummaryLine.split(":")[0])}:</strong> ${escHtml(metricsSummaryLine.slice(metricsSummaryLine.indexOf(":") + 1).trim())}`] : []),
    ...(gateSummaryLine ? [escHtml(gateSummaryLine.replace(/^- /, ""))] : []),
    ...results.map((r) => {
      const icon = r.status === "PASS" ? "✅" : r.status === "WARN" ? "⚠️" : "❌";
      const detail =
        r.findings.length > 0
          ? ` — ${escHtml(r.findings.map((f) => f.msg).join(" "))}`
          : " — passed all 17 checks.";
      return `${icon} <a href="${escHtml(r.url)}"><strong>${escHtml(r.title)}</strong></a>${detail}`;
    }),
  ];

  const doHtml =
    flagged.length > 0
      ? [
          `Paste the <strong>Copy for Antigravity</strong> box below into Antigravity to fix all ${flagged.length} flagged post(s) and harden any remaining gaps.`,
        ]
      : [`Nothing — all posts in the last ${HOURS}h passed cleanly.`];

  const html = `<!doctype html>
<html>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:600px;margin:0;padding:12px 4px;">
  <p style="margin:0 0 14px;color:#6b7280;font-size:13px;">Matt commissioned his AI assistant to run this ${HOURS}-hour BrandBite editorial quality audit:</p>
  <h3 style="margin:0 0 6px;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;color:#111827;">1. What you need to know</h3>
  <ul style="margin:0 0 16px;padding-left:18px;">
    ${knowHtml.map((item) => `<li style="margin:0 0 6px;">${item}</li>`).join("\n    ")}
  </ul>
  <h3 style="margin:0 0 6px;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;color:#111827;">2. What you need to do</h3>
  <ul style="margin:0 0 16px;padding-left:18px;">
    ${doHtml.map((item) => `<li style="margin:0 0 6px;">${item}</li>`).join("\n    ")}
  </ul>
  <h3 style="margin:0 0 6px;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;color:#111827;">3. Copy for Antigravity</h3>
  <pre style="margin:0 0 16px;padding:12px;background:#f3f4f6;border:1px solid #d1d5db;border-radius:8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;line-height:1.45;white-space:pre-wrap;color:#111827;">${escHtml(copyForAntigravity)}</pre>
  <p style="margin:0;color:#6b7280;font-size:13px;">— BrandBite AI Assistant</p>
</body>
</html>`;

  console.log(`Subject: ${subject}\n`);
  console.log(text);

  if (SHOULD_SEND) {
    if (ONLY_ISSUES && flagged.length === 0) {
      console.log(`\n✅ All ${results.length} post(s) clean — suppressing all-green email (--only-issues).`);
      process.exit(0);
    }
    const token = (process.env.DROP_EMAILS_API_TOKEN || process.env.GH_WORKFLOW_TOKEN || "").trim();
    if (!token) {
      console.error("\n❌ Missing DROP_EMAILS_API_TOKEN — cannot send audit email.");
      process.exit(1);
    }
    const res = await fetch(SEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ subject, text, html }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.sent) {
      console.error(`\n❌ Audit email send failed (${res.status}):`, data);
      process.exit(1);
    }
    console.log(`\n✅ Editorial audit email sent to ${data.to}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCli();
}
