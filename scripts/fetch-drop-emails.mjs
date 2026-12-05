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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ARTICLES_PATH = path.resolve(__dirname, "../src/data/articles.ts");
const API_BASE = "https://api.eatbrandbite.com";

const WELCOME_OR_TRANSACTIONAL_RE =
  /\b(welcome|confirm your|verify your|email validation|verification code|one-time code|subscribed|subscription success|thank you for signing up|thanks for joining|thanks for subscribing|first order|first purchase|onboarding|password|reset your|order confirmation|receipt|say hello to|hi [a-z0-9' -]+ lover)\b/i;

const ACTIONABLE_DROP_SIGNAL_RE =
  /\b(new\b|limited[- ]time|limited edition|now available|introducing|just dropped|launch|launches|launching|returns?|back for|collab|collaboration|flavor|flavors|menu|bogo|buy one|free\b|%\s*off|\$\d+|promo code|coupon|deal|deals|special|holiday|seasonal|winter|spring|summer|fall|pumpkin|peppermint|matcha|oat milk|dairy[- ]free)\b/i;

const SEGMENT_TO_CATEGORY = {
  "Fast Food": "Burgers & Sandwiches",
  "Coffee & Bakery": "Coffee & Drinks",
  "Snacks & Packaged": "Chips & Crisps",
  "Ice Cream & Frozen": "Cookies & Sweets",
  "Pizza & Wings": "Pizza & Italian",
  "Casual & Diner": "Burgers & Sandwiches",
  "Grocery": "Grocery & Club",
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
  const body = String(email.textBody || "").trim();
  if (!subject || body.length < 140) return false;
  if (WELCOME_OR_TRANSACTIONAL_RE.test(subject)) return false;
  if (WELCOME_OR_TRANSACTIONAL_RE.test(body.slice(0, 320))) return false;
  const hasCodes = Array.isArray(email.codes) && email.codes.length > 0;
  const hasSignal = ACTIONABLE_DROP_SIGNAL_RE.test(`${subject} ${body.slice(0, 1200)}`);
  return hasCodes || hasSignal;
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
    const brandSlug = matchedBrand?.slug || brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const officialUrl =
      (matchedBrand?.slug && brandDomains.get(matchedBrand.slug)) ||
      (email.links || []).find((u) => !/unsubscribe|optout|click\.|links\./i.test(u)) ||
      (email.links || [])[0] ||
      "https://eatbrandbite.com";

    const paragraphs = buildEmailParagraphs(email.textBody);
    const codes = Array.isArray(email.codes) ? email.codes : [];
    const hasDeal =
      codes.length > 0 || /\b(bogo|free|%\s*off|\$\d+\s*off|deal|promo|discount|rewards?)\b/i.test(`${email.subject} ${email.textBody.slice(0, 600)}`);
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
      category: matchedBrand?.category || "Burgers & Sandwiches",
      type,
      sourceName: "Brand Direct",
      publishedAt: email.receivedAt || now.toISOString(),
      isCrossover: false,
      crossoverBrandSlugs: [],
      preExtracted: {
        hasRichBody: paragraphs.length > 0 || String(email.textBody || "").length >= 160,
        fullText: String(email.textBody || "").slice(0, 5000),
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
