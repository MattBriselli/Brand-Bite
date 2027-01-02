#!/usr/bin/env node
/**
 * Brand-direct email drop ingestion bridge for BrandBite's 3x/day publishing pipeline.
 *
 * Fetches ingested newsletters from https://api.eatbrandbite.com/drop-emails (D1: brand_drop_emails),
 * filters out welcome/signup/verification/confirmation emails, verifies real product images
 * (HTTP 200 + image/* + >= 12KB), matches senders to BrandBite's 169+ brand directory, and
 * converts actionable drops into structured feed candidates for scripts/queue-buffer.mjs.
 *
 * CLI Usage:
 *   DROP_EMAILS_API_TOKEN=... node scripts/fetch-drop-emails.mjs [--unprocessed] [--limit=20] [--test]
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { classifyCategory } from "./sync-feeds.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ARTICLES_PATH = path.resolve(__dirname, "../src/data/articles.ts");
const API_BASE = "https://api.eatbrandbite.com";

const WELCOME_OR_TRANSACTIONAL_RE =
  /\b(welcome|confirm your|verify your|validate account|email validation|verification code|one-time code|login code|sign[- ]?in code|passcode|security code|auth(?:entication)? code|\d{4,8}\s+is your\b|privacy center|log into\b|subscribed|subscription success|subscription confirmed|thank you for signing up|thanks for joining|thanks for subscribing|thanks for creating|you['’]?re on the list|you['’]?re almost there|you['’]?re officially (?:a|an|in)\b|your inbox just got|start enjoying your\b|membership now|welcome to our eclub|eclub|first (?:online )?order|first purchase|new subscriber|welcome gift|birthday reward|complimentary .{0,25}is on its way|don['’]?t forget your (?:free|welcome|reward)|your code expires|hey friend\b|your .{0,30}coupon is ready|click to access your .{0,25}coupon|claim your .{0,25}coupon|onboarding|password|reset your|order confirmation|receipt|say hello to|hi [a-z0-9' -]+ lover)\b/i;

const GENERIC_APP_OR_LOYALTY_AD_RE =
  /\b(download (?:the|our) .{0,30}app|get the .{0,25}app|make the most of your perks|easiest way to .{0,30}rewards|earn (?:crowns|points|stars|rewards)\b.{0,45}\b(?:find deals|redeem free food)|join .{0,25}rewards|unlock .{0,25}perks|with the .{0,20}app!?)\b/i;

// Evergreen loyalty tier / redemption-chart onboarding emails (e.g. Starbucks NMO Step 6:
// "Redeem 25 Stars for $1 off, 60 Stars for $2 off... Green / Gold / Reserve")
const LOYALTY_TIER_EXPLAINER_RE =
  /\b(redeem\s+\d+\s+(?:stars|points|crowns|rewards?)\s+for\b|earn\s+\d+(?:\.\d+)?\s+(?:stars|points|crowns)\s+per\s+\$1\b|how\s+to\s+(?:earn|redeem)\s+(?:your\s+)?(?:stars|points|rewards)\b|(?:green|gold|reserve|silver|platinum)\s+(?:tier|status|level)\b.{0,80}\b(?:stars|points|birthday)|starbucks\s+rewards\s+tiers?)\b/i;

const ONBOARDING_ASSET_URL_RE =
  /(?:^|[/_-])(?:nmo[_-]?step\d*|new[_-]?member[_-]?onboarding|onboarding[_-]?step|welcome[_-]?step\d*)(?:[/_.-]|$)/i;

const TIMED_LOYALTY_EVENT_RE =
  /\b(double\s+(?:star|point)s?\s+day|bonus\s+(?:star|point)s?\s+(?:today|through|until|when|this)|limited[- ]time|today\s+only|this\s+week\s+only|ends\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{1,2}\/\d{1,2})|bogo|buy\s+one[, ]+(?:and\s+)?get\s+one|\d{1,2}%\s*off)\b/i;

const SINGLE_USE_CODE_CONTEXT_RE =
  /\b(one[- ]time|single[- ]use|unique\s+(?:promo\s+)?code|personal\s+code|exclusive\s+to\s+you|just\s+for\s+you|valid\s+for\s+one\s+use|sign[- ]?up\s+(?:code|offer|discount|bonus|reward)|welcome\s+(?:code|offer|discount|gift)|first\s+(?:order|purchase)|new\s+subscribers?\s+only|thanks?\s+for\s+(?:signing\s+up|subscribing|joining)|birthday\s+(?:code|reward|treat))\b/i;

const SIGNUP_OR_UNIQUE_CODE_NAME_RE =
  /^(?:WELCOME|SIGNUP|JOIN|FIRST|HELLO|NEWBIE|NEWSUB|SUB|BDAY|BIRTHDAY|THANKYOU|THANKS)[A-Z0-9_-]*$/i;

/**
 * Returns true if a promo code looks like a randomly generated single-use token
 * (e.g. "A7K9-M2P4", "X8F3K29PL", "BB-94KF2X") rather than a public campaign code
 * (e.g. "TAKE20", "BLKFRI", "COOKIE26", "BOGO").
 */
export function isLikelySingleUseCode(code, textBody = "") {
  const c = String(code || "").trim();
  if (!c) return true;
  if (SIGNUP_OR_UNIQUE_CODE_NAME_RE.test(c)) return true;
  // Multi-segment hyphenated tokens or long high-entropy alphanumeric hashes
  if (/^[A-Z0-9]{2,6}-[A-Z0-9]{3,8}(?:-[A-Z0-9]{2,8})?$/i.test(c)) return true;
  const digits = (c.match(/\d/g) || []).length;
  const letters = (c.match(/[A-Za-z]/g) || []).length;
  if (c.length >= 9 && digits >= 3 && letters >= 3) return true;
  // Alternating letter/digit transitions (e.g. "K4M9P2X7") indicate random tokens
  const transitions = (c.match(/[A-Za-z]\d|\d[A-Za-z]/g) || []).length;
  if (transitions >= 3) return true;

  // Check surrounding 160-char window in email body for single-use / sign-up language
  if (textBody) {
    const idx = textBody.toUpperCase().indexOf(c.toUpperCase());
    if (idx !== -1) {
      const windowStart = Math.max(0, idx - 160);
      const windowEnd = Math.min(textBody.length, idx + c.length + 160);
      const surrounding = textBody.slice(windowStart, windowEnd);
      if (SINGLE_USE_CODE_CONTEXT_RE.test(surrounding)) return true;
    }
  }
  return false;
}

export function filterShareablePromoCodes(codes = [], textBody = "") {
  const shareable = [];
  const blocked = [];
  for (const raw of codes || []) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    if (isLikelySingleUseCode(clean, textBody)) {
      blocked.push(clean);
    } else {
      shareable.push(clean);
    }
  }
  return { shareable, blocked };
}

function scrubBlockedCodes(text, blockedCodes = []) {
  let out = String(text || "");
  for (const code of blockedCodes) {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "[private code omitted]");
  }
  return out;
}

const CONCRETE_DEAL_SIGNAL_RE =
  /\b(bogo|buy one[, ]+(?:and )?get one|\d{1,2}%\s*off|\$\d+(?:\.\d{2})?\s*(?:off|deal|meal|box|dozen|combo|bowl|pizza|burger|sandwich|drink|latte|coffee|taco|burrito|wings|sub|fries)|free\s+(?:shipping|delivery|donut|doughnut|coffee|latte|drink|fries|nuggets|burger|sandwich|taco|burrito|pizza|cookie|scoop|cone|shake|bagel|wings|sub|pancakes|entree|appetizer)\s+(?:with|on|today|through|until|this|every|when))\b/i;

const CONCRETE_DROP_SIGNAL_RE =
  /\b(limited[- ]time|limited edition|now available|introducing\b|just dropped|is back\b|returns?\s+(?:to|for)|new\s+[a-z0-9'&-]+(?:\s+[a-z0-9'&-]+){0,4}\s+(?:menu|flavor|flavors|drink|drinks|latte|burger|sandwich|pizza|donut|doughnut|cookie|cookies|ice cream|shake|nuggets|taco|bowl|collection|collab|collaboration|lineup|dozen))\b/i;

function cleanEmailTextForScreening(textBody = "") {
  return String(textBody || "")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/(?:\?\s*){4,}/g, " ")
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(
      (line) =>
        line.length >= 20 &&
        !/^(?:view online|view in browser|order now|menu|catering|locations|best sellers|privacy policy|unsubscribe|contact us|shop now|download now)$/i.test(
          line
        ) &&
        !/unsubscribe|privacy policy|this email was sent to|all rights reserved/i.test(line)
    )
    .join("\n");
}

const SEGMENT_TO_CATEGORY = {
  "Fast Food": "Burgers & Sandwiches",
  "Coffee & Bakery": "Coffee & Drinks",
  "Snacks & Packaged": "Chips & Crisps",
  "Ice Cream & Frozen": "Cookies & Sweets",
  "Pizza & Wings": "Pizza & Italian",
  "Casual & Diner": "Burgers & Sandwiches",
  "Grocery": "Frozen & Grocery",
  "Beverages": "Coffee & Drinks",
};

export function getDropEmailsToken() {
  return (
    process.env.DROP_EMAILS_API_TOKEN ||
    process.env.GH_WORKFLOW_TOKEN ||
    process.env.BRANDBITE_ADMIN_TOKEN ||
    ""
  ).trim();
}

export async function loadBrandDirectoryIndex() {
  const src = await fs.readFile(ARTICLES_PATH, "utf8");
  const brands = [];
  const re =
    /"name":\s*"([^"]+)"[\s\S]{0,120}?"slug":\s*"([^"]+)"[\s\S]{0,160}?"segment":\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(src))) {
    const [, name, slug, segment] = m;
    brands.push({
      name,
      slug,
      segment,
      category: SEGMENT_TO_CATEGORY[segment] || "Burgers & Sandwiches",
      normName: name.toLowerCase().replace(/[^a-z0-9]/g, ""),
      normSlug: slug.toLowerCase().replace(/[^a-z0-9]/g, ""),
    });
  }
  return brands;
}

export function matchBrandForEmail(email, brands) {
  const hay = `${email.fromName || ""} ${email.senderDomain || ""} ${email.fromAddress || ""} ${email.subject || ""}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  let best = null;
  for (const b of brands) {
    if (b.normName.length < 4 && b.normSlug.length < 4) continue;
    if (hay.includes(b.normName) || hay.includes(b.normSlug)) {
      if (!best || b.normName.length > best.normName.length) {
        best = b;
      }
    }
  }
  return best;
}

export function isActionableDropEmail(email) {
  if (!email || email.isConfirmation || email.processed) return false;
  const subject = String(email.subject || "").trim();
  const rawBody = String(email.textBody || "").trim();
  if (!subject || rawBody.length < 140) return false;
  if (WELCOME_OR_TRANSACTIONAL_RE.test(subject)) return false;
  if (WELCOME_OR_TRANSACTIONAL_RE.test(rawBody.slice(0, 1800))) return false;
  if (Array.isArray(email.images) && email.images.some((u) => ONBOARDING_ASSET_URL_RE.test(String(u || "")))) {
    return false;
  }

  const cleanBody = cleanEmailTextForScreening(rawBody);
  if (cleanBody.length < 100) return false;

  const { shareable, blocked } = filterShareablePromoCodes(email.codes, rawBody);
  // Reject welcome/personal code emails where every detected code was blocked as single-use/signup
  if (blocked.length > 0 && shareable.length === 0) return false;

  const screened = `${subject}\n${cleanBody.slice(0, 1400)}`;
  const hasCodes = shareable.length > 0;
  const hasConcreteDeal = CONCRETE_DEAL_SIGNAL_RE.test(screened);
  const hasConcreteDrop = CONCRETE_DROP_SIGNAL_RE.test(screened);

  // Reject evergreen loyalty tier / redemption-chart onboarding emails unless tied to a real timed promo/drop
  if (LOYALTY_TIER_EXPLAINER_RE.test(screened)) {
    return hasCodes || hasConcreteDrop || TIMED_LOYALTY_EVENT_RE.test(screened);
  }

  // Generic app-download / loyalty-program pitches feel like ads unless they carry a concrete public offer
  if (GENERIC_APP_OR_LOYALTY_AD_RE.test(screened)) {
    return hasCodes || hasConcreteDeal;
  }

  return hasCodes || hasConcreteDeal || hasConcreteDrop;
}

export async function verifyEmailImages(images = [], maxChecks = 6) {
  const valid = [];
  const seen = new Set();
  for (const raw of (images || []).slice(0, maxChecks)) {
    const url = String(raw || "").trim();
    if (!url.startsWith("https://") || seen.has(url)) continue;
    seen.add(url);
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "image/jpeg,image/png,image/webp,image/*;q=0.8",
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) continue;
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (!/^image\/(jpeg|jpg|png|webp)/i.test(ct)) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 12 * 1024) continue; // Skip tiny icons/dividers/pixels
      valid.push({ url, contentType: ct.split(";")[0], bytes: buf.length });
    } catch {
      // Skip unreachable/timed-out image URLs
    }
  }
  // Prefer larger hero images (higher resolution product shots over thin banners)
  valid.sort((a, b) => b.bytes - a.bytes);
  return valid;
}

export async function fetchDropEmails({
  token = getDropEmailsToken(),
  limit = 30,
  unprocessed = true,
} = {}) {
  if (!token) return [];
  const url = `${API_BASE}/drop-emails?limit=${encodeURIComponent(String(limit))}&unprocessed=${unprocessed ? "1" : "0"}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`GET /drop-emails failed (HTTP ${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data?.emails) ? data.emails : [];
}

export async function markDropEmailsProcessed(ids = [], { token = getDropEmailsToken() } = {}) {
  const cleanIds = Array.isArray(ids) ? ids.filter(Boolean) : [];
  if (!token || cleanIds.length === 0) return false;
  const res = await fetch(`${API_BASE}/drop-emails`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ids: cleanIds, processed: true }),
    signal: AbortSignal.timeout(8000),
  });
  return res.ok;
}

function buildEmailParagraphs(textBody) {
  return String(textBody || "")
    .split(/\n+/)
    .map((p) => p.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim())
    .filter((p) => p.length >= 30 && !/unsubscribe|privacy policy|view in browser|this email was sent to/i.test(p))
    .slice(0, 12);
}

/**
 * Fetches actionable unprocessed brand emails and converts them into LiveFeedItem-compatible
 * candidates ready for scripts/queue-buffer.mjs (with preExtracted rich text + verified photos).
 */
export async function loadActionableDropEmailItems({
  brandDomains = new Map(),
  now = new Date(),
  limit = 25,
} = {}) {
  const token = getDropEmailsToken();
  if (!token) return [];

  let emails = [];
  try {
    emails = await fetchDropEmails({ token, limit, unprocessed: true });
  } catch (err) {
    console.warn(`⚠️  Could not fetch drop emails: ${err.message}`);
    return [];
  }

  const brands = await loadBrandDirectoryIndex();
  const maxAgeMs = 72 * 60 * 60 * 1000; // Only promote drops received in the last 72h
  const items = [];

  for (const email of emails) {
    if (!isActionableDropEmail(email)) continue;
    const receivedMs = Date.parse(email.receivedAt || "");
    if (Number.isFinite(receivedMs) && now.getTime() - receivedMs > maxAgeMs) continue;

    const verifiedImgs = await verifyEmailImages(email.images, 6);
    if (verifiedImgs.length === 0) continue; // Require at least 1 real verified product photo

    const matchedBrand = matchBrandForEmail(email, brands);
    const brandName = matchedBrand?.name || String(email.fromName || "").trim() || "Brand Drop";
    // Only emit canonical BRANDS slugs; unregistered senders use "industry-wire" so site integrity never fails.
    const brandSlug = matchedBrand?.slug || "industry-wire";
    const officialUrl =
      (matchedBrand?.slug && brandDomains.get(matchedBrand.slug)) ||
      (email.links || []).find((u) => !/unsubscribe|optout|click\.|links\./i.test(u)) ||
      (email.links || [])[0] ||
      "https://eatbrandbite.com";

    const { shareable: codes, blocked: blockedCodes } = filterShareablePromoCodes(
      email.codes,
      email.textBody
    );
    const sanitizedTextBody = scrubBlockedCodes(email.textBody, blockedCodes);
    const paragraphs = buildEmailParagraphs(sanitizedTextBody);
    const hasDeal =
      codes.length > 0 || /\b(bogo|free|%\s*off|\$\d+\s*off|deal|promo|discount|rewards?)\b/i.test(`${email.subject} ${sanitizedTextBody.slice(0, 600)}`);
    const hasLto = /\b(limited[- ]time|limited edition|seasonal|holiday|returns?|new\b|launches?|drops?)\b/i.test(email.subject);
    const type = hasDeal ? "Deal" : hasLto ? "Limited-Time Offer" : "News";

    const excerpt =
      paragraphs[0]?.slice(0, 220) ||
      `${brandName} announced "${email.subject}" directly to subscribers.`;

    items.push({
      id: `email-${email.id}`,
      emailDropId: email.id,
      title: String(email.subject || "").trim(),
      excerpt,
      url: officialUrl,
      image: verifiedImgs[0].url,
      backupImages: verifiedImgs.slice(1).map((v) => v.url),
      brand: brandName,
      brandSlug,
      category:
        matchedBrand?.category ||
        classifyCategory(`${brandName} ${email.subject || ""} ${sanitizedTextBody.slice(0, 400)}`),
      type,
      sourceName: "Brand Direct",
      publishedAt: email.receivedAt || now.toISOString(),
      isCrossover: false,
      crossoverBrandSlugs: [],
      preExtracted: {
        hasRichBody: paragraphs.length > 0 || sanitizedTextBody.length >= 160,
        fullText: sanitizedTextBody.slice(0, 5000),
        paragraphs,
        promoCodes: codes,
        metaDescription: excerpt,
      },
    });
  }

  return items;
}

// CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const token = getDropEmailsToken();
  if (!token) {
    console.error("Missing DROP_EMAILS_API_TOKEN (or GH_WORKFLOW_TOKEN) env var.");
    process.exit(1);
  }
  const isTest = process.argv.includes("--test");
  const unprocessed = process.argv.includes("--unprocessed");
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const limit = Number(limitArg ? limitArg.split("=")[1] : "15") || 15;

  const emails = await fetchDropEmails({ token, limit, unprocessed });
  if (!isTest) {
    console.log(JSON.stringify({ ok: true, count: emails.length, emails }, null, 2));
    process.exit(0);
  }

  const brands = await loadBrandDirectoryIndex();
  console.log(`📬 Pulled ${emails.length} email(s) live from https://api.eatbrandbite.com/drop-emails\n`);
  for (const e of emails) {
    const matched = matchBrandForEmail(e, brands);
    const actionable = isActionableDropEmail(e);
    const imgs = e.images?.length ? await verifyEmailImages(e.images, 4) : [];
    const paras = buildEmailParagraphs(e.textBody);
    console.log(
      `- [${actionable ? "ACTIONABLE" : "FILTERED (welcome/verify)"}] ${e.fromName || e.senderDomain} -> matched=${matched ? `${matched.name} (${matched.slug})` : "unmatched"}`
    );
    console.log(`  Subject: ${e.subject}`);
    console.log(
      `  Content: ${paras.length} clean paragraphs | ${e.links?.length || 0} links | ${e.codes?.length || 0} codes | ${imgs.length}/${e.images?.length || 0} verified downloadable images`
    );
    if (imgs[0]) {
      console.log(`  Top Image: ${imgs[0].contentType} (${Math.round(imgs[0].bytes / 1024)}KB) ${imgs[0].url}`);
    }
  }
}
