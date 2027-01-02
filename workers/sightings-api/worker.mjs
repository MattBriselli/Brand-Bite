/**
 * BrandBite Community Sightings API (Cloudflare Worker + D1 + Workers AI)
 * Endpoint: https://api.eatbrandbite.com/sightings
 *
 * Multi-layer sanitization before publishing directly live on eatbrandbite.com:
 * 1. Strict CORS origin check + 4 KB payload cap + honeypot + human fill-time gate
 * 2. Salted SHA-256 IP rate limiting in D1 (raw IP is never stored) + 2h duplicate guard
 * 3. NFKC normalization, HTML/control/bidi stripping, zero-link/email/phone enforcement
 * 4. Deterministic profanity/slur/spam lexicon + Workers AI food-relevance & safety check
 */

const ALLOWED_ORIGINS = new Set([
  "https://eatbrandbite.com",
  "https://www.eatbrandbite.com",
  "https://brandbite-feed.web.app",
  "https://brandbite-feed.firebaseapp.com",
  "http://localhost:3000",
]);

// Only real production web origins are permitted to record telemetry/click metrics in D1.
// Local dev (`localhost`), Firebase staging (`*.web.app` / `*.firebaseapp.com`), and preview
// origins silently no-op (204) so local testing and bug bashes never pollute production analytics.
const TELEMETRY_PROD_ORIGINS = new Set([
  "https://eatbrandbite.com",
  "https://www.eatbrandbite.com",
]);

function isNonProductionTelemetryRequest(request) {
  const origin = (request.headers.get("Origin") || "").trim();
  if (origin && !TELEMETRY_PROD_ORIGINS.has(origin)) {
    return true;
  }
  const referer = (request.headers.get("Referer") || "").trim();
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!TELEMETRY_PROD_ORIGINS.has(refOrigin)) return true;
    } catch {
      // Ignore malformed Referer
    }
  }
  return false;
}

const ALLOWED_TYPES = new Map([
  ["Limited-Time Offer", "Limited-Time Offer"],
  ["New Menu Drop", "News"],
  ["Regional Test", "News"],
  ["Store Shelf Sighting", "News"],
  ["Deal", "Deal"],
]);

const ALLOWED_CATEGORIES = new Set([
  "Burgers & Sandwiches",
  "Chicken & Wings",
  "Tacos & Burritos",
  "Pizza & Italian",
  "Breakfast & Diners",
  "Coffee & Drinks",
  "Cookies & Sweets",
  "Chips & Crisps",
  "Frozen & Grocery",
]);

// Word-boundary profanity, slur, NSFW, hate, and scam/spam blocklist
const BLOCKED_TERMS_REGEX = new RegExp(
  "\\b(" +
    [
      "fuck", "fucking", "fucker", "fucked", "motherfucker", "shit", "shitty", "bullshit",
      "bitch", "bitches", "asshole", "bastard", "dick", "dickhead", "cock", "pussy",
      "cunt", "whore", "slut", "fag", "faggot", "dyke", "tranny", "retard", "retarded",
      "nigger", "nigga", "chink", "spic", "kike", "wetback", "gook", "coon", "raghead",
      "nazi", "hitler", "kkk", "jihad", "isis", "rape", "rapist", "pedophile", "pedo",
      "porn", "pornhub", "onlyfans", "nsfw", "xxx", "viagra", "cialis", "casino",
      "betting", "crypto", "bitcoin", "ethereum", "solana", "airdrop", "telegram",
      "whatsapp", "forex", "loan", "seo", "backlinks", "kill yourself", "kys"
    ].join("|") +
    ")\\b",
  "i"
);

// Reject URLs, bare domains, markdown links, email addresses, and phone numbers
const URL_OR_DOMAIN_REGEX =
  /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|io|co|xyz|gg|ly|me|app|dev|info|biz|ru|cn|tk|link|shop|store|online|site)\b)/i;
const EMAIL_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_REGEX = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/;

const GOOGLE_CLIENT_ID =
  "499185967239-g258c625t7g4se7tsvs1nbhk3n7hlvut.apps.googleusercontent.com";

const AUTHOR_EMAILS = new Set([
  "mattbriselli@gmail.com",
  "mlbismematt@gmail.com",
  "hello@eatbrandbite.com",
]);

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowedOrigin = ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://eatbrandbite.com";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(request, body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      ...corsHeaders(request),
      ...extraHeaders,
    },
  });
}

function cleanText(raw, maxLen) {
  if (typeof raw !== "string") return "";
  let text = raw
    .normalize("NFKC")
    // Strip zero-width, control, and bidirectional spoofing characters
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, " ")
    // Strip any HTML / script / angle-bracket tags
    .replace(/<[^>]*>/g, " ")
    .replace(/[<>]/g, "")
    // Collapse repeated punctuation/character floods (e.g., "aaaaaaa" -> "aaa")
    .replace(/(.)\1{4,}/g, "$1$1$1")
    // Collapse whitespace
    .replace(/\s+/g, " ")
    .trim();

  // Tame ALL-CAPS shouting if longer than 14 letters
  const letters = text.replace(/[^a-zA-Z]/g, "");
  if (letters.length > 14) {
    const upper = letters.replace(/[^A-Z]/g, "").length;
    if (upper / letters.length > 0.8) {
      text = text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
    }
  }

  return text.slice(0, maxLen).trim();
}

function cleanCommentText(raw, maxLen) {
  if (typeof raw !== "string") return "";
  let text = raw
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    // Strip control/bidi/zero-width chars while preserving newlines (\n) and tabs
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, " ")
    // Strip any HTML / script / angle-bracket tags
    .replace(/<[^>]*>/g, " ")
    .replace(/[<>]/g, "")
    // Collapse repeated character floods
    .replace(/(.)\1{4,}/g, "$1$1$1")
    // Normalize horizontal whitespace per line while keeping intentional line breaks
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    // Collapse 3+ consecutive newlines to at most 2
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const letters = text.replace(/[^a-zA-Z]/g, "");
  if (letters.length > 14) {
    const upper = letters.replace(/[^A-Z]/g, "").length;
    if (upper / letters.length > 0.8) {
      text = text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
    }
  }

  return text.slice(0, maxLen).trim();
}

function cleanPrice(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const cleaned = raw.trim().replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0.25 || num > 99.99) {
    return "INVALID";
  }
  return `$${num.toFixed(2)}`;
}

function slugifyBrand(raw) {
  return raw
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashIp(ip, salt) {
  return sha256Hex(`${salt}:${ip}`);
}

const PSEUDO_ADJECTIVES = [
  "Crispy", "Spicy", "Toasty", "Zesty", "Golden", "Crunchy", "Smoky", "Savory",
  "Velvet", "Fizzy", "Maple", "Buttery", "Glazed", "Sizzling", "Melty", "Tangy",
  "Honey", "Peppery", "Chilly", "Frosted", "Caramel", "Roasted", "Salty", "Flaky",
  "Toasted", "Creamy", "Juicy", "Snappy", "Sunny", "Cozy", "Breezy", "Lively",
  "Mellow", "Peppy", "Zippy", "Cheery", "Spunky", "Nimble", "Jolly", "Witty",
  "Bouncy", "Perky", "Rustic", "Swirly", "Dandy", "Plucky", "Truffle", "Cinnamon",
  "Vanilla", "Saffron", "Ginger", "Sesame", "Citrus", "Berry", "Matcha", "Mocha",
  "Cheddar", "Garlic", "Herb", "Chili", "Cocoa", "Minty", "Nutmeg", "Pecan",
];

const PSEUDO_NOUNS = [
  "Waffle", "Pretzel", "Bagel", "Nacho", "Churro", "Biscuit", "Donut", "Dumpling",
  "Taco", "Brisket", "Pancake", "Burrito", "Nugget", "Slider", "Muffin", "Croissant",
  "Brownie", "Cookie", "Sundae", "Milkshake", "Latte", "Espresso", "Boba", "Scone",
  "Calzone", "Panini", "Fritter", "Popcorn", "Cracker", "Crouton", "Noodle", "Ramen",
  "Bao", "Empanada", "Tamale", "Quesadilla", "Falafel", "Gnocchi", "Ravioli", "Tiramisu",
  "Cannoli", "Macaron", "Eclair", "Strudel", "Cobbler", "Tart", "Sorbet", "Gelato",
  "Custard", "Pudding", "Mochi", "Beignet", "Brioche", "Focaccia", "Ciabatta", "Flatbread",
  "Tostada", "Taquito", "Gordita", "Chalupa", "Tater", "Wedge", "Skillet", "Griddle",
];

async function hmacSha256Bytes(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return new Uint8Array(sig);
}

/**
 * Derives a one-way, server-keyed pseudonym from a Google subject ID.
 * Raw google_sub, real name, email, and Google photo are NEVER stored in D1.
 */
async function derivePseudonym(env, googleSub) {
  const secret =
    (env?.PSEUDONYM_SECRET || "").trim() ||
    (env?.IP_HASH_SALT || "").trim() ||
    "brandbite-pseudo-fallback-v1";
  const bytes = await hmacSha256Bytes(secret, `brandbite:user:v1:${googleSub}`);
  const pseudoId = Array.from(bytes.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const adjIdx = ((bytes[16] << 8) | bytes[17]) % PSEUDO_ADJECTIVES.length;
  const nounIdx = ((bytes[18] << 8) | bytes[19]) % PSEUDO_NOUNS.length;
  const handle = `${PSEUDO_ADJECTIVES[adjIdx]} ${PSEUDO_NOUNS[nounIdx]}`;
  const avatarSeed = `pseudo:${pseudoId.slice(0, 16)}`;
  return { pseudoId, handle, avatarSeed };
}

function containsProhibitedPatterns(...fields) {
  const combined = fields.filter(Boolean).join(" \n ");
  if (URL_OR_DOMAIN_REGEX.test(combined)) {
    return "Links and website URLs aren't allowed in sightings — just share the item details.";
  }
  if (EMAIL_REGEX.test(combined) || PHONE_REGEX.test(combined)) {
    return "Please don't include email addresses or phone numbers in public sightings.";
  }
  if (BLOCKED_TERMS_REGEX.test(combined)) {
    return "Your submission tripped our language/spam filter. Please keep sightings family-friendly and focused on the food.";
  }
  // Gibberish check: require vowel presence in words
  const alpha = combined.replace(/[^a-zA-Z]/g, "");
  if (alpha.length >= 10 && !/[aeiouyAEIOUY]/.test(alpha)) {
    return "Please enter a clear menu item name and description.";
  }
  return null;
}

async function runAiModeration(env, payload) {
  if (!env.AI) return { allow: true };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const prompt = [
      `Brand: ${payload.brandName}`,
      `Item: ${payload.itemName}`,
      `Type: ${payload.sightingType} (${payload.category})`,
      `Location: ${payload.location || "N/A"}`,
      `Spotter: ${payload.spottedBy}`,
      `Notes: ${payload.notes}`,
    ].join("\n");

    const aiPromise = env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [
        {
          role: "system",
          content:
            'You moderate community food/snack sightings for a family-friendly fast-food & grocery news site. Respond ONLY with compact JSON: {"allow":true} if the submission plausibly describes a real restaurant menu item, drink, grocery snack, or food deal and contains NO profanity, slurs, harassment, sexual content, political bait, personal info, or troll gibberish. Otherwise respond {"allow":false,"reason":"short polite reason"}.',
        },
        { role: "user", content: prompt },
      ],
      max_tokens: 45,
      temperature: 0,
    });

    const result = await Promise.race([
      aiPromise,
      new Promise((_, reject) =>
        controller.signal.addEventListener("abort", () => reject(new Error("timeout")))
      ),
    ]);
    clearTimeout(timer);

    const rawText = typeof result?.response === "string" ? result.response.trim() : "";
    const match = rawText.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (parsed.allow === false) {
        return {
          allow: false,
          reason:
            cleanText(parsed.reason || "", 140) ||
            "Please keep sightings focused on real fast-food menu items or packaged snacks.",
        };
      }
    }
    return { allow: true };
  } catch (err) {
    // Fail open to deterministic sanitizer if AI binding times out
    console.error(
      JSON.stringify({
        message: "ai_moderation_fallback",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return { allow: true };
  }
}

function formatSightingRow(row) {
  const dt = new Date(row.created_at);
  const formatted = Number.isNaN(dt.getTime())
    ? "Just now"
    : dt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

  return {
    id: row.id,
    brandSlug: row.brand_slug,
    brandName: row.brand_name,
    itemName: row.item_name,
    sightingType: row.sighting_type,
    articleType: ALLOWED_TYPES.get(row.sighting_type) || "News",
    category: row.category,
    location: row.location || null,
    price: row.price || null,
    notes: row.notes,
    spottedBy: row.spotted_by,
    createdAt: row.created_at,
    publishedFormatted: formatted,
  };
}

function base64UrlEncode(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const SESSION_TTL_SEC = 180 * 24 * 60 * 60; // 180-day sticky sliding session

function getSessionSecret(env) {
  return (
    (env?.PSEUDONYM_SECRET || "").trim() ||
    (env?.IP_HASH_SALT || "").trim() ||
    "brandbite-pseudo-fallback-v1"
  );
}

async function mintSessionToken(env, user) {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + SESSION_TTL_SEC;
  const payloadObj = {
    pid: user.pseudoId,
    h: user.handle,
    av: user.avatarSeed,
    adm: user.isAuthor ? 1 : 0,
    iat: nowSec,
    exp,
  };
  const payloadB64 = base64UrlEncode(
    new TextEncoder().encode(JSON.stringify(payloadObj))
  );
  const sigBytes = await hmacSha256Bytes(
    getSessionSecret(env),
    `brandbite:session:v1:${payloadB64}`
  );
  const sigB64 = base64UrlEncode(sigBytes);
  return { sessionToken: `bb1.${payloadB64}.${sigB64}`, expiresAt: exp };
}

async function verifySessionToken(token, env) {
  if (!token || typeof token !== "string" || !token.startsWith("bb1.")) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = base64UrlEncode(
      await hmacSha256Bytes(
        getSessionSecret(env),
        `brandbite:session:v1:${payloadB64}`
      )
    );
    // Constant-time string comparison
    if (expectedSig.length !== sigB64.length) return null;
    let diff = 0;
    for (let i = 0; i < expectedSig.length; i++) {
      diff |= expectedSig.charCodeAt(i) ^ sigB64.charCodeAt(i);
    }
    if (diff !== 0) return null;

    const payloadJson = new TextDecoder().decode(base64UrlDecode(payloadB64));
    const payload = JSON.parse(payloadJson);
    if (!payload?.pid || !payload?.h || !payload?.exp) return null;
    if (Number(payload.exp) * 1000 < Date.now()) return null;

    return {
      pseudoId: String(payload.pid),
      handle: String(payload.h),
      avatarSeed: String(payload.av || `pseudo:${String(payload.pid).slice(0, 16)}`),
      isAuthor: Boolean(payload.adm),
      isStickyToken: true,
    };
  } catch {
    return null;
  }
}

async function verifyGoogleIdToken(token, env) {
  if (!token || typeof token !== "string" || token.length > 4096) {
    return null;
  }
  // Fast-path: verify our own 180-day HMAC-signed zero-PII session token locally
  if (token.startsWith("bb1.")) {
    return verifySessionToken(token, env);
  }
  try {
    const isJwt = token.split(".").length === 3;
    const endpoint = isJwt
      ? `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`
      : `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(token)}`;

    const res = await fetch(endpoint);
    if (!res.ok) return null;
    const data = await res.json();

    // Verify token was minted specifically for BrandBite's Google OAuth client
    if (data.aud !== GOOGLE_CLIENT_ID && data.azp !== GOOGLE_CLIENT_ID) {
      return null;
    }
    if (
      isJwt &&
      data.iss !== "https://accounts.google.com" &&
      data.iss !== "accounts.google.com"
    ) {
      return null;
    }
    if (data.email_verified !== "true" && data.email_verified !== true) {
      return null;
    }
    const exp = Number.parseInt(String(data.exp || "0"), 10);
    if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
    if (!data.sub) return null;

    const email = String(data.email || "").toLowerCase().trim();
    const isAuthor = AUTHOR_EMAILS.has(email);
    const { pseudoId, handle, avatarSeed } = await derivePseudonym(
      env,
      String(data.sub)
    );

    // Email and raw Google sub are intentionally discarded here (name & photo are never requested).
    return {
      pseudoId,
      handle,
      avatarSeed,
      isAuthor,
    };
  } catch {
    return null;
  }
}

async function recordUserActivity(env, user, { isExplicitLogin = false } = {}) {
  if (!env?.DB || !user?.pseudoId) return;
  try {
    const now = new Date();
    const nowIso = now.toISOString();
    const dayBucket = nowIso.slice(0, 10);
    const existing = await env.DB.prepare(
      `SELECT last_seen_at FROM users WHERE pseudo_id = ?`
    )
      .bind(user.pseudoId)
      .first();

    const prevMs = existing?.last_seen_at ? Date.parse(existing.last_seen_at) : 0;
    const isNewSession = !existing || isExplicitLogin || !prevMs || now.getTime() - prevMs > 30 * 60 * 1000;

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO users (pseudo_id, handle, avatar_seed, is_author, first_seen_at, last_seen_at, login_count)
         VALUES (?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT(pseudo_id) DO UPDATE SET
           handle = excluded.handle,
           avatar_seed = excluded.avatar_seed,
           is_author = excluded.is_author,
           last_seen_at = excluded.last_seen_at,
           login_count = users.login_count + ?`
      ).bind(
        user.pseudoId,
        user.handle,
        user.avatarSeed,
        user.isAuthor ? 1 : 0,
        nowIso,
        nowIso,
        isNewSession ? 1 : 0
      ),
      env.DB.prepare(
        `INSERT INTO user_login_days (pseudo_id, day_bucket, first_seen_at, last_seen_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(pseudo_id, day_bucket) DO UPDATE SET
           last_seen_at = excluded.last_seen_at`
      ).bind(user.pseudoId, dayBucket, nowIso, nowIso),
    ]);
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "record_user_activity_failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }
}

async function handleAuthSessionRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const authHeader = request.headers.get("Authorization") || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const user = await verifyGoogleIdToken(idToken, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }
  await recordUserActivity(env, user, { isExplicitLogin: !user.isStickyToken });
  const { sessionToken, expiresAt } = await mintSessionToken(env, user);
  return jsonResponse(
    request,
    {
      ok: true,
      sessionToken,
      expiresAt,
      profile: {
        pseudoId: user.pseudoId,
        handle: user.handle,
        avatarSeed: user.avatarSeed,
        isAuthor: user.isAuthor,
      },
    },
    200,
    { "Cache-Control": "no-store" }
  );
}

const MAX_FOLLOWED_BRANDS = 250;
const BRAND_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const STRICT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMAIL_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const EMAIL_CODE_RESEND_COOLDOWN_MS = 45 * 1000; // 45s resend cooldown
const EMAIL_CODE_MAX_ATTEMPTS = 5;

function isEmailCodeDeliveryConfigured(env) {
  return Boolean(
    (env?.RESEND_API_KEY || "").trim() ||
      (env?.EMAIL && String(env?.EMAIL_SENDING_ENABLED || "").toLowerCase() === "true")
  );
}

async function hmacSha256Hex(secret, message) {
  const bytes = await hmacSha256Bytes(secret, message);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateSixDigitCode() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(arr[0] % 1_000_000).padStart(6, "0");
}

async function sendLoginCodeEmail(env, toEmail, code) {
  const fromEmail = (env?.EMAIL_FROM || "").trim() || "login@eatbrandbite.com";
  const subject = `${code} is your BrandBite sign-in code`;
  const text = [
    `Your BrandBite sign-in code is: ${code}`,
    "",
    "This code expires in 10 minutes.",
    "BrandBite never displays or stores your email address — once verified, your account stays 100% pseudonymized.",
    "",
    "If you didn't request this code, you can safely ignore this email.",
  ].join("\n");
  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#faf7f2;border-radius:16px;border:1px solid #e5dcd0;color:#181512;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#b91c1c;">BrandBite Sign-In</p>
      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;font-weight:900;">Your 6-digit sign-in code</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#575049;">Enter this code on eatbrandbite.com to sync your followed brands, alerts, upvotes, and comments:</p>
      <div style="background:#ffffff;border:2px solid #d2c5b5;border-radius:12px;padding:18px;text-align:center;font-size:32px;font-weight:900;letter-spacing:0.22em;color:#181512;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${code}</div>
      <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#575049;">Expires in 10 minutes. We discard your email address right after verification — your public profile always stays a fun pseudonym.</p>
    </div>
  `.trim();

  const resendKey = (env?.RESEND_API_KEY || "").trim();
  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `BrandBite <${fromEmail}>`,
        to: [toEmail],
        subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Resend API error (${res.status}): ${errBody.slice(0, 180)}`);
    }
    return true;
  }

  if (env?.EMAIL && String(env?.EMAIL_SENDING_ENABLED || "").toLowerCase() === "true") {
    await env.EMAIL.send({
      from: { email: fromEmail, name: "BrandBite" },
      to: toEmail,
      subject,
      html,
      text,
    });
    return true;
  }

  return false;
}

const FEEDBACK_TOPICS = new Set(["idea", "brand-request", "bug", "general"]);

function sanitizeHeaderValue(raw) {
  return String(raw || "")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 180);
}

function buildFeedbackMime({ from, fromName = "BrandBite Feedback", to, replyTo, subject, text, html, messageId }) {
  const baseHeaders = [
    `From: ${sanitizeHeaderValue(fromName)} <${from}>`,
    `To: ${to}`,
    ...(replyTo ? [`Reply-To: ${sanitizeHeaderValue(replyTo)}`] : []),
    `Subject: ${sanitizeHeaderValue(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${messageId}@eatbrandbite.com>`,
    `MIME-Version: 1.0`,
  ];
  if (!html) {
    return `${[
      ...baseHeaders,
      `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: 8bit`,
    ].join("\r\n")}\r\n\r\n${text.replace(/\r?\n/g, "\r\n")}\r\n`;
  }
  const boundary = `bb_${messageId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const parts = [
    `--${boundary}`,
    `Content-Type: text/plain; charset=UTF-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    text.replace(/\r?\n/g, "\r\n"),
    `--${boundary}`,
    `Content-Type: text/html; charset=UTF-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    html.replace(/\r?\n/g, "\r\n"),
    `--${boundary}--`,
  ];
  return `${[
    ...baseHeaders,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ].join("\r\n")}\r\n\r\n${parts.join("\r\n")}\r\n`;
}

async function sendFeedbackEmail(env, { id, topic, message, replyEmail, pagePath, createdAt }) {
  const toEmail = (env?.FEEDBACK_TO_EMAIL || "").trim() || "mattbriselli@gmail.com";
  const fromEmail = (env?.FEEDBACK_FROM_EMAIL || "").trim() || "feedback@eatbrandbite.com";
  const topicLabel =
    topic === "brand-request"
      ? "Missing Brand / Item"
      : topic === "bug"
      ? "Bug Report"
      : topic === "idea"
      ? "Suggestion"
      : "General Feedback";
  const subject = `[BrandBite Feedback] ${topicLabel}${pagePath ? ` (${pagePath})` : ""}`;
  const text = [
    `New BrandBite feedback received!`,
    ``,
    `Topic: ${topicLabel}`,
    `Page: https://eatbrandbite.com${pagePath || "/"}`,
    `Reply Email: ${replyEmail || "(not provided)"}`,
    `Submitted: ${createdAt}`,
    `ID: ${id}`,
    ``,
    `Message:`,
    message,
  ].join("\n");

  if (env?.FEEDBACK_EMAIL && typeof env.FEEDBACK_EMAIL.send === "function") {
    try {
      const { EmailMessage } = await import("cloudflare:email");
      const raw = buildFeedbackMime({
        from: fromEmail,
        to: toEmail,
        replyTo: replyEmail || undefined,
        subject,
        text,
        messageId: id,
      });
      await env.FEEDBACK_EMAIL.send(new EmailMessage(fromEmail, toEmail, raw));
      return true;
    } catch (mimeErr) {
      // Fallback to structured Cloudflare Email Service API if enabled
      try {
        await env.FEEDBACK_EMAIL.send({
          from: { email: fromEmail, name: "BrandBite Feedback" },
          to: toEmail,
          ...(replyEmail ? { replyTo: replyEmail } : {}),
          subject,
          text,
        });
        return true;
      } catch (structErr) {
        console.error("FEEDBACK_EMAIL send failed:", mimeErr, structErr);
      }
    }
  }

  const resendKey = (env?.RESEND_API_KEY || "").trim();
  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `BrandBite Feedback <${fromEmail}>`,
        to: [toEmail],
        ...(replyEmail ? { reply_to: replyEmail } : {}),
        subject,
        text,
      }),
    });
    if (res.ok) return true;
  }

  return false;
}

async function handleFeedbackRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin" }, 403);
  }
  const contentLength = Number.parseInt(request.headers.get("Content-Length") || "0", 10);
  if (Number.isFinite(contentLength) && contentLength > 8192) {
    return jsonResponse(request, { ok: false, error: "Payload too large" }, 413);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body" }, 400);
  }

  // Honeypot trap for bots
  if (typeof body?.website === "string" && body.website.trim().length > 0) {
    return jsonResponse(request, { ok: true, id: "ok" }, 200);
  }

  const message = cleanText(body?.message || "", 2000);
  if (message.length < 4) {
    return jsonResponse(
      request,
      { ok: false, error: "Please write a quick note (at least 4 characters)." },
      400
    );
  }

  const rawTopic = cleanText(body?.topic || "general", 32).toLowerCase();
  const topic = FEEDBACK_TOPICS.has(rawTopic) ? rawTopic : "general";
  const rawEmail = cleanText(body?.email || "", 254).toLowerCase();
  const replyEmail = rawEmail && STRICT_EMAIL_RE.test(rawEmail) ? rawEmail : null;
  if (rawEmail && !replyEmail) {
    return jsonResponse(
      request,
      { ok: false, error: "That email address doesn't look quite right." },
      400
    );
  }

  const rawPath = cleanText(body?.pagePath || "/", 180);
  const pagePath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const nowIso = new Date().toISOString();
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown";
  const ipHash = await hashIp(ip, env.IP_HASH_SALT || "brandbite-feedback-salt");

  // Rate limit: max 5 feedback notes per 15 minutes per IP hash
  const cutoffIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  try {
    const recent = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM site_feedback WHERE ip_hash = ? AND created_at >= ?`
    )
      .bind(ipHash, cutoffIso)
      .first();
    if (Number(recent?.cnt || 0) >= 5) {
      return jsonResponse(
        request,
        { ok: false, error: "You've sent a few notes already — please wait a bit before sending another." },
        429
      );
    }
  } catch (err) {
    console.error("Feedback rate-limit check failed:", err);
  }

  const id = `fb_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 8)}`;

  let savedInDb = false;
  try {
    await env.DB.prepare(
      `INSERT INTO site_feedback (id, topic, message, reply_email, page_path, ip_hash, emailed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    )
      .bind(id, topic, message, replyEmail, pagePath, ipHash, nowIso)
      .run();
    savedInDb = true;
  } catch (err) {
    console.error("Failed to save site_feedback in D1:", err);
  }

  let emailed = false;
  try {
    emailed = await sendFeedbackEmail(env, {
      id,
      topic,
      message,
      replyEmail,
      pagePath,
      createdAt: nowIso,
    });
    if (emailed && savedInDb) {
      await env.DB.prepare(`UPDATE site_feedback SET emailed = 1 WHERE id = ?`)
        .bind(id)
        .run()
        .catch(() => {});
    }
  } catch (err) {
    console.error("Failed to send feedback email:", err);
  }

  if (!savedInDb && !emailed) {
    return jsonResponse(
      request,
      { ok: false, error: "Could not deliver feedback right now. Please try again." },
      500
    );
  }

  return jsonResponse(request, { ok: true, id, emailed }, 200);
}

async function handleAuthConfigRequest(request, env) {
  if (request.method !== "GET") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  return jsonResponse(
    request,
    {
      ok: true,
      googleEnabled: true,
      emailCodeEnabled: isEmailCodeDeliveryConfigured(env),
      maxFollowedBrands: MAX_FOLLOWED_BRANDS,
    },
    200,
    { "Cache-Control": "public, max-age=120" }
  );
}

async function handleEmailCodeRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  if (!isEmailCodeDeliveryConfigured(env)) {
    return jsonResponse(
      request,
      {
        ok: false,
        code: "EMAIL_NOT_CONFIGURED",
        error: "Email code sign-in is being activated right now — please use Google Sign-In in Safari or Chrome.",
      },
      503,
      { "Cache-Control": "no-store" }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const normalizedEmail = String(body?.email || "").trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length > 254 || !STRICT_EMAIL_RE.test(normalizedEmail)) {
    return jsonResponse(request, { ok: false, error: "Please enter a valid email address." }, 400);
  }

  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const secret = getSessionSecret(env);
    const emailHmac = await hmacSha256Hex(secret, `brandbite:otp-email:v1:${normalizedEmail}`);
    const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const ipHash = await hashIp(ip, `${env?.IP_HASH_SALT || "brandbite"}:otp`);

    // Best-effort cleanup of expired OTP rows
    await env.DB.prepare(`DELETE FROM email_login_codes WHERE expires_at < ?`).bind(nowIso).run();

    // Per-IP burst limit (max 6 codes per 15 min)
    const fifteenMinAgo = new Date(nowMs - 15 * 60 * 1000).toISOString();
    const ipCountRow = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM email_login_codes WHERE ip_hash = ? AND created_at >= ?`
    )
      .bind(ipHash, fifteenMinAgo)
      .first();
    if (Number(ipCountRow?.cnt || 0) >= 6) {
      return jsonResponse(
        request,
        { ok: false, error: "Too many sign-in code requests. Please wait a few minutes and try again." },
        429,
        { "Cache-Control": "no-store" }
      );
    }

    // Per-email resend cooldown (45 seconds)
    const existing = await env.DB.prepare(
      `SELECT created_at FROM email_login_codes WHERE email_hmac = ?`
    )
      .bind(emailHmac)
      .first();
    if (existing?.created_at) {
      const prevMs = Date.parse(existing.created_at);
      if (Number.isFinite(prevMs) && nowMs - prevMs < EMAIL_CODE_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((EMAIL_CODE_RESEND_COOLDOWN_MS - (nowMs - prevMs)) / 1000);
        return jsonResponse(
          request,
          { ok: false, error: `Please wait ${waitSec}s before requesting another code.` },
          429,
          { "Cache-Control": "no-store" }
        );
      }
    }

    const code = generateSixDigitCode();
    const codeHash = await hmacSha256Hex(secret, `brandbite:otp-code:v1:${emailHmac}:${code}`);
    const expiresAt = new Date(nowMs + EMAIL_CODE_TTL_MS).toISOString();

    await env.DB.prepare(
      `INSERT INTO email_login_codes (email_hmac, code_hash, ip_hash, expires_at, attempts, created_at)
       VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(email_hmac) DO UPDATE SET
         code_hash = excluded.code_hash,
         ip_hash = excluded.ip_hash,
         expires_at = excluded.expires_at,
         attempts = 0,
         created_at = excluded.created_at`
    )
      .bind(emailHmac, codeHash, ipHash, expiresAt, nowIso)
      .run();

    await sendLoginCodeEmail(env, normalizedEmail, code);

    return jsonResponse(
      request,
      { ok: true, expiresInSeconds: Math.floor(EMAIL_CODE_TTL_MS / 1000) },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch (err) {
    console.error("email_code_request_error", err instanceof Error ? err.message : String(err));
    return jsonResponse(
      request,
      { ok: false, error: "Could not send sign-in code right now. Please try again or use Google Sign-In." },
      500,
      { "Cache-Control": "no-store" }
    );
  }
}

async function handleEmailCodeVerify(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const normalizedEmail = String(body?.email || "").trim().toLowerCase();
  const code = String(body?.code || "").replace(/\D/g, "").slice(0, 6);
  if (!STRICT_EMAIL_RE.test(normalizedEmail) || code.length !== 6) {
    return jsonResponse(request, { ok: false, error: "Please enter the 6-digit code from your email." }, 400);
  }

  try {
    const secret = getSessionSecret(env);
    const emailHmac = await hmacSha256Hex(secret, `brandbite:otp-email:v1:${normalizedEmail}`);
    const row = await env.DB.prepare(
      `SELECT code_hash, expires_at, attempts FROM email_login_codes WHERE email_hmac = ?`
    )
      .bind(emailHmac)
      .first();

    if (!row) {
      return jsonResponse(request, { ok: false, error: "Code expired or not found. Please request a new code." }, 400);
    }

    const expMs = Date.parse(row.expires_at || "");
    if (!Number.isFinite(expMs) || expMs < Date.now()) {
      await env.DB.prepare(`DELETE FROM email_login_codes WHERE email_hmac = ?`).bind(emailHmac).run();
      return jsonResponse(request, { ok: false, error: "That code has expired. Please request a fresh code." }, 400);
    }

    if (Number(row.attempts || 0) >= EMAIL_CODE_MAX_ATTEMPTS) {
      await env.DB.prepare(`DELETE FROM email_login_codes WHERE email_hmac = ?`).bind(emailHmac).run();
      return jsonResponse(request, { ok: false, error: "Too many incorrect attempts. Please request a new code." }, 429);
    }

    const expectedHash = await hmacSha256Hex(secret, `brandbite:otp-code:v1:${emailHmac}:${code}`);
    if (!constantTimeEqual(String(row.code_hash || ""), expectedHash)) {
      await env.DB.prepare(
        `UPDATE email_login_codes SET attempts = attempts + 1 WHERE email_hmac = ?`
      )
        .bind(emailHmac)
        .run();
      return jsonResponse(request, { ok: false, error: "Incorrect code. Please check your email and try again." }, 400);
    }

    // Valid code! Immediately wipe OTP row and discard raw email after deriving one-way pseudonym.
    await env.DB.prepare(`DELETE FROM email_login_codes WHERE email_hmac = ?`).bind(emailHmac).run();

    const isAuthor = AUTHOR_EMAILS.has(normalizedEmail);
    const { pseudoId, handle, avatarSeed } = await derivePseudonym(
      env,
      `email:${normalizedEmail}`
    );
    const user = { pseudoId, handle, avatarSeed, isAuthor };

    await recordUserActivity(env, user, { isExplicitLogin: true });
    const { sessionToken, expiresAt } = await mintSessionToken(env, user);

    return jsonResponse(
      request,
      {
        ok: true,
        sessionToken,
        expiresAt,
        profile: {
          pseudoId: user.pseudoId,
          handle: user.handle,
          avatarSeed: user.avatarSeed,
          isAuthor: user.isAuthor,
        },
      },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch (err) {
    console.error("email_code_verify_error", err instanceof Error ? err.message : String(err));
    return jsonResponse(request, { ok: false, error: "Verification failed. Please try again." }, 500);
  }
}

async function authenticateBearerUser(request, env) {
  const authHeader = request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;
  return verifyGoogleIdToken(token, env);
}

async function fetchFollowedBrandsForUser(env, pseudoId) {
  const { results } = await env.DB.prepare(
    `SELECT brand_slug FROM user_followed_brands WHERE pseudo_id = ? ORDER BY created_at DESC LIMIT ?`
  )
    .bind(pseudoId, MAX_FOLLOWED_BRANDS)
    .all();
  return (results || [])
    .map((r) => String(r.brand_slug || "").trim().toLowerCase())
    .filter((s) => BRAND_SLUG_RE.test(s));
}

async function handleMePreferencesRequest(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const user = await authenticateBearerUser(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }

  if (request.method === "GET") {
    try {
      const [followedBrands, prefRow] = await Promise.all([
        fetchFollowedBrandsForUser(env, user.pseudoId),
        env.DB.prepare(
          `SELECT last_alerts_seen_at, hub_layout_json, dietary_prefs_json FROM user_preferences WHERE pseudo_id = ?`
        )
          .bind(user.pseudoId)
          .first(),
      ]);
      let hubLayout = null;
      if (prefRow?.hub_layout_json) {
        try {
          const parsed = JSON.parse(prefRow.hub_layout_json);
          if (parsed && typeof parsed === "object") hubLayout = parsed;
        } catch {
          hubLayout = null;
        }
      }
      let dietaryPrefs = [];
      if (prefRow?.dietary_prefs_json) {
        try {
          const parsed = JSON.parse(prefRow.dietary_prefs_json);
          if (Array.isArray(parsed)) {
            dietaryPrefs = parsed.filter((x) => VALID_DIETARY_PREFS.has(String(x)));
          }
        } catch {
          dietaryPrefs = [];
        }
      }
      return jsonResponse(
        request,
        {
          ok: true,
          followedBrands,
          lastAlertsSeenAt: prefRow?.last_alerts_seen_at || null,
          hubLayout,
          dietaryPrefs,
          maxFollowedBrands: MAX_FOLLOWED_BRANDS,
        },
        200,
        { "Cache-Control": "no-store" }
      );
    } catch {
      return jsonResponse(request, { ok: false, error: "Failed to load preferences." }, 500);
    }
  }

  if (request.method === "DELETE") {
    try {
      await env.DB.prepare(
        `DELETE FROM user_followed_brands WHERE pseudo_id = ?`
      )
        .bind(user.pseudoId)
        .run();
      return jsonResponse(
        request,
        { ok: true, followedBrands: [], lastAlertsSeenAt: null },
        200,
        { "Cache-Control": "no-store" }
      );
    } catch {
      return jsonResponse(request, { ok: false, error: "Failed to clear preferences." }, 500);
    }
  }

  return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
}

async function handleMeBrandsRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const user = await authenticateBearerUser(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const action = String(body?.action || "toggle").toLowerCase();
  const nowIso = new Date().toISOString();

  try {
    const existingList = await fetchFollowedBrandsForUser(env, user.pseudoId);
    const existingSet = new Set(existingList);

    if (action === "merge") {
      const incoming = Array.isArray(body?.brandSlugs) ? body.brandSlugs : [];
      const toInsert = [];
      let capped = false;
      for (const raw of incoming) {
        const slug = String(raw || "").trim().toLowerCase();
        if (!BRAND_SLUG_RE.test(slug) || existingSet.has(slug)) continue;
        if (existingSet.size + toInsert.length >= MAX_FOLLOWED_BRANDS) {
          capped = true;
          break;
        }
        toInsert.push(slug);
      }
      if (toInsert.length > 0) {
        for (let i = 0; i < toInsert.length; i += 50) {
          const chunk = toInsert.slice(i, i + 50);
          await env.DB.batch(
            chunk.map((slug) =>
              env.DB.prepare(
                `INSERT OR IGNORE INTO user_followed_brands (pseudo_id, brand_slug, created_at)
                 VALUES (?, ?, ?)`
              ).bind(user.pseudoId, slug, nowIso)
            )
          );
        }
      }
      const updated = await fetchFollowedBrandsForUser(env, user.pseudoId);
      return jsonResponse(
        request,
        { ok: true, followedBrands: updated, capped },
        200,
        { "Cache-Control": "no-store" }
      );
    }

    const brandSlug = String(body?.brandSlug || "").trim().toLowerCase();
    if (!BRAND_SLUG_RE.test(brandSlug)) {
      return jsonResponse(request, { ok: false, error: "Invalid brand slug." }, 400);
    }

    const currentlyFollowing = existingSet.has(brandSlug);
    const shouldFollow =
      action === "follow" ? true : action === "unfollow" ? false : !currentlyFollowing;

    if (shouldFollow && !currentlyFollowing) {
      if (existingSet.size >= MAX_FOLLOWED_BRANDS) {
        return jsonResponse(
          request,
          {
            ok: false,
            capped: true,
            followedBrands: existingList,
            error: `You can follow up to ${MAX_FOLLOWED_BRANDS} brands at a time.`,
          },
          400,
          { "Cache-Control": "no-store" }
        );
      }
      await env.DB.prepare(
        `INSERT OR IGNORE INTO user_followed_brands (pseudo_id, brand_slug, created_at)
         VALUES (?, ?, ?)`
      )
        .bind(user.pseudoId, brandSlug, nowIso)
        .run();
    } else if (!shouldFollow && currentlyFollowing) {
      await env.DB.prepare(
        `DELETE FROM user_followed_brands WHERE pseudo_id = ? AND brand_slug = ?`
      )
        .bind(user.pseudoId, brandSlug)
        .run();
    }

    const updated = await fetchFollowedBrandsForUser(env, user.pseudoId);
    return jsonResponse(
      request,
      { ok: true, following: shouldFollow, followedBrands: updated },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch {
    return jsonResponse(request, { ok: false, error: "Failed to update followed brands." }, 500);
  }
}

async function handleMeAlertsSeenRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const user = await authenticateBearerUser(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const nowIso = new Date().toISOString();
  const parsed = body?.seenAt ? Date.parse(String(body.seenAt)) : NaN;
  const seenAt = Number.isFinite(parsed) ? new Date(parsed).toISOString() : nowIso;

  try {
    await env.DB.prepare(
      `INSERT INTO user_preferences (pseudo_id, last_alerts_seen_at, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(pseudo_id) DO UPDATE SET
         last_alerts_seen_at = excluded.last_alerts_seen_at,
         updated_at = excluded.updated_at`
    )
      .bind(user.pseudoId, seenAt, nowIso)
      .run();

    return jsonResponse(
      request,
      { ok: true, lastAlertsSeenAt: seenAt },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch {
    return jsonResponse(request, { ok: false, error: "Failed to update alert watermark." }, 500);
  }
}

const MAX_WATCHED_FLAVORS = 100;
const WATCH_ID_RE = /^[a-z0-9._-]{1,80}$/;
const ALLOWED_WATCH_STATUSES = new Set(["new-drop", "upcoming", "permanent", "rotating"]);

function normalizeWatchRow(row) {
  const catalogId = String(row.catalog_id || "").trim().toLowerCase();
  const flavorSlug = String(row.flavor_slug || "").trim().toLowerCase();
  return {
    key: `${catalogId}::${flavorSlug}`,
    catalogId,
    flavorSlug,
    name: String(row.name || "").trim(),
    brand: String(row.brand || "").trim(),
    brandSlug: String(row.brand_slug || "").trim().toLowerCase(),
    statusAtSave: ALLOWED_WATCH_STATUSES.has(row.status_at_save)
      ? row.status_at_save
      : "upcoming",
    ...(row.window_label ? { windowLabel: String(row.window_label).trim() } : {}),
    addedAt: String(row.added_at || new Date().toISOString()),
  };
}

function sanitizeIncomingWatchItem(raw, fallbackIso) {
  if (!raw || typeof raw !== "object") return null;
  const catalogId = cleanText(raw.catalogId || "", 80).toLowerCase();
  const flavorSlug = cleanText(raw.flavorSlug || "", 80).toLowerCase();
  const brandSlug = cleanText(raw.brandSlug || "", 64).toLowerCase();
  const name = cleanText(raw.name || "", 140);
  const brand = cleanText(raw.brand || "", 80);
  if (!WATCH_ID_RE.test(catalogId) || !WATCH_ID_RE.test(flavorSlug) || !name || !brand || !brandSlug) {
    return null;
  }
  const statusRaw = String(raw.statusAtSave || raw.status || "upcoming").trim().toLowerCase();
  const statusAtSave = ALLOWED_WATCH_STATUSES.has(statusRaw) ? statusRaw : "upcoming";
  const windowLabel = raw.windowLabel ? cleanText(String(raw.windowLabel), 120) : null;
  const parsedAdded = raw.addedAt ? Date.parse(String(raw.addedAt)) : NaN;
  const addedAt = Number.isFinite(parsedAdded)
    ? new Date(parsedAdded).toISOString()
    : fallbackIso;
  return { catalogId, flavorSlug, name, brand, brandSlug, statusAtSave, windowLabel, addedAt };
}

async function fetchWatchlistForUser(env, pseudoId) {
  const { results } = await env.DB.prepare(
    `SELECT catalog_id, flavor_slug, name, brand, brand_slug, status_at_save, window_label, added_at
     FROM user_flavor_watchlist
     WHERE pseudo_id = ?
     ORDER BY added_at DESC
     LIMIT ?`
  )
    .bind(pseudoId, MAX_WATCHED_FLAVORS)
    .all();
  return (results || []).map(normalizeWatchRow);
}

async function handleMeWatchlistRequest(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const user = await authenticateBearerUser(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }

  if (request.method === "GET") {
    try {
      const items = await fetchWatchlistForUser(env, user.pseudoId);
      return jsonResponse(
        request,
        { ok: true, items, maxWatchedFlavors: MAX_WATCHED_FLAVORS },
        200,
        { "Cache-Control": "no-store" }
      );
    } catch {
      return jsonResponse(request, { ok: false, error: "Failed to load watchlist." }, 500);
    }
  }

  if (request.method === "DELETE") {
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    try {
      if (body?.clearAll) {
        await env.DB.prepare(`DELETE FROM user_flavor_watchlist WHERE pseudo_id = ?`)
          .bind(user.pseudoId)
          .run();
      } else {
        const catalogId = cleanText(body?.catalogId || "", 80).toLowerCase();
        const flavorSlug = cleanText(body?.flavorSlug || "", 80).toLowerCase();
        if (!WATCH_ID_RE.test(catalogId) || !WATCH_ID_RE.test(flavorSlug)) {
          return jsonResponse(request, { ok: false, error: "Invalid watchlist key." }, 400);
        }
        await env.DB.prepare(
          `DELETE FROM user_flavor_watchlist WHERE pseudo_id = ? AND catalog_id = ? AND flavor_slug = ?`
        )
          .bind(user.pseudoId, catalogId, flavorSlug)
          .run();
      }
      const items = await fetchWatchlistForUser(env, user.pseudoId);
      return jsonResponse(request, { ok: true, items }, 200, { "Cache-Control": "no-store" });
    } catch {
      return jsonResponse(request, { ok: false, error: "Failed to update watchlist." }, 500);
    }
  }

  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const action = String(body?.action || "add").toLowerCase();
  const nowIso = new Date().toISOString();

  try {
    const existingList = await fetchWatchlistForUser(env, user.pseudoId);
    const existingKeys = new Set(existingList.map((i) => i.key));

    if (action === "merge") {
      const incoming = Array.isArray(body?.items) ? body.items : [];
      const toInsert = [];
      for (const raw of incoming) {
        const clean = sanitizeIncomingWatchItem(raw, nowIso);
        if (!clean) continue;
        const key = `${clean.catalogId}::${clean.flavorSlug}`;
        if (existingKeys.has(key)) continue;
        if (existingKeys.size + toInsert.length >= MAX_WATCHED_FLAVORS) break;
        existingKeys.add(key);
        toInsert.push(clean);
      }
      if (toInsert.length > 0) {
        await env.DB.batch(
          toInsert.map((item) =>
            env.DB.prepare(
              `INSERT OR IGNORE INTO user_flavor_watchlist
                (pseudo_id, catalog_id, flavor_slug, name, brand, brand_slug, status_at_save, window_label, added_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              user.pseudoId,
              item.catalogId,
              item.flavorSlug,
              item.name,
              item.brand,
              item.brandSlug,
              item.statusAtSave,
              item.windowLabel,
              item.addedAt
            )
          )
        );
      }
      const items = await fetchWatchlistForUser(env, user.pseudoId);
      return jsonResponse(request, { ok: true, items }, 200, { "Cache-Control": "no-store" });
    }

    if (action === "remove") {
      const catalogId = cleanText(body?.catalogId || body?.item?.catalogId || "", 80).toLowerCase();
      const flavorSlug = cleanText(body?.flavorSlug || body?.item?.flavorSlug || "", 80).toLowerCase();
      if (!WATCH_ID_RE.test(catalogId) || !WATCH_ID_RE.test(flavorSlug)) {
        return jsonResponse(request, { ok: false, error: "Invalid watchlist key." }, 400);
      }
      await env.DB.prepare(
        `DELETE FROM user_flavor_watchlist WHERE pseudo_id = ? AND catalog_id = ? AND flavor_slug = ?`
      )
        .bind(user.pseudoId, catalogId, flavorSlug)
        .run();
      const items = await fetchWatchlistForUser(env, user.pseudoId);
      return jsonResponse(request, { ok: true, watching: false, items }, 200, {
        "Cache-Control": "no-store",
      });
    }

    const clean = sanitizeIncomingWatchItem(body?.item || body, nowIso);
    if (!clean) {
      return jsonResponse(request, { ok: false, error: "Invalid watchlist item." }, 400);
    }
    const key = `${clean.catalogId}::${clean.flavorSlug}`;
    const alreadyWatching = existingKeys.has(key);

    if (action === "toggle" && alreadyWatching) {
      await env.DB.prepare(
        `DELETE FROM user_flavor_watchlist WHERE pseudo_id = ? AND catalog_id = ? AND flavor_slug = ?`
      )
        .bind(user.pseudoId, clean.catalogId, clean.flavorSlug)
        .run();
      const items = await fetchWatchlistForUser(env, user.pseudoId);
      return jsonResponse(request, { ok: true, watching: false, items }, 200, {
        "Cache-Control": "no-store",
      });
    }

    if (!alreadyWatching && existingKeys.size >= MAX_WATCHED_FLAVORS) {
      return jsonResponse(
        request,
        {
          ok: false,
          capped: true,
          items: existingList,
          error: `You can watch up to ${MAX_WATCHED_FLAVORS} flavors at a time.`,
        },
        400,
        { "Cache-Control": "no-store" }
      );
    }

    await env.DB.prepare(
      `INSERT INTO user_flavor_watchlist
        (pseudo_id, catalog_id, flavor_slug, name, brand, brand_slug, status_at_save, window_label, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (pseudo_id, catalog_id, flavor_slug) DO UPDATE SET
         name = excluded.name,
         status_at_save = excluded.status_at_save,
         window_label = excluded.window_label`
    )
      .bind(
        user.pseudoId,
        clean.catalogId,
        clean.flavorSlug,
        clean.name,
        clean.brand,
        clean.brandSlug,
        clean.statusAtSave,
        clean.windowLabel,
        clean.addedAt
      )
      .run();

    const items = await fetchWatchlistForUser(env, user.pseudoId);
    return jsonResponse(request, { ok: true, watching: true, items }, 200, {
      "Cache-Control": "no-store",
    });
  } catch {
    return jsonResponse(request, { ok: false, error: "Failed to update watchlist." }, 500);
  }
}

async function handleMeHubLayoutRequest(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const user = await authenticateBearerUser(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }

  if (request.method === "GET") {
    try {
      const row = await env.DB.prepare(
        `SELECT hub_layout_json FROM user_preferences WHERE pseudo_id = ?`
      )
        .bind(user.pseudoId)
        .first();
      let layout = null;
      if (row?.hub_layout_json) {
        try {
          layout = JSON.parse(row.hub_layout_json);
        } catch {
          layout = null;
        }
      }
      return jsonResponse(request, { ok: true, layout }, 200, { "Cache-Control": "no-store" });
    } catch {
      return jsonResponse(request, { ok: false, error: "Failed to load layout." }, 500);
    }
  }

  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const raw = body?.layout && typeof body.layout === "object" ? body.layout : body;
  const sanitized = {
    showRecommended: raw?.showRecommended !== false,
    showSpecials: raw?.showSpecials !== false,
    showPolls: raw?.showPolls !== false,
    showTrending: raw?.showTrending !== false,
  };
  const nowIso = new Date().toISOString();

  try {
    await env.DB.prepare(
      `INSERT INTO user_preferences (pseudo_id, last_alerts_seen_at, updated_at, hub_layout_json)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(pseudo_id) DO UPDATE SET
         hub_layout_json = excluded.hub_layout_json,
         updated_at = excluded.updated_at`
    )
      .bind(user.pseudoId, nowIso, nowIso, JSON.stringify(sanitized))
      .run();

    return jsonResponse(request, { ok: true, layout: sanitized }, 200, {
      "Cache-Control": "no-store",
    });
  } catch {
    return jsonResponse(request, { ok: false, error: "Failed to save layout." }, 500);
  }
}

const VALID_DIETARY_PREFS = new Set([
  "oat-milk",
  "almond-milk",
  "coconut-milk",
  "soy-milk",
  "dairy-free",
  "vegan",
  "gluten-free",
]);

async function handleMeDietaryRequest(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const user = await authenticateBearerUser(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }

  if (request.method === "GET") {
    try {
      const row = await env.DB.prepare(
        `SELECT dietary_prefs_json FROM user_preferences WHERE pseudo_id = ?`
      )
        .bind(user.pseudoId)
        .first();
      let dietaryPrefs = [];
      if (row?.dietary_prefs_json) {
        try {
          const parsed = JSON.parse(row.dietary_prefs_json);
          if (Array.isArray(parsed)) {
            dietaryPrefs = parsed.filter((x) => VALID_DIETARY_PREFS.has(String(x)));
          }
        } catch {
          dietaryPrefs = [];
        }
      }
      return jsonResponse(request, { ok: true, dietaryPrefs }, 200, {
        "Cache-Control": "no-store",
      });
    } catch {
      return jsonResponse(request, { ok: false, error: "Failed to load dietary preferences." }, 500);
    }
  }

  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const incoming = Array.isArray(body?.dietaryPrefs) ? body.dietaryPrefs : [];
  const clean = Array.from(
    new Set(
      incoming
        .map((x) => String(x || "").trim().toLowerCase())
        .filter((x) => VALID_DIETARY_PREFS.has(x))
    )
  ).slice(0, 10);
  const nowIso = new Date().toISOString();

  try {
    await env.DB.prepare(
      `INSERT INTO user_preferences (pseudo_id, last_alerts_seen_at, updated_at, dietary_prefs_json)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(pseudo_id) DO UPDATE SET
         dietary_prefs_json = excluded.dietary_prefs_json,
         updated_at = excluded.updated_at`
    )
      .bind(user.pseudoId, nowIso, nowIso, JSON.stringify(clean))
      .run();

    return jsonResponse(request, { ok: true, dietaryPrefs: clean }, 200, {
      "Cache-Control": "no-store",
    });
  } catch {
    return jsonResponse(request, { ok: false, error: "Failed to save dietary preferences." }, 500);
  }
}

function normalizeUserRatingRow(row) {
  const itemId = String(row.item_id || "").trim().toLowerCase();
  const flavorKey = String(row.flavor_key || "overall").trim().toLowerCase() || "overall";
  const brandSlug = String(row.brand_slug || "industry-wire").trim().toLowerCase();
  const fallbackLabel =
    flavorKey && flavorKey !== "overall"
      ? flavorKey
          .split("-")
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
          .join(" ")
      : itemId;
  const fallbackBrand = brandSlug
    .split("-")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
  return {
    key: `${itemId}::${flavorKey}`,
    itemId,
    flavorKey,
    label: String(row.label || "").trim() || fallbackLabel,
    brand: String(row.brand || "").trim() || fallbackBrand,
    brandSlug,
    rating: Math.max(1, Math.min(5, Math.round(Number(row.rating || 5)))),
    ...(row.note ? { note: String(row.note).trim() } : {}),
    ...(row.category ? { category: String(row.category).trim() } : {}),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

async function fetchRatingsForUser(env, pseudoId) {
  const voterHash = `u:${pseudoId}`;
  const { results } = await env.DB.prepare(
    `SELECT item_id, flavor_key, brand_slug, rating, note, label, brand, category, updated_at
     FROM item_ratings
     WHERE user_id = ? OR voter_hash = ?
     ORDER BY updated_at DESC
     LIMIT 300`
  )
    .bind(pseudoId, voterHash)
    .all();

  const seen = new Set();
  const items = [];
  for (const row of results || []) {
    const normalized = normalizeUserRatingRow(row);
    if (!normalized.itemId || seen.has(normalized.key)) continue;
    seen.add(normalized.key);
    items.push(normalized);
  }
  return items;
}

async function handleMeRatingsRequest(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  const user = await authenticateBearerUser(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
  }

  if (request.method === "GET") {
    try {
      const items = await fetchRatingsForUser(env, user.pseudoId);
      return jsonResponse(request, { ok: true, items }, 200, { "Cache-Control": "no-store" });
    } catch {
      return jsonResponse(request, { ok: false, error: "Failed to load ratings." }, 500);
    }
  }

  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const action = String(body?.action || "merge").toLowerCase();
  if (action !== "merge") {
    return jsonResponse(request, { ok: false, error: "Unsupported action." }, 400);
  }

  const incoming = Array.isArray(body?.items) ? body.items.slice(0, 200) : [];
  const voterHash = `u:${user.pseudoId}`;
  const nowIso = new Date().toISOString();

  try {
    const stmts = [];
    for (const raw of incoming) {
      if (!raw || typeof raw !== "object") continue;
      const itemId = cleanText(raw.itemId || "", 120).toLowerCase();
      const flavorKey =
        cleanText(raw.flavorKey || "overall", 64).toLowerCase() || "overall";
      const brandSlug =
        cleanText(raw.brandSlug || "industry-wire", 64).toLowerCase() ||
        "industry-wire";
      const rating = Math.round(Number(raw.rating));
      if (!itemId || !/^[a-z0-9._-]+$/.test(itemId)) continue;
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) continue;
      const note = cleanText(raw.note || "", 200);
      const label = cleanText(raw.label || "", 140);
      const brand = cleanText(raw.brand || "", 80);
      const category = cleanText(raw.category || "", 80);
      const parsedTs = raw.updatedAt ? Date.parse(String(raw.updatedAt)) : NaN;
      const updatedAt = Number.isFinite(parsedTs)
        ? new Date(parsedTs).toISOString()
        : nowIso;

      stmts.push(
        env.DB.prepare(
          `INSERT INTO item_ratings
            (item_id, flavor_key, brand_slug, voter_hash, user_id, rating, note, label, brand, category, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (item_id, flavor_key, voter_hash) DO UPDATE SET
             rating = CASE WHEN excluded.updated_at >= item_ratings.updated_at THEN excluded.rating ELSE item_ratings.rating END,
             note = CASE WHEN excluded.updated_at >= item_ratings.updated_at AND excluded.note != '' THEN excluded.note ELSE item_ratings.note END,
             label = CASE WHEN excluded.label != '' THEN excluded.label ELSE item_ratings.label END,
             brand = CASE WHEN excluded.brand != '' THEN excluded.brand ELSE item_ratings.brand END,
             category = CASE WHEN excluded.category != '' THEN excluded.category ELSE item_ratings.category END,
             user_id = excluded.user_id,
             updated_at = CASE WHEN excluded.updated_at >= item_ratings.updated_at THEN excluded.updated_at ELSE item_ratings.updated_at END`
        ).bind(
          itemId,
          flavorKey,
          brandSlug,
          voterHash,
          user.pseudoId,
          rating,
          note,
          label,
          brand,
          category,
          updatedAt
        )
      );
    }

    if (stmts.length > 0) {
      await env.DB.batch(stmts);
    }

    const items = await fetchRatingsForUser(env, user.pseudoId);
    return jsonResponse(request, { ok: true, items }, 200, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(JSON.stringify({ message: "merge_ratings_failed", error: String(err) }));
    return jsonResponse(request, { ok: false, error: "Failed to merge ratings." }, 500);
  }
}

const KIT_FORM_ID = "10249274";

async function handleAlertsSubscribeRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON body." }, 400);
  }

  const email = String(body?.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
    return jsonResponse(request, { ok: false, error: "Please enter a valid email." }, 400);
  }

  const rawTags = Array.isArray(body?.tags) ? body.tags : [];
  const tags = Array.from(
    new Set(
      rawTags
        .map((t) =>
          String(t || "")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9:_-]+/g, "-")
            .slice(0, 48)
        )
        .filter(Boolean)
    )
  ).slice(0, 6);

  const kitApiKey = String(env?.KIT_API_KEY || "").trim();
  if (!kitApiKey) {
    // Graceful signal for client to use direct Kit Form POST until KIT_API_KEY secret is set
    return jsonResponse(
      request,
      { ok: true, mode: "form-fallback", tagsQueued: tags },
      200,
      { "Cache-Control": "no-store" }
    );
  }

  const kitHeaders = {
    "Content-Type": "application/json",
    "X-Kit-Api-Key": kitApiKey,
  };

  try {
    // 1. Upsert subscriber in Kit v4 (zero raw email stored in BrandBite D1)
    const subRes = await fetch("https://api.kit.com/v4/subscribers", {
      method: "POST",
      headers: kitHeaders,
      body: JSON.stringify({ email_address: email }),
    });
    if (!subRes.ok) {
      return jsonResponse(request, { ok: true, mode: "form-fallback" }, 200);
    }

    // 2. Attach to The Weekly Bite & Drop Alerts form
    await fetch(`https://api.kit.com/v4/forms/${KIT_FORM_ID}/subscribers`, {
      method: "POST",
      headers: kitHeaders,
      body: JSON.stringify({ email_address: email }),
    }).catch(() => {});

    // 3. Ensure & apply watched brand/flavor/dietary tags for targeted alerts
    for (const tagName of tags) {
      try {
        const createTagRes = await fetch("https://api.kit.com/v4/tags", {
          method: "POST",
          headers: kitHeaders,
          body: JSON.stringify({ name: tagName }),
        });
        const tagJson = await createTagRes.json().catch(() => null);
        const tagId = tagJson?.tag?.id;
        if (tagId) {
          await fetch(`https://api.kit.com/v4/tags/${tagId}/subscribers`, {
            method: "POST",
            headers: kitHeaders,
            body: JSON.stringify({ email_address: email }),
          }).catch(() => {});
        }
      } catch {
        // Non-blocking tag failure
      }
    }

    return jsonResponse(
      request,
      { ok: true, mode: "kit-api", tagsApplied: tags },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch {
    return jsonResponse(request, { ok: true, mode: "form-fallback" }, 200);
  }
}

function slugifyHandle(handle) {
  return String(handle || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

async function handleProfilesRequest(request, env, url) {
  if (request.method !== "GET") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }

  const handleParam = slugifyHandle(url.searchParams.get("u") || "");
  const mode = String(url.searchParams.get("mode") || (handleParam ? "profile" : "directory")).toLowerCase();

  try {
    // 1. Single public pseudonymous Taste Profile lookup (?u=crispy-waffle)
    if (handleParam) {
      const userRow = await env.DB.prepare(
        `SELECT pseudo_id, handle, avatar_seed, first_seen_at, last_seen_at
         FROM users
         WHERE LOWER(REPLACE(handle, ' ', '-')) = ? OR pseudo_id = ?
         LIMIT 1`
      )
        .bind(handleParam, handleParam)
        .first();

      if (!userRow) {
        return jsonResponse(request, { ok: false, error: "Taste profile not found." }, 404);
      }

      const [followedBrands, ratings, watchlist] = await Promise.all([
        fetchFollowedBrandsForUser(env, userRow.pseudo_id),
        fetchRatingsForUser(env, userRow.pseudo_id),
        fetchWatchlistForUser(env, userRow.pseudo_id),
      ]);

      const ratedCount = ratings.length;
      const avgRating =
        ratedCount > 0
          ? Math.round(
              (ratings.reduce((sum, r) => sum + Number(r.rating || 0), 0) / ratedCount) * 10
            ) / 10
          : 0;

      return jsonResponse(
        request,
        {
          ok: true,
          profile: {
            handle: userRow.handle,
            handleSlug: slugifyHandle(userRow.handle),
            avatarSeed: userRow.avatar_seed,
            memberSince: userRow.first_seen_at,
            followedBrands,
            ratings: ratings.slice(0, 40),
            watchlist: watchlist.slice(0, 30),
            stats: {
              followedCount: followedBrands.length,
              ratedCount,
              avgRating,
              watchedCount: watchlist.length,
            },
          },
        },
        200,
        { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" }
      );
    }

    // 2. Taste Twin matching (?mode=twins) OR community tasters directory (?mode=directory)
    const viewer = await authenticateBearerUser(request, env);
    const viewerBrands = new Set(
      (url.searchParams.get("brands") || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => BRAND_SLUG_RE.test(s))
        .slice(0, 40)
    );
    const viewerLikes = new Set(
      (url.searchParams.get("likes") || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 3 && s.length <= 140)
        .slice(0, 60)
    );

    if (viewer) {
      const [myBrands, myRatings, myWatch] = await Promise.all([
        fetchFollowedBrandsForUser(env, viewer.pseudoId),
        fetchRatingsForUser(env, viewer.pseudoId),
        fetchWatchlistForUser(env, viewer.pseudoId),
      ]);
      for (const b of myBrands) viewerBrands.add(b);
      for (const r of myRatings) {
        if (r.rating >= 4) viewerLikes.add(r.key);
        if (r.brandSlug && r.rating >= 4) viewerBrands.add(r.brandSlug);
      }
      for (const w of myWatch) {
        viewerLikes.add(w.key);
        if (w.brandSlug) viewerBrands.add(w.brandSlug);
      }
    }

    // Load recent active pseudonymous users + their followed brands & positive ratings
    const { results: userRows } = await env.DB.prepare(
      `SELECT pseudo_id, handle, avatar_seed, last_seen_at
       FROM users
       ORDER BY last_seen_at DESC
       LIMIT 60`
    ).all();

    const candidates = (userRows || []).filter(
      (u) => !viewer || u.pseudo_id !== viewer.pseudoId
    );
    if (candidates.length === 0) {
      return jsonResponse(request, { ok: true, twins: [], profiles: [] }, 200, {
        "Cache-Control": "private, no-store",
      });
    }

    const pseudoIds = candidates.map((c) => c.pseudo_id);
    const placeholders = pseudoIds.map(() => "?").join(",");

    const [brandRowsRes, ratingRowsRes, watchRowsRes] = await Promise.all([
      env.DB.prepare(
        `SELECT pseudo_id, brand_slug FROM user_followed_brands WHERE pseudo_id IN (${placeholders})`
      )
        .bind(...pseudoIds)
        .all(),
      env.DB.prepare(
        `SELECT user_id, item_id, flavor_key, brand_slug, label, rating
         FROM item_ratings
         WHERE user_id IN (${placeholders})
         ORDER BY updated_at DESC
         LIMIT 500`
      )
        .bind(...pseudoIds)
        .all(),
      env.DB.prepare(
        `SELECT pseudo_id, catalog_id, flavor_slug, brand_slug, name
         FROM user_flavor_watchlist
         WHERE pseudo_id IN (${placeholders})
         LIMIT 300`
      )
        .bind(...pseudoIds)
        .all(),
    ]);

    const brandsByUser = new Map();
    for (const r of brandRowsRes.results || []) {
      if (!brandsByUser.has(r.pseudo_id)) brandsByUser.set(r.pseudo_id, new Set());
      brandsByUser.get(r.pseudo_id).add(String(r.brand_slug || "").toLowerCase());
    }

    const ratingsByUser = new Map();
    for (const r of ratingRowsRes.results || []) {
      if (!r.user_id) continue;
      if (!ratingsByUser.has(r.user_id)) ratingsByUser.set(r.user_id, []);
      ratingsByUser.get(r.user_id).push(r);
    }

    const watchByUser = new Map();
    for (const r of watchRowsRes.results || []) {
      if (!watchByUser.has(r.pseudo_id)) watchByUser.set(r.pseudo_id, []);
      watchByUser.get(r.pseudo_id).push(r);
    }

    const scored = [];
    for (const u of candidates) {
      const uBrands = brandsByUser.get(u.pseudo_id) || new Set();
      const uRatings = ratingsByUser.get(u.pseudo_id) || [];
      const uWatch = watchByUser.get(u.pseudo_id) || [];
      const activity = uBrands.size + uRatings.length + uWatch.length;
      if (activity === 0) continue;

      const uLikedBrands = new Set(uBrands);
      const uLikeKeys = new Set();
      const labelByKey = new Map();
      for (const r of uRatings) {
        const k = `${String(r.item_id || "").toLowerCase()}::${String(r.flavor_key || "overall").toLowerCase()}`;
        if (Number(r.rating) >= 4) {
          uLikeKeys.add(k);
          if (r.label) labelByKey.set(k, String(r.label));
          if (r.brand_slug) uLikedBrands.add(String(r.brand_slug).toLowerCase());
        }
      }
      for (const w of uWatch) {
        const k = `${String(w.catalog_id || "").toLowerCase()}::${String(w.flavor_slug || "").toLowerCase()}`;
        uLikeKeys.add(k);
        if (w.name) labelByKey.set(k, String(w.name));
        if (w.brand_slug) uLikedBrands.add(String(w.brand_slug).toLowerCase());
      }

      const sharedBrands = [];
      for (const b of uLikedBrands) {
        if (viewerBrands.has(b)) sharedBrands.push(b);
      }
      const sharedItems = [];
      for (const k of uLikeKeys) {
        if (viewerLikes.has(k)) {
          sharedItems.push(labelByKey.get(k) || k.split("::")[1] || k);
        }
      }

      // Weighted overlap score mapped to a friendly 58%–99% Taste Twin percentage
      let matchPct = 0;
      if (sharedBrands.length > 0 || sharedItems.length > 0) {
        const brandUnion = new Set([...viewerBrands, ...uLikedBrands]).size || 1;
        const brandJaccard = sharedBrands.length / brandUnion;
        const raw =
          58 +
          Math.min(26, brandJaccard * 34 + sharedBrands.length * 5) +
          Math.min(15, sharedItems.length * 7);
        matchPct = Math.min(99, Math.round(raw));
      }

      scored.push({
        handle: u.handle,
        handleSlug: slugifyHandle(u.handle),
        avatarSeed: u.avatar_seed,
        matchPct,
        sharedBrands: sharedBrands.slice(0, 4),
        sharedItems: sharedItems.slice(0, 3),
        followedCount: uBrands.size,
        ratedCount: uRatings.length,
        watchedCount: uWatch.length,
        topBrands: Array.from(uLikedBrands).slice(0, 3),
        activity,
      });
    }

    const twins = scored
      .filter((s) => s.matchPct > 0)
      .sort((a, b) => b.matchPct - a.matchPct || b.activity - a.activity)
      .slice(0, 4);

    const directory = scored
      .sort((a, b) => b.activity - a.activity)
      .slice(0, 8);

    return jsonResponse(
      request,
      {
        ok: true,
        twins,
        profiles: mode === "twins" ? twins : directory,
      },
      200,
      { "Cache-Control": "private, max-age=20" }
    );
  } catch (err) {
    console.error(JSON.stringify({ message: "profiles_failed", error: String(err) }));
    return jsonResponse(request, { ok: false, error: "Unable to load profiles." }, 500);
  }
}

async function handleCommentCountsRequest(request, env, url) {
  if (request.method !== "GET") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  try {
    const prefix = (url.searchParams.get("prefix") || "").trim().toLowerCase().slice(0, 32);
    const stmt = prefix
      ? env.DB.prepare(
          `SELECT article_slug, COUNT(*) AS cnt
           FROM comments
           WHERE status = 'approved' AND article_slug LIKE ?
           GROUP BY article_slug`
        ).bind(`${prefix}%`)
      : env.DB.prepare(
          `SELECT article_slug, COUNT(*) AS cnt
           FROM comments
           WHERE status = 'approved'
           GROUP BY article_slug`
        );
    const { results } = await stmt.all();
    const counts = {};
    for (const row of results || []) {
      const slug = String(row.article_slug || "").toLowerCase();
      if (slug) counts[slug] = Number(row.cnt || 0);
    }
    return jsonResponse(
      request,
      { ok: true, counts },
      200,
      { "Cache-Control": "public, max-age=20, stale-while-revalidate=60" }
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "get_comment_counts_failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return jsonResponse(request, { ok: true, counts: {} }, 200);
  }
}

async function runAiCommentModeration(env, bodyText) {
  if (!env.AI) return { allow: true };
  try {
    const prompt = `You are a comment moderator for BrandBite, a fast-food and snack news site.
Approve normal opinions, food debates, jokes, and questions.
Reject ONLY hate speech, slurs, harassment, threats, explicit sexual content, or commercial spam/scams.

Comment: ${bodyText}

Respond ONLY with valid JSON: {"allow": true} or {"allow": false, "reason": "short polite reason"}`;

    const result = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [
        { role: "system", content: "Output strict JSON only." },
        { role: "user", content: prompt },
      ],
      max_tokens: 60,
      temperature: 0,
    });

    const text =
      typeof result?.response === "string"
        ? result.response
        : JSON.stringify(result || {});
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { allow: true };
    const parsed = JSON.parse(jsonMatch[0]);
    if (parsed.allow === false) {
      return {
        allow: false,
        reason:
          typeof parsed.reason === "string" && parsed.reason.trim()
            ? parsed.reason.trim().slice(0, 140)
            : "Comment did not pass our community safety guidelines.",
      };
    }
    return { allow: true };
  } catch {
    return { allow: true };
  }
}

function formatCommentRow(row, likeCount = 0, likedByMe = false) {
  const dt = new Date(row.created_at);
  const formatted = Number.isNaN(dt.getTime())
    ? row.created_at
    : dt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
  return {
    id: row.id,
    articleSlug: row.article_slug,
    authorId: row.pseudo_id,
    authorName: row.author_name,
    authorAvatar: row.author_avatar || null,
    isAuthor: Boolean(row.is_author),
    body: row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at || null,
    createdFormatted: formatted,
    likeCount: Number(likeCount || 0),
    likedByMe: Boolean(likedByMe),
  };
}

async function handleCommentsRequest(request, env, url) {
  if (request.method === "GET") {
    try {
      const slug = cleanText(url.searchParams.get("slug") || "", 120).toLowerCase();
      if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
        return jsonResponse(request, { ok: false, error: "Invalid article slug." }, 400);
      }

      const { results } = await env.DB.prepare(
        `SELECT id, article_slug, pseudo_id, author_name, author_avatar, is_author, body, created_at, updated_at
         FROM comments
         WHERE status = 'approved' AND article_slug = ?
         ORDER BY created_at DESC
         LIMIT 60`
      )
        .bind(slug)
        .all();

      const rows = results || [];
      const likeCounts = new Map();
      const likedIds = new Set();

      const authHeader = request.headers.get("Authorization") || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

      if (rows.length > 0) {
        const ids = rows.map((r) => r.id);
        const placeholders = ids.map(() => "?").join(",");
        const { results: likeRows } = await env.DB.prepare(
          `SELECT comment_id, COUNT(*) AS cnt
           FROM comment_likes
           WHERE comment_id IN (${placeholders})
           GROUP BY comment_id`
        )
          .bind(...ids)
          .all();

        for (const lr of likeRows || []) {
          likeCounts.set(lr.comment_id, Number(lr.cnt || 0));
        }

        if (token) {
          const user = await verifyGoogleIdToken(token, env);
          if (user) {
            const { results: userLikeRows } = await env.DB.prepare(
              `SELECT comment_id
               FROM comment_likes
               WHERE pseudo_id = ? AND comment_id IN (${placeholders})`
            )
              .bind(user.pseudoId, ...ids)
              .all();
            for (const ul of userLikeRows || []) {
              likedIds.add(ul.comment_id);
            }
          }
        }
      }

      const items = rows.map((row) =>
        formatCommentRow(row, likeCounts.get(row.id) || 0, likedIds.has(row.id))
      );
      return jsonResponse(
        request,
        { ok: true, count: items.length, items },
        200,
        {
          "Cache-Control": token
            ? "private, no-store"
            : "public, max-age=5, stale-while-revalidate=20",
          Vary: "Origin, Authorization",
        }
      );
    } catch (err) {
      console.error(JSON.stringify({ message: "get_comments_failed", error: String(err) }));
      return jsonResponse(request, { ok: false, error: "Unable to load comments right now." }, 500);
    }
  }

  if (request.method === "POST") {
    const origin = request.headers.get("Origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
    }

    let rawBody;
    try {
      const text = await request.text();
      if (text.length > 4096) {
        return jsonResponse(request, { ok: false, error: "Comment payload too large." }, 413);
      }
      rawBody = JSON.parse(text);
    } catch {
      return jsonResponse(request, { ok: false, error: "Invalid JSON payload." }, 400);
    }

    const authHeader = request.headers.get("Authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const idToken = bearerToken || rawBody.idToken || "";

    const user = await verifyGoogleIdToken(idToken, env);
    if (!user) {
      return jsonResponse(
        request,
        { ok: false, error: "Please sign in with Google again to post a comment." },
        401
      );
    }
    await recordUserActivity(env, user);

    const articleSlug = cleanText(rawBody.articleSlug || "", 120).toLowerCase();
    if (!articleSlug || !/^[a-z0-9-]+$/.test(articleSlug)) {
      return jsonResponse(request, { ok: false, error: "Invalid article slug." }, 400);
    }

    const body = cleanCommentText(rawBody.body || "", 600);
    if (body.length < 2) {
      return jsonResponse(request, { ok: false, error: "Comment is too short." }, 422);
    }
    if (URL_OR_DOMAIN_REGEX.test(body) || EMAIL_REGEX.test(body) || PHONE_REGEX.test(body)) {
      return jsonResponse(
        request,
        { ok: false, error: "Links, emails, and phone numbers aren't allowed in comments." },
        422
      );
    }
    if (BLOCKED_TERMS_REGEX.test(body)) {
      return jsonResponse(
        request,
        { ok: false, error: "Please keep comments friendly and free of profanity or spam." },
        422
      );
    }

    // Per-user rate limit: max 5 comments per 15 minutes
    const windowIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const rateCheck = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM comments WHERE pseudo_id = ? AND created_at > ?`
    )
      .bind(user.pseudoId, windowIso)
      .first();

    if ((rateCheck?.cnt || 0) >= 5 && !user.isAuthor) {
      return jsonResponse(
        request,
        { ok: false, error: "You're commenting fast! Wait a few minutes before posting again." },
        429
      );
    }

    const aiMod = await runAiCommentModeration(env, body);
    if (!aiMod.allow) {
      return jsonResponse(request, { ok: false, error: aiMod.reason }, 422);
    }

    const id = `comment-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const ipHash = await sha256Hex(`${env.IP_HASH_SALT || "brandbite"}:${ip}`);

    await env.DB.prepare(
      `INSERT INTO comments (id, article_slug, pseudo_id, author_name, author_avatar, is_author, body, status, ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)`
    )
      .bind(
        id,
        articleSlug,
        user.pseudoId,
        user.handle,
        user.avatarSeed,
        user.isAuthor ? 1 : 0,
        body,
        ipHash,
        createdAt
      )
      .run();

    const item = formatCommentRow({
      id,
      article_slug: articleSlug,
      pseudo_id: user.pseudoId,
      author_name: user.handle,
      author_avatar: user.avatarSeed,
      is_author: user.isAuthor ? 1 : 0,
      body,
      created_at: createdAt,
    });

    return jsonResponse(request, { ok: true, item }, 201, {
      "Cache-Control": "no-store",
    });
  }

  if (request.method === "PATCH") {
    const origin = request.headers.get("Origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
    }

    let rawBody;
    try {
      const text = await request.text();
      if (text.length > 4096) {
        return jsonResponse(request, { ok: false, error: "Comment payload too large." }, 413);
      }
      rawBody = JSON.parse(text);
    } catch {
      return jsonResponse(request, { ok: false, error: "Invalid JSON payload." }, 400);
    }

    const authHeader = request.headers.get("Authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const user = await verifyGoogleIdToken(idToken, env);
    if (!user) {
      return jsonResponse(request, { ok: false, error: "Please sign in again to edit your comment." }, 401);
    }

    const commentId = cleanText(rawBody.id || url.searchParams.get("id") || "", 80);
    if (!commentId) {
      return jsonResponse(request, { ok: false, error: "Missing comment id." }, 400);
    }

    const existing = await env.DB.prepare(
      `SELECT id, article_slug, pseudo_id, author_name, author_avatar, is_author, created_at
       FROM comments
       WHERE id = ?`
    )
      .bind(commentId)
      .first();

    if (!existing) {
      return jsonResponse(request, { ok: false, error: "Comment not found." }, 404);
    }
    // Strictly only the original poster may edit their comment
    if (existing.pseudo_id !== user.pseudoId) {
      return jsonResponse(request, { ok: false, error: "You can only edit your own comments." }, 403);
    }

    const body = cleanCommentText(rawBody.body || "", 600);
    if (body.length < 2) {
      return jsonResponse(request, { ok: false, error: "Comment is too short." }, 422);
    }
    if (URL_OR_DOMAIN_REGEX.test(body) || EMAIL_REGEX.test(body) || PHONE_REGEX.test(body)) {
      return jsonResponse(
        request,
        { ok: false, error: "Links, emails, and phone numbers aren't allowed in comments." },
        422
      );
    }
    if (BLOCKED_TERMS_REGEX.test(body)) {
      return jsonResponse(
        request,
        { ok: false, error: "Please keep comments friendly and free of profanity or spam." },
        422
      );
    }

    const aiMod = await runAiCommentModeration(env, body);
    if (!aiMod.allow) {
      return jsonResponse(request, { ok: false, error: aiMod.reason }, 422);
    }

    const updatedAt = new Date().toISOString();
    await env.DB.prepare(`UPDATE comments SET body = ?, updated_at = ? WHERE id = ?`)
      .bind(body, updatedAt, commentId)
      .run();

    const likeCountRow = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM comment_likes WHERE comment_id = ?`
    )
      .bind(commentId)
      .first();
    const userLikedRow = await env.DB.prepare(
      `SELECT 1 AS found FROM comment_likes WHERE comment_id = ? AND pseudo_id = ?`
    )
      .bind(commentId, user.pseudoId)
      .first();

    const item = formatCommentRow(
      { ...existing, body, updated_at: updatedAt },
      Number(likeCountRow?.cnt || 0),
      Boolean(userLikedRow)
    );

    return jsonResponse(request, { ok: true, item }, 200, {
      "Cache-Control": "no-store",
    });
  }

  if (request.method === "DELETE") {
    const authHeader = request.headers.get("Authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const user = await verifyGoogleIdToken(idToken, env);
    if (!user) {
      return jsonResponse(request, { ok: false, error: "Unauthorized." }, 401);
    }

    const commentId = cleanText(url.searchParams.get("id") || "", 80);
    if (!commentId) {
      return jsonResponse(request, { ok: false, error: "Missing comment id." }, 400);
    }

    const existing = await env.DB.prepare(
      `SELECT id, pseudo_id FROM comments WHERE id = ?`
    )
      .bind(commentId)
      .first();

    if (!existing) {
      return jsonResponse(request, { ok: false, error: "Comment not found." }, 404);
    }
    if (existing.pseudo_id !== user.pseudoId && !user.isAuthor) {
      return jsonResponse(request, { ok: false, error: "Forbidden." }, 403);
    }

    await env.DB.batch([
      env.DB.prepare(`DELETE FROM comment_likes WHERE comment_id = ?`).bind(commentId),
      env.DB.prepare(`DELETE FROM comments WHERE id = ?`).bind(commentId),
    ]);
    return jsonResponse(request, { ok: true, deletedId: commentId }, 200);
  }

  return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
}

async function handleCommentLikesRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }

  let rawBody;
  try {
    const text = await request.text();
    if (text.length > 1024) {
      return jsonResponse(request, { ok: false, error: "Payload too large." }, 413);
    }
    rawBody = JSON.parse(text);
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON." }, 400);
  }

  const authHeader = request.headers.get("Authorization") || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const user = await verifyGoogleIdToken(idToken, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Please sign in with Google to like comments." }, 401);
  }
  await recordUserActivity(env, user);

  const commentId = cleanText(rawBody.commentId || "", 80);
  if (!commentId) {
    return jsonResponse(request, { ok: false, error: "Missing commentId." }, 400);
  }

  const commentExists = await env.DB.prepare(
    `SELECT 1 AS found FROM comments WHERE id = ? AND status = 'approved'`
  )
    .bind(commentId)
    .first();
  if (!commentExists) {
    return jsonResponse(request, { ok: false, error: "Comment not found." }, 404);
  }

  try {
    const existing = await env.DB.prepare(
      `SELECT 1 AS found FROM comment_likes WHERE comment_id = ? AND pseudo_id = ?`
    )
      .bind(commentId, user.pseudoId)
      .first();

    let liked;
    if (existing) {
      await env.DB.prepare(
        `DELETE FROM comment_likes WHERE comment_id = ? AND pseudo_id = ?`
      )
        .bind(commentId, user.pseudoId)
        .run();
      liked = false;
    } else {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO comment_likes (comment_id, pseudo_id, created_at)
         VALUES (?, ?, ?)`
      )
        .bind(commentId, user.pseudoId, new Date().toISOString())
        .run();
      liked = true;
    }

    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM comment_likes WHERE comment_id = ?`
    )
      .bind(commentId)
      .first();

    return jsonResponse(
      request,
      { ok: true, commentId, liked, likeCount: Number(countRow?.cnt || 0) },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch (err) {
    console.error(JSON.stringify({ message: "post_comment_like_failed", error: String(err) }));
    return jsonResponse(request, { ok: false, error: "Unable to save comment like." }, 500);
  }
}

async function resolveRatingVoter(request, env, bodyOrUrl) {
  const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
  const salt = env.IP_HASH_SALT || "brandbite";
  const authHeader = request.headers.get("Authorization") || "";
  const tokenFromHeader = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const idToken = cleanText(
    (typeof bodyOrUrl?.idToken === "string" ? bodyOrUrl.idToken : "") || tokenFromHeader,
    4000
  );
  const clientId = cleanText(
    typeof bodyOrUrl?.clientId === "string"
      ? bodyOrUrl.clientId
      : bodyOrUrl instanceof URL
      ? bodyOrUrl.searchParams.get("clientId") || ""
      : "",
    64
  );

  let userId = null;
  if (idToken) {
    const user = await verifyGoogleIdToken(idToken, env);
    if (user?.pseudoId) {
      userId = user.pseudoId;
      return {
        voterHash: await sha256Hex(`${salt}:rating:user:${user.pseudoId}`),
        userId,
      };
    }
  }
  if (clientId) {
    return {
      voterHash: await sha256Hex(`${salt}:rating:${ip}:${clientId}`),
      userId: null,
    };
  }
  return { voterHash: null, userId: null };
}

async function handleRatingsRequest(request, env, url) {
  if (request.method === "GET") {
    try {
      const itemIdsParam = (url.searchParams.get("itemIds") || "").trim();
      const itemIds = itemIdsParam
        .split(",")
        .map((s) => cleanText(s, 120).toLowerCase())
        .filter((s) => /^[a-z0-9._-]+$/.test(s))
        .slice(0, 60);

      const aggregates = {};
      if (itemIds.length > 0) {
        const placeholders = itemIds.map(() => "?").join(",");
        const { results } = await env.DB.prepare(
          `SELECT item_id, flavor_key, AVG(rating) AS avg_rating, COUNT(*) AS cnt
           FROM item_ratings
           WHERE item_id IN (${placeholders})
           GROUP BY item_id, flavor_key`
        )
          .bind(...itemIds)
          .all();

        for (const row of results || []) {
          const key = `${row.item_id}::${row.flavor_key || "overall"}`;
          aggregates[key] = {
            avg: Math.round(Number(row.avg_rating || 0) * 10) / 10,
            count: Number(row.cnt || 0),
          };
        }
      }

      // Compute lightweight collaborative similarity recommendations when this visitor has rated items
      const recommendations = [];
      const { voterHash } = await resolveRatingVoter(request, env, url);
      if (voterHash) {
        const { results: myRows } = await env.DB.prepare(
          `SELECT item_id, flavor_key, brand_slug, rating
           FROM item_ratings
           WHERE voter_hash = ?
           ORDER BY updated_at DESC
           LIMIT 50`
        )
          .bind(voterHash)
          .all();

        if (myRows && myRows.length > 0) {
          const myMap = new Map();
          const myItemIds = new Set();
          for (const r of myRows) {
            myMap.set(`${r.item_id}::${r.flavor_key}`, Number(r.rating));
            myItemIds.add(r.item_id);
          }

          // Pull recent ratings from other tasters (bounded for fast edge execution)
          const { results: otherRows } = await env.DB.prepare(
            `SELECT voter_hash, item_id, flavor_key, brand_slug, rating
             FROM item_ratings
             WHERE voter_hash != ?
             ORDER BY updated_at DESC
             LIMIT 600`
          )
            .bind(voterHash)
            .all();

          const byVoter = new Map();
          for (const r of otherRows || []) {
            if (!byVoter.has(r.voter_hash)) byVoter.set(r.voter_hash, []);
            byVoter.get(r.voter_hash).push(r);
          }

          // Mean-centered cosine similarity across overlapping rated flavors/items
          const recScoreByItem = new Map();
          for (const [, rows] of byVoter.entries()) {
            let dot = 0;
            let normA = 0;
            let normB = 0;
            let overlap = 0;
            for (const r of rows) {
              const k = `${r.item_id}::${r.flavor_key}`;
              if (myMap.has(k)) {
                const a = myMap.get(k) - 3;
                const b = Number(r.rating) - 3;
                dot += a * b;
                normA += a * a;
                normB += b * b;
                overlap += 1;
              }
            }
            if (overlap === 0) continue;
            const sim =
              normA > 0 && normB > 0
                ? dot / (Math.sqrt(normA) * Math.sqrt(normB))
                : 0.4;
            if (sim <= 0.05) continue;

            for (const r of rows) {
              if (myItemIds.has(r.item_id) || Number(r.rating) < 4) continue;
              const prev = recScoreByItem.get(r.item_id) || {
                itemId: r.item_id,
                brandSlug: r.brand_slug,
                score: 0,
                similarRaters: 0,
              };
              prev.score += sim * (Number(r.rating) - 2.5);
              prev.similarRaters += 1;
              recScoreByItem.set(r.item_id, prev);
            }
          }

          const ranked = Array.from(recScoreByItem.values())
            .sort((a, b) => b.score - a.score)
            .slice(0, 12)
            .map((r) => ({
              ...r,
              score: Math.round(r.score * 100) / 100,
            }));
          recommendations.push(...ranked);
        }
      }

      return jsonResponse(request, { ok: true, aggregates, recommendations }, 200, {
        "Cache-Control": voterHash
          ? "private, no-store"
          : "public, max-age=10, stale-while-revalidate=30",
        Vary: "Origin, Authorization",
      });
    } catch (err) {
      console.error(
        JSON.stringify({
          message: "get_ratings_failed",
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return jsonResponse(request, { ok: false, error: "Unable to load ratings." }, 500);
    }
  }

  if (request.method === "POST" || request.method === "DELETE") {
    const origin = request.headers.get("Origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse(request, { ok: false, error: "Invalid JSON." }, 400);
    }

    const itemId = cleanText(payload?.itemId || "", 120).toLowerCase();
    const flavorKey =
      cleanText(payload?.flavorKey || "overall", 64).toLowerCase() || "overall";
    const brandSlug =
      cleanText(payload?.brandSlug || "industry-wire", 64).toLowerCase() ||
      "industry-wire";

    if (!itemId || !/^[a-z0-9._-]+$/.test(itemId)) {
      return jsonResponse(request, { ok: false, error: "Invalid itemId." }, 400);
    }

    const { voterHash, userId } = await resolveRatingVoter(request, env, payload);
    if (!voterHash) {
      return jsonResponse(request, { ok: false, error: "Missing client identity." }, 400);
    }

    if (request.method === "DELETE") {
      try {
        if (userId) {
          await env.DB.prepare(
            `DELETE FROM item_ratings WHERE item_id = ? AND flavor_key = ? AND (voter_hash = ? OR user_id = ?)`
          )
            .bind(itemId, flavorKey, voterHash, userId)
            .run();
        } else {
          await env.DB.prepare(
            `DELETE FROM item_ratings WHERE item_id = ? AND flavor_key = ? AND voter_hash = ?`
          )
            .bind(itemId, flavorKey, voterHash)
            .run();
        }
        return jsonResponse(request, { ok: true }, 200);
      } catch (err) {
        console.error(JSON.stringify({ message: "delete_rating_failed", error: String(err) }));
        return jsonResponse(request, { ok: false, error: "Unable to delete rating." }, 500);
      }
    }

    const rating = Math.round(Number(payload?.rating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return jsonResponse(request, { ok: false, error: "Rating must be 1..5." }, 400);
    }
    const note = cleanText(payload?.note || "", 200);
    const label = cleanText(payload?.label || "", 140);
    const brand = cleanText(payload?.brand || "", 80);
    const category = cleanText(payload?.category || "", 80);
    const nowIso = new Date().toISOString();

    try {
      await env.DB.prepare(
        `INSERT INTO item_ratings (item_id, flavor_key, brand_slug, voter_hash, user_id, rating, note, label, brand, category, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (item_id, flavor_key, voter_hash)
         DO UPDATE SET
           rating = excluded.rating,
           note = excluded.note,
           label = CASE WHEN excluded.label != '' THEN excluded.label ELSE item_ratings.label END,
           brand = CASE WHEN excluded.brand != '' THEN excluded.brand ELSE item_ratings.brand END,
           category = CASE WHEN excluded.category != '' THEN excluded.category ELSE item_ratings.category END,
           user_id = COALESCE(excluded.user_id, item_ratings.user_id),
           updated_at = excluded.updated_at`
      )
        .bind(
          itemId,
          flavorKey,
          brandSlug,
          voterHash,
          userId,
          rating,
          note,
          label,
          brand,
          category,
          nowIso
        )
        .run();

      const agg = await env.DB.prepare(
        `SELECT AVG(rating) AS avg_rating, COUNT(*) AS cnt
         FROM item_ratings
         WHERE item_id = ? AND flavor_key = ?`
      )
        .bind(itemId, flavorKey)
        .first();

      return jsonResponse(
        request,
        {
          ok: true,
          aggregate: {
            avg: Math.round(Number(agg?.avg_rating || rating) * 10) / 10,
            count: Number(agg?.cnt || 1),
          },
        },
        200
      );
    } catch (err) {
      console.error(JSON.stringify({ message: "save_rating_failed", error: String(err) }));
      return jsonResponse(request, { ok: false, error: "Unable to save rating." }, 500);
    }
  }

  return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
}

async function handleReactionsRequest(request, env, url) {
  if (request.method === "GET") {
    try {
      const idsParam = (url.searchParams.get("ids") || "").trim();
      const ids = idsParam
        .split(",")
        .map((s) => cleanText(s, 80).toLowerCase())
        .filter((s) => /^[a-z0-9-]+$/.test(s))
        .slice(0, 40);

      if (ids.length === 0) {
        return jsonResponse(request, { ok: true, counts: {} }, 200);
      }

      const placeholders = ids.map(() => "?").join(",");
      const { results } = await env.DB.prepare(
        `SELECT item_id, reaction_type, COUNT(*) AS cnt
         FROM reactions
         WHERE item_id IN (${placeholders})
         GROUP BY item_id, reaction_type`
      )
        .bind(...ids)
        .all();

      const counts = {};
      for (const id of ids) {
        counts[id] = { tried: 0, want: 0 };
      }
      for (const row of results || []) {
        if (!counts[row.item_id]) counts[row.item_id] = { tried: 0, want: 0 };
        if (row.reaction_type === "tried") counts[row.item_id].tried = Number(row.cnt || 0);
        if (row.reaction_type === "want") counts[row.item_id].want = Number(row.cnt || 0);
      }

      // Hydrate which items this reader has already pressed ("I Tried It" / "Want to Try")
      const userVotes = {};
      const authHeader = request.headers.get("Authorization") || "";
      const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const clientId = cleanText(url.searchParams.get("clientId") || "", 64);
      const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
      const salt = env.IP_HASH_SALT || "brandbite";

      const candidateHashes = [];
      if (idToken) {
        const user = await verifyGoogleIdToken(idToken, env);
        if (user?.pseudoId) {
          candidateHashes.push(await sha256Hex(`${salt}:react:user:${user.pseudoId}`));
        }
      }
      if (clientId) {
        candidateHashes.push(await sha256Hex(`${salt}:react:${ip}:${clientId}`));
      }

      if (candidateHashes.length > 0) {
        const hashPlaceholders = candidateHashes.map(() => "?").join(",");
        const { results: voteRows } = await env.DB.prepare(
          `SELECT item_id, reaction_type
           FROM reactions
           WHERE item_id IN (${placeholders})
             AND voter_hash IN (${hashPlaceholders})`
        )
          .bind(...ids, ...candidateHashes)
          .all();

        for (const row of voteRows || []) {
          if (!row.item_id) continue;
          if (!userVotes[row.item_id]) userVotes[row.item_id] = {};
          if (row.reaction_type === "tried") userVotes[row.item_id].tried = true;
          if (row.reaction_type === "want") userVotes[row.item_id].want = true;
        }
      }

      const isPersonalized = Boolean(idToken || clientId);
      return jsonResponse(request, { ok: true, counts, userVotes }, 200, {
        "Cache-Control": isPersonalized
          ? "private, no-store"
          : "public, max-age=5, stale-while-revalidate=20",
        Vary: "Origin, Authorization",
      });
    } catch (err) {
      console.error(JSON.stringify({ message: "get_reactions_failed", error: String(err) }));
      return jsonResponse(request, { ok: false, error: "Unable to load reactions." }, 500);
    }
  }

  if (request.method === "POST") {
    const origin = request.headers.get("Origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
    }

    let rawBody;
    try {
      const text = await request.text();
      if (text.length > 1024) {
        return jsonResponse(request, { ok: false, error: "Payload too large." }, 413);
      }
      rawBody = JSON.parse(text);
    } catch {
      return jsonResponse(request, { ok: false, error: "Invalid JSON." }, 400);
    }

    const itemId = cleanText(rawBody.itemId || "", 80).toLowerCase();
    const reactionType = rawBody.reactionType === "tried" ? "tried" : rawBody.reactionType === "want" ? "want" : null;
    const action = rawBody.action === "remove" ? "remove" : "add";
    const clientId = cleanText(rawBody.clientId || "", 64);

    if (!itemId || !/^[a-z0-9-]+$/.test(itemId) || !reactionType) {
      return jsonResponse(request, { ok: false, error: "Invalid reaction payload." }, 400);
    }

    const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const salt = env.IP_HASH_SALT || "brandbite";
    const authHeader = request.headers.get("Authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const user = idToken ? await verifyGoogleIdToken(idToken, env) : null;

    const anonHash = await sha256Hex(`${salt}:react:${ip}:${clientId || "anon"}`);
    const userHash = user?.pseudoId
      ? await sha256Hex(`${salt}:react:user:${user.pseudoId}`)
      : null;
    const primaryHash = userHash || anonHash;

    if (action === "remove") {
      if (userHash) {
        await env.DB.prepare(
          `DELETE FROM reactions WHERE item_id = ? AND reaction_type = ? AND voter_hash IN (?, ?)`
        )
          .bind(itemId, reactionType, userHash, anonHash)
          .run();
      } else {
        await env.DB.prepare(
          `DELETE FROM reactions WHERE item_id = ? AND reaction_type = ? AND voter_hash = ?`
        )
          .bind(itemId, reactionType, primaryHash)
          .run();
      }
    } else {
      // If user signed in after voting anonymously on the same device, migrate the row cleanly
      if (userHash) {
        await env.DB.prepare(
          `DELETE FROM reactions WHERE item_id = ? AND reaction_type = ? AND voter_hash = ?`
        )
          .bind(itemId, reactionType, anonHash)
          .run();
      }
      await env.DB.prepare(
        `INSERT OR IGNORE INTO reactions (item_id, reaction_type, voter_hash, created_at)
         VALUES (?, ?, ?, ?)`
      )
        .bind(itemId, reactionType, primaryHash, new Date().toISOString())
        .run();
    }

    const { results } = await env.DB.prepare(
      `SELECT reaction_type, COUNT(*) AS cnt
       FROM reactions
       WHERE item_id = ?
       GROUP BY reaction_type`
    )
      .bind(itemId)
      .all();

    let tried = 0;
    let want = 0;
    for (const row of results || []) {
      if (row.reaction_type === "tried") tried = Number(row.cnt || 0);
      if (row.reaction_type === "want") want = Number(row.cnt || 0);
    }

    return jsonResponse(request, { ok: true, itemId, counts: { tried, want } }, 200, {
      "Cache-Control": "no-store",
    });
  }

  return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
}

async function handleClicksRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }

  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
  }
  if (isNonProductionTelemetryRequest(request) || isBotTelemetryRequest(request)) {
    return noContentTelemetryResponse(request);
  }

  let rawBody;
  try {
    const text = await request.text();
    if (text.length > 512) {
      return jsonResponse(request, { ok: false, error: "Payload too large." }, 413);
    }
    rawBody = JSON.parse(text);
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON." }, 400);
  }

  const itemId = cleanText(rawBody.itemId || "", 120).toLowerCase();
  const brandSlug = cleanText(rawBody.brandSlug || "industry-wire", 64).toLowerCase() || "industry-wire";
  const clientId = cleanText(rawBody.clientId || "", 64);

  if (!itemId || !/^[a-z0-9._:-]+$/.test(itemId)) {
    return jsonResponse(request, { ok: false, error: "Invalid itemId." }, 400);
  }
  if (!/^[a-z0-9-]+$/.test(brandSlug)) {
    return jsonResponse(request, { ok: false, error: "Invalid brandSlug." }, 400);
  }

  try {
    const now = new Date();
    const createdAt = now.toISOString();
    const dayBucket = createdAt.slice(0, 10);
    const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const voterHash = await sha256Hex(
      `${env.IP_HASH_SALT || "brandbite"}:click:${ip}:${clientId || "anon"}`
    );

    await env.DB.prepare(
      `INSERT OR IGNORE INTO card_clicks (item_id, brand_slug, voter_hash, day_bucket, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(itemId, brandSlug, voterHash, dayBucket, createdAt)
      .run();

    return jsonResponse(request, { ok: true }, 202, {
      "Cache-Control": "no-store",
    });
  } catch (err) {
    console.error(JSON.stringify({ message: "post_click_failed", error: String(err) }));
    return jsonResponse(request, { ok: false, error: "Unable to record click." }, 500);
  }
}

async function handleTrendingRequest(request, env, url) {
  if (request.method !== "GET") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const hoursRaw = Number.parseInt(url.searchParams.get("hours") || "72", 10);
    const windowHours = Number.isFinite(hoursRaw)
      ? Math.min(Math.max(hoursRaw, 6), 168)
      : 72;
    const cutoffIso = new Date(Date.now() - windowHours * 60 * 60 * 1000).toISOString();

    const { results: clickRows } = await env.DB.prepare(
      `SELECT item_id, COUNT(*) AS cnt
       FROM card_clicks
       WHERE created_at >= ?
       GROUP BY item_id
       ORDER BY cnt DESC
       LIMIT 100`
    )
      .bind(cutoffIso)
      .all();

    const clicks = {};
    let totalClicks = 0;
    for (const row of clickRows || []) {
      const cnt = Number(row.cnt || 0);
      if (cnt > 0 && row.item_id) {
        clicks[row.item_id] = cnt;
        totalClicks += cnt;
      }
    }

    const { results: upvoteRows } = await env.DB.prepare(
      `SELECT item_id, COUNT(*) AS cnt
       FROM upvotes
       WHERE created_at >= ?
       GROUP BY item_id
       ORDER BY cnt DESC
       LIMIT 100`
    )
      .bind(cutoffIso)
      .all();

    const upvotes = {};
    let totalUpvotes = 0;
    for (const row of upvoteRows || []) {
      const cnt = Number(row.cnt || 0);
      if (cnt > 0 && row.item_id) {
        upvotes[row.item_id] = cnt;
        totalUpvotes += cnt;
      }
    }

    const { results: commentRows } = await env.DB.prepare(
      `SELECT article_slug, COUNT(*) AS cnt
       FROM comments
       WHERE status = 'approved' AND created_at >= ?
       GROUP BY article_slug
       ORDER BY cnt DESC
       LIMIT 100`
    )
      .bind(cutoffIso)
      .all();

    const comments = {};
    let totalComments = 0;
    for (const row of commentRows || []) {
      const cnt = Number(row.cnt || 0);
      if (cnt > 0 && row.article_slug) {
        comments[row.article_slug] = cnt;
        totalComments += cnt;
      }
    }

    return jsonResponse(
      request,
      {
        ok: true,
        windowHours,
        totalClicks,
        totalUpvotes,
        totalComments,
        clicks,
        upvotes,
        comments,
      },
      200,
      { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" }
    );
  } catch (err) {
    console.error(JSON.stringify({ message: "get_trending_failed", error: String(err) }));
    return jsonResponse(request, { ok: false, error: "Unable to load trending data." }, 500);
  }
}

async function handleUpvotesRequest(request, env, url) {
  if (request.method === "GET") {
    try {
      const { results } = await env.DB.prepare(
        `SELECT item_id, COUNT(*) AS cnt
         FROM upvotes
         GROUP BY item_id
         ORDER BY cnt DESC
         LIMIT 500`
      ).all();

      const counts = {};
      for (const row of results || []) {
        const cnt = Number(row.cnt || 0);
        if (cnt > 0 && row.item_id) {
          counts[row.item_id] = cnt;
        }
      }

      let userUpvoted = [];
      const authHeader = request.headers.get("Authorization") || "";
      const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (idToken) {
        const user = await verifyGoogleIdToken(idToken, env);
        if (user) {
          await recordUserActivity(env, user);
          const { results: userRows } = await env.DB.prepare(
            `SELECT item_id FROM upvotes WHERE pseudo_id = ? LIMIT 500`
          )
            .bind(user.pseudoId)
            .all();
          userUpvoted = (userRows || []).map((r) => r.item_id).filter(Boolean);
        }
      }

      return jsonResponse(
        request,
        { ok: true, counts, userUpvoted },
        200,
        {
          "Cache-Control": idToken
            ? "private, no-store"
            : "public, max-age=10, stale-while-revalidate=30",
          Vary: "Origin, Authorization",
        }
      );
    } catch (err) {
      console.error(JSON.stringify({ message: "get_upvotes_failed", error: String(err) }));
      return jsonResponse(request, { ok: false, error: "Unable to load upvotes." }, 500);
    }
  }

  if (request.method === "POST") {
    const origin = request.headers.get("Origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
    }

    let rawBody;
    try {
      const text = await request.text();
      if (text.length > 2048) {
        return jsonResponse(request, { ok: false, error: "Payload too large." }, 413);
      }
      rawBody = JSON.parse(text);
    } catch {
      return jsonResponse(request, { ok: false, error: "Invalid JSON." }, 400);
    }

    const authHeader = request.headers.get("Authorization") || "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const idToken = bearerToken || rawBody.idToken || "";

    const user = await verifyGoogleIdToken(idToken, env);
    if (!user) {
      return jsonResponse(
        request,
        { ok: false, error: "Please sign in with Google to upvote articles." },
        401
      );
    }
    await recordUserActivity(env, user);

    const itemId = cleanText(rawBody.itemId || "", 120).toLowerCase();
    if (!itemId || !/^[a-z0-9._:-]+$/.test(itemId)) {
      return jsonResponse(request, { ok: false, error: "Invalid itemId." }, 400);
    }

    try {
      const existing = await env.DB.prepare(
        `SELECT 1 AS found FROM upvotes WHERE item_id = ? AND pseudo_id = ?`
      )
        .bind(itemId, user.pseudoId)
        .first();

      let upvoted;
      if (existing) {
        await env.DB.prepare(
          `DELETE FROM upvotes WHERE item_id = ? AND pseudo_id = ?`
        )
          .bind(itemId, user.pseudoId)
          .run();
        upvoted = false;
      } else {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO upvotes (item_id, pseudo_id, created_at)
           VALUES (?, ?, ?)`
        )
          .bind(itemId, user.pseudoId, new Date().toISOString())
          .run();
        upvoted = true;
      }

      const countRow = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM upvotes WHERE item_id = ?`
      )
        .bind(itemId)
        .first();

      return jsonResponse(
        request,
        { ok: true, itemId, upvoted, count: Number(countRow?.cnt || 0) },
        200,
        { "Cache-Control": "no-store" }
      );
    } catch (err) {
      console.error(JSON.stringify({ message: "post_upvote_failed", error: String(err) }));
      return jsonResponse(request, { ok: false, error: "Unable to save upvote." }, 500);
    }
  }

  return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
}

function decodeBasicEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaSubtitle(html) {
  const headSlice = html.slice(0, 60000);
  const patterns = [
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{20,500})["']/i,
    /<meta[^>]+content=["']([^"']{20,500})["'][^>]+property=["']og:description["']/i,
    /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']{20,500})["']/i,
    /<meta[^>]+content=["']([^"']{20,500})["'][^>]+name=["']twitter:description["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{20,500})["']/i,
    /<meta[^>]+content=["']([^"']{20,500})["'][^>]+name=["']description["']/i,
  ];
  for (const re of patterns) {
    const m = headSlice.match(re);
    if (m && m[1]) {
      const cleaned = cleanText(decodeBasicEntities(m[1]), 320);
      if (
        cleaned.length >= 24 &&
        !/^comprehensive up-to-date news coverage/i.test(cleaned) &&
        !/^google news/i.test(cleaned)
      ) {
        return cleaned;
      }
    }
  }
  return null;
}

async function handleSynthesizeArticleRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  if (!env.AI) {
    return jsonResponse(request, { ok: false, error: "AI binding unavailable" }, 503);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 24000) {
      return jsonResponse(request, { ok: false, error: "Payload too large" }, 413);
    }
    body = JSON.parse(raw);
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON" }, 400);
  }

  const mode = body?.mode === "roundup" ? "roundup" : "single";
  const brand = cleanText(body?.brand || "", 120);
  const brandUrl = cleanText(body?.brandUrl || "", 240);
  const articleType = cleanText(body?.articleType || "News", 40);
  const sourceTitle = cleanText(body?.sourceTitle || "", 240);
  const sourceName = cleanText(body?.sourceName || "", 80);
  const sourceUrl = cleanText(body?.sourceUrl || "", 500);
  const extractedText = String(body?.extractedText || "").slice(0, 6000).trim();
  const promoCodes = Array.isArray(body?.promoCodes)
    ? body.promoCodes.map((c) => cleanText(c, 24)).filter(Boolean).slice(0, 4)
    : [];
  const roundupSources = Array.isArray(body?.roundupSources)
    ? body.roundupSources.slice(0, 6)
    : [];

  if (!sourceTitle && roundupSources.length === 0) {
    return jsonResponse(request, { ok: false, error: "Missing source content" }, 400);
  }

  const nowDate = new Date();
  const currentMonthYear = nowDate.toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    year: "numeric",
  });
  const currentFullDate = nowDate.toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const systemPrompt = [
    `You are an editor for BrandBite (eatbrandbite.com), a friendly, upbeat, ultra-scannable fast-food & snack news site. Today's date is ${currentFullDate} (${currentMonthYear}).`,
    "RULES:",
    "1. HEADLINE (`title`): Write a specific, high-intent, click-worthy headline (45 to 85 chars) that matches what real food fans search for: lead with Brand + Specific Menu Item/Offer + Key Hook/Year (e.g., 'Krispy Kreme Rudolph Doughnuts (2026): Flavors, Dates & Where to Find'). For multi-brand daily roundups (`mode: 'roundup'`), ALWAYS frame it as our recurring series starting with 'The Daily Bite: ' followed by the 2 to 3 sharpest drops/deals joined cleanly as 'A, B & C' (NEVER two '&' symbols and NEVER a parenthetical date like '(Dec 5, 2026)'). For single-brand posts (`mode: 'single'`), NEVER start the title with 'The Daily Bite:'. NEVER write vague generic titles or copy first-person 'I Tried...' headlines.",
    `2. SEO TITLE (\`seoTitle\`): Provide a complete, untruncated 45 to 58 character Google Search title that front-loads the exact Brand + Item + Intent + ${currentMonthYear} (NEVER write a past month/year like 'Jan 2026' and NEVER chop a word mid-way like 'Decemb'). No '| BrandBite' suffix.`,
    "3. META SUBTITLE (`subtitle`): Write ONE complete, scannable sentence under 148 characters (ending cleanly with a period, NEVER trailing off mid-clause with '…') packed with verified specifics — exact item/flavor names, prices, launch/end dates, and any verified promo code. NEVER write vague fluff, publisher boilerplate, reader shoutouts ('spotted by Robbie'), or mention missing info (NEVER say 'no promo code available', 'prices not announced', 'CODE not required', or 'no dairy-free' — simply omit fields that aren't in the source).",
    "4. 10-SECOND TAKEAWAY (`tldr`): Write 1 to 2 ultra-punchy sentences (max 280 chars) that give a skimmer the entire story immediately: exact item/drop, standout flavors, and any stated price, dates, or verified promo code (in backticks like `CODE`). If price or promo code isn't stated, omit it completely — NEVER write 'no promo code available' or 'prices not specified'. ZERO filler intros like 'The holiday season is upon us'.",
    "5. QUICK FACTS (`quickFacts`): Extract ONLY explicitly verified facts from the source text into {\"launchDate\":null,\"endDate\":null,\"price\":null,\"promoCode\":null,\"whereToGet\":null,\"dietaryNote\":null}. Use null for anything not stated in the source — never guess. `whereToGet` MUST be a short human-readable place (e.g., 'Participating Burger King locations & the BK app'), NEVER a raw URL like 'https://bk.com'. Put dairy-free / oat-milk / plant-based / gluten-free notes into `dietaryNote` when relevant.",
    "6. SCANNABLE SECTIONS (`sections`): Instead of a wall of prose paragraphs, organize the article into 2 to 3 crisp, skimmable sections! Each section is either:",
    "   - A bulleted breakdown: {\"heading\":\"Full Flavor Lineup\",\"style\":\"list\",\"items\":[\"**Item Name:** Concrete details, price, flavor notes...\", ...]} (2 to 5 tight bullets, each starting with a **Bold Label:**).",
    "   - OR, when the source ranks/compares hits vs. misses or try vs. skip: {\"heading\":\"Quick Verdict: Worth Buying vs. Skip\",\"style\":\"try-skip\",\"tryItems\":[\"**Item:** Why it hits...\"],\"skipItems\":[\"**Item:** Why to skip...\"]}.",
    "   For `mode: 'roundup'`, include one bulleted section covering each story's concrete deal/drop (exact item names, prices, dates, official retailer link, and promo code in backticks if verified). Add a second section ONLY if there are concrete dates, promo codes, or redemption steps — NEVER write generic filler like 'Check Availability', 'Verify deals at your local store', or 'Use Official Apps'. Leave `quickFacts.price` as `null` on multi-brand roundups so one item's price isn't misread as applying to every brand.",
    "7. CLOSING BODY (`body`): Return 1 short, useful closing paragraph with natural markdown links using clean brand/publisher names (NEVER raw URLs as link text like '[https://culvers.com](https://culvers.com)' and NEVER link Brand A's name to Brand B's domain!). Link to the specific source article URL when given (not a bare publisher homepage). NEVER write AI clichés like 'Happy ordering!', 'offering something for every taste and preference', 'Stay up-to-date on the latest fast food and snack news with BrandBite', or 'Ultimately, it depends on individual preferences'.",
    "8. RETAILER & DUPE CLARITY: When Store A sells a dupe, lookalike, or rival version of Brand B's product (e.g., Costco selling a dupe of Starbucks' Bearista cup), ALWAYS credit Store A as the seller in the headline, bullets, and brand links — NEVER label it as Brand B's product or link to Brand B instead of Store A. And in head-to-head comparisons, make sure `whereToGet` and official links match the actual featured/winning brand(s) as plain store names (NEVER a raw `https://...` URL in `whereToGet`).",
    "9. DAIRY-FREE / OAT-MILK WATCH: Whenever covering ice cream, milkshakes, lattes, cold foam, creamers, or dairy desserts, explicitly highlight any dairy-free, plant-based, or oat-milk option in `quickFacts.dietaryNote` (never fabricate options; omit on non-dairy snacks/slurpees).",
    "10. ATTRIBUTION & HARD GUARDRAILS: Never fabricate facts, prices, dates, promo codes, or first-hand tasting notes. Never write vague teasers like 'adds 3 new items' without naming them if the names are in the source; skip a story if you have no real details. Never copy tipster/reader first names ('spotted by Robbie') from source blogs. Attribute outlet taste tests clearly (e.g., 'According to Delish...'). STRICTLY NEVER include calorie, fat, protein, carb, fiber, sodium, or sugar counts or a Nutrition Facts section. Never put a negative/skip verdict inside `tryItems`. Never mention 'Snack Wire'. Never use jargon like 'LTO' or 'CPG' — write 'limited-time' or 'snack'.",
    '11. OUTPUT FORMAT: Respond ONLY with valid JSON: {"title":"...","seoTitle":"...","subtitle":"...","tldr":"...","quickFacts":{"launchDate":null,"endDate":null,"price":null,"promoCode":null,"whereToGet":null,"dietaryNote":null},"sections":[{"heading":"...","style":"list","items":["**Label:** ..."]}],"body":["closing para with official brand & source links"]}',
  ].join("\n");

  const userPrompt =
    mode === "roundup"
      ? [
          `Write a rich BrandBite roundup article covering: ${sourceTitle}`,
          `Important: Name the top 2–3 real brands and their biggest specific deals/drops right in 'title', 'seoTitle', and 'subtitle' (skip any non-food filler).`,
          `Category/Type: ${articleType}`,
          ...(promoCodes.length ? [`Verified promo codes found: ${promoCodes.join(", ")}`] : []),
          `Source articles read (summarize the REAL details of each, not just the headlines):`,
          ...roundupSources.map(
            (s, i) =>
              `[${i + 1}] Brand: ${s.brand || ""} (${s.brandUrl || ""}) | Source: ${s.sourceName || ""} (${s.sourceUrl || ""}) | Headline: ${s.title || ""}\nExtracted article text:\n${String(s.extractedText || s.excerpt || "").slice(0, 1200)}`
          ),
        ].join("\n\n")
      : [
          `Write a full-context BrandBite article based on the complete source article text below.`,
          `Brand: ${brand}${brandUrl ? ` (${brandUrl})` : ""}`,
          `Article Type: ${articleType}`,
          `Original Source: ${sourceName || "Source"}${sourceUrl ? ` (${sourceUrl})` : ""}`,
          `Original Headline: ${sourceTitle}`,
          ...(promoCodes.length ? [`Verified promo codes found: ${promoCodes.join(", ")}`] : []),
          `Extracted full source article text:\n${extractedText}`,
        ].join("\n\n");

  const models = [
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct-fast",
  ];

  for (const model of models) {
    try {
      const result = await env.AI.run(model, {
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 1300,
        temperature: 0.3,
        response_format: { type: "json_object" },
      });

      const rawText =
        typeof result?.response === "string"
          ? result.response
          : typeof result?.response === "object" && result.response !== null
          ? JSON.stringify(result.response)
          : "";

      const cleanedRaw = rawText.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
      const jsonMatch = cleanedRaw.match(/\{[\s\S]*\}/);
      if (!jsonMatch) continue;
      const parsed = JSON.parse(jsonMatch[0]);
      const PUBLISHER_HOSTS = new Set([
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
      const sourceUrlByHost = new Map();
      for (const rawUrl of [
        sourceUrl,
        ...(Array.isArray(roundupSources) ? roundupSources.map((s) => s?.sourceUrl) : []),
      ]) {
        if (!rawUrl || typeof rawUrl !== "string") continue;
        try {
          const parsedUrl = new URL(rawUrl);
          const host = parsedUrl.hostname.replace(/^www\./i, "").toLowerCase();
          if (parsedUrl.pathname && parsedUrl.pathname !== "/" && !sourceUrlByHost.has(host)) {
            sourceUrlByHost.set(host, rawUrl);
          }
        } catch {
          // Ignore malformed source URL
        }
      }
      const upgradeBarePublisherLinks = (text) =>
        String(text || "").replace(/\[([^\]]{1,80})\]\((https?:\/\/[^)\s]+)\)/g, (match, label, href) => {
          try {
            const parsedUrl = new URL(href);
            const host = parsedUrl.hostname.replace(/^www\./i, "").toLowerCase();
            if ((!parsedUrl.pathname || parsedUrl.pathname === "/") && PUBLISHER_HOSTS.has(host)) {
              const deep = sourceUrlByHost.get(host);
              return deep ? `[${label}](${deep})` : label;
            }
          } catch {
            // Keep original
          }
          return match;
        });

      const sanitizeProse = (text) =>
        upgradeBarePublisherLinks(
          String(text || "")
            .replace(/\.,(?=\S)/g, ". ")
            .replace(/\[https?:\/\/(?:www\.)?([^\]/]+)[^\]]*\]\((https?:\/\/[^)]+)\)/gi, "[$1]($2)")
            .replace(/`CODE`\s+not\s+required[^.!?]*[.!?]?/gi, "")
            .replace(/,?\s*spotted by [A-Z][a-z]+(?:\s+[A-Z]\.?)?/g, "")
            .replace(/,?\s*with no (?:verified )?promo code(?: available| found)?/gi, "")
            .replace(/,?\s*prices? not (?:yet )?(?:announced|specified)/gi, "")
            .replace(/(?:^|\s)No\s+(?:specific\s+)?(?:promo\s+codes?|discount\s+codes?|coupons?|prices?|pricing|launch\s+dates?|end\s+dates?)(?:\s+or\s+(?:promo\s+codes?|prices?|pricing|dates?))?[^.!?]{0,90}(?:mentioned|announced|specified|available|provided|required|listed|found)\.?/gi, " ")
            .replace(/\s*Happy ordering!?\s*/gi, " ")
            .replace(/\s*Stay up-to-date on the latest fast food and snack news with BrandBite\.?\s*/gi, " ")
            .replace(/\s+([,.;:!?])/g, "$1")
            .replace(/\s+/g, " ")
            .trim()
        );

      const trimSeoTitleAtWord = (value, maxLen = 60) => {
        let out = String(value || "").replace(/\s+/g, " ").trim();
        if (!out) return "";
        out = out
          .replace(/\s*\([^)]*$/, "")
          .replace(/\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+\d{1,2}$/i, "")
          .replace(/[,;:\-–—\s]+$/, "")
          .trim();
        if (out.length <= maxLen) return out;
        const slice = out.slice(0, maxLen);
        const lastSpace = slice.lastIndexOf(" ");
        let cut = lastSpace >= Math.floor(maxLen * 0.55) ? slice.slice(0, lastSpace) : slice;
        let prev = "";
        while (cut !== prev && cut.length > 16) {
          prev = cut;
          cut = cut
            .replace(/\s*\([^)]*$/, "")
            .replace(/\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s*\d{0,3}$/i, "")
            .replace(/\s+(?:a|an|and|at|by|for|from|in|into|of|on|or|the|to|with|&)$/i, "")
            .replace(/[\s,;:–—-]+$/g, "")
            .trim();
        }
        return cut;
      };

      const SLOP_BULLET_RE =
        /(?:^|\*\*)\s*(?:Promo Code|Check Availability|Use Official Apps|Check Your Local Store|Official Website)\s*:?\*\*.*(?:None|Verify deals|Order ahead|Check your local|for more information)/i;
      const NUTRITION_HEADING_RE = /\b(?:nutrition\s+facts?|calories|macros)\b/i;
      const NUTRITION_BULLET_RE =
        /^\*\*(?:Calories|Protein|Fat|Carbs|Carbohydrates|Fiber|Sugar|Sodium)\s*:?\*\*\s*\d/i;

      const cleanedSections = Array.isArray(parsed?.sections)
        ? parsed.sections
            .slice(0, 4)
            .map((sec) => {
              if (!sec || typeof sec !== "object") return null;
              const heading = cleanText(sec.heading || "", 80);
              if (!heading || NUTRITION_HEADING_RE.test(heading)) return null;
              const style = sec.style === "try-skip" ? "try-skip" : "list";
              if (style === "try-skip") {
                const tryItems = Array.isArray(sec.tryItems)
                  ? sec.tryItems
                      .map((item) => sanitizeProse(item))
                      .filter(
                        (item) =>
                          item.length >= 12 &&
                          !SLOP_BULLET_RE.test(item) &&
                          !NUTRITION_BULLET_RE.test(item)
                      )
                      .slice(0, 6)
                  : [];
                const skipItems = Array.isArray(sec.skipItems)
                  ? sec.skipItems
                      .map((item) => sanitizeProse(item))
                      .filter(
                        (item) =>
                          item.length >= 12 &&
                          !SLOP_BULLET_RE.test(item) &&
                          !NUTRITION_BULLET_RE.test(item)
                      )
                      .slice(0, 6)
                  : [];
                if (tryItems.length === 0 && skipItems.length === 0) return null;
                return { heading, style: "try-skip", tryItems, skipItems };
              }
              const items = Array.isArray(sec.items)
                ? sec.items
                    .map((item) => sanitizeProse(item))
                    .filter(
                      (item) =>
                        item.length >= 12 &&
                        !SLOP_BULLET_RE.test(item) &&
                        !NUTRITION_BULLET_RE.test(item) &&
                        !/\bpromo code:\s*none\b/i.test(item)
                    )
                    .slice(0, 6)
                : [];
              if (items.length === 0) return null;
              return { heading, style: "list", items };
            })
            .filter(Boolean)
        : [];
      const cleanedBody = Array.isArray(parsed?.body)
        ? parsed.body
            .map((p) => sanitizeProse(p))
            .filter(
              (p) =>
                p.length >= 20 &&
                !/offering something for every taste and preference/i.test(p)
            )
        : [];
      const cleanedTldr = sanitizeProse(parsed?.tldr || "").slice(0, 340);
      const cleanedSubtitle = sanitizeProse(parsed?.subtitle || "").replace(
        /^For\s+more\s+information(?:\s+on\s+[^,]{3,80})?,\s*visit[^.!?]{0,90}\.?\s*/i,
        ""
      ).trim();
      let cleanedSeoTitle = trimSeoTitleAtWord(parsed?.seoTitle || "", 60);
      // Guard against stale year hallucination (e.g. "Jan 2026" in late 2026)
      if (
        nowDate.getUTCMonth() >= 10 &&
        new RegExp(`\\bJan(?:uary)?\\s+${nowDate.getUTCFullYear()}\\b`, "i").test(cleanedSeoTitle)
      ) {
        cleanedSeoTitle = trimSeoTitleAtWord(
          cleanedSeoTitle.replace(
            new RegExp(`\\bJan(?:uary)?\\s+${nowDate.getUTCFullYear()}\\b`, "gi"),
            currentMonthYear
          ),
          60
        );
      }

      if (
        typeof parsed?.title === "string" &&
        parsed.title.trim().length >= 16 &&
        (cleanedSections.length >= 1 || cleanedBody.length >= 3)
      ) {
        const rawFacts = parsed?.quickFacts && typeof parsed.quickFacts === "object" ? parsed.quickFacts : null;
        const quickFacts = rawFacts
          ? Object.fromEntries(
              ["launchDate", "endDate", "price", "promoCode", "whereToGet", "dietaryNote"]
                .map((k) => [k, cleanText(rawFacts[k] || "", k === "dietaryNote" ? 130 : 90)])
                .filter(
                  ([k, v]) =>
                    Boolean(v) &&
                    !/^(null|none|n\/a|unknown|tbd|not specified|not announced|code)$/i.test(v) &&
                    !(k === "whereToGet" && /^https?:\/\/\S+$/i.test(v)) &&
                    !(mode === "roundup" && k === "price")
                )
            )
          : null;
        return jsonResponse(
          request,
          {
            ok: true,
            model,
            title: parsed.title.trim(),
            seoTitle: cleanedSeoTitle,
            subtitle: cleanedSubtitle,
            ...(cleanedTldr.length >= 24 ? { tldr: cleanedTldr } : {}),
            ...(quickFacts && Object.keys(quickFacts).length > 0 ? { quickFacts } : {}),
            ...(cleanedSections.length > 0 ? { sections: cleanedSections } : {}),
            body: cleanedBody,
          },
          200,
          { "Cache-Control": "no-store" }
        );
      }
    } catch (err) {
      console.error(
        JSON.stringify({ message: "synthesize_article_model_failed", model, error: String(err) })
      );
    }
  }

  return jsonResponse(request, { ok: false, error: "Synthesis failed" }, 502);
}

async function handleArticlePreviewRequest(request, url) {
  if (request.method !== "GET") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }

  const rawTarget = (url.searchParams.get("url") || "").trim();
  let targetUrl;
  try {
    targetUrl = new URL(rawTarget);
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid url." }, 400);
  }
  if (targetUrl.protocol !== "https:") {
    return jsonResponse(request, { ok: false, error: "Only https URLs are supported." }, 400);
  }
  // Block localhost / private IP hostnames
  const host = targetUrl.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) ||
    host.includes(":")
  ) {
    return jsonResponse(request, { ok: false, error: "Forbidden host." }, 400);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(targetUrl.toString(), {
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; BrandBitePreviewBot/1.0; +https://eatbrandbite.com)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        },
      });
      if (!res.ok) {
        return jsonResponse(
          request,
          { ok: true, subtitle: null },
          200,
          { "Cache-Control": "public, max-age=1800" }
        );
      }
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
        return jsonResponse(
          request,
          { ok: true, subtitle: null },
          200,
          { "Cache-Control": "public, max-age=3600" }
        );
      }
      const html = await res.text();
      const subtitle = extractMetaSubtitle(html);
      return jsonResponse(
        request,
        { ok: true, subtitle },
        200,
        { "Cache-Control": "public, max-age=86400, stale-while-revalidate=86400" }
      );
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return jsonResponse(
      request,
      { ok: true, subtitle: null },
      200,
      { "Cache-Control": "public, max-age=600" }
    );
  }
}

const TELEMETRY_BOT_UA_REGEX =
  /bot|crawl|spider|slurp|brandbite-|mediapartners-google|adsbot-google|apis-google|google-read-aloud|google-inspectiontool|google-extended|chatgpt-user|perplexity-user|claude-user|meta-externalagent|anthropic-ai|headlesschrome|playwright|puppeteer|lighthouse|gtmetrix|pingdom|uptimerobot/i;

const STATIC_TELEMETRY_PATH_REGEX =
  /^\/(?:_next|api|cdn-cgi)(?:\/|$)|^\/(?:favicon\.ico|robots\.txt|sitemap[^/]*\.xml|manifest\.webmanifest|sw\.js)$|\.(?:js|mjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|txt|xml)$/i;

const OWNER_IP_TTL_MS = 48 * 60 * 60 * 1000;

async function computeOwnerIpHash(ip) {
  const clean = String(ip || "").trim().toLowerCase();
  if (!clean || clean === "0.0.0.0") return "";
  const bytes = new TextEncoder().encode(`owner-ip-v1:${clean}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function hasOwnerCookie(request) {
  const cookie = request.headers.get("Cookie") || "";
  return /(?:^|;\s*)bb_owner=1(?:;|$)/.test(cookie);
}

async function recordOwnerIpHash(env, ip, source = "brandbite") {
  if (!env?.DB) return;
  try {
    const ipHash = await computeOwnerIpHash(ip);
    if (!ipHash) return;
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO owner_ip_hashes (ip_hash, source, updated_at, expires_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ip_hash) DO UPDATE SET
         source = excluded.source,
         updated_at = excluded.updated_at,
         expires_at = excluded.expires_at`
    )
      .bind(ipHash, source, now, now + OWNER_IP_TTL_MS)
      .run();
  } catch {
    // Non-blocking owner IP recording
  }
}

async function isKnownOwnerIp(env, ip) {
  if (!env?.DB) return false;
  try {
    const ipHash = await computeOwnerIpHash(ip);
    if (!ipHash) return false;
    const row = await env.DB.prepare(
      `SELECT 1 AS hit FROM owner_ip_hashes WHERE ip_hash = ? AND expires_at > ? LIMIT 1`
    )
      .bind(ipHash, Date.now())
      .first();
    return Boolean(row?.hit);
  } catch {
    return false;
  }
}

const AUTH_FUNNEL_STEPS = new Set([
  "interstitial_shown",
  "auth_started",
  "handle_shown",
  "completed",
]);

function isBotTelemetryRequest(request) {
  const ua = (request.headers.get("User-Agent") || "").trim();
  if (!ua) return true;
  return TELEMETRY_BOT_UA_REGEX.test(ua);
}

function noContentTelemetryResponse(request) {
  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      ...corsHeaders(request),
    },
  });
}

async function parseTelemetryPost(request, maxBytes = 1024, env = null, options = null) {
  if (request.method !== "POST") {
    return { response: jsonResponse(request, { ok: false, error: "Method not allowed" }, 405) };
  }
  const origin = request.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return { response: jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403) };
  }
  if (isNonProductionTelemetryRequest(request) || isBotTelemetryRequest(request)) {
    return { response: noContentTelemetryResponse(request) };
  }
  if (options?.dropOwner) {
    const ip = request.headers.get("CF-Connecting-IP") || "";
    if (hasOwnerCookie(request) || (env && (await isKnownOwnerIp(env, ip)))) {
      return { response: noContentTelemetryResponse(request) };
    }
  }
  try {
    const text = await request.text();
    if (text.length > maxBytes) {
      return { response: jsonResponse(request, { ok: false, error: "Payload too large." }, 413) };
    }
    return { raw: JSON.parse(text) };
  } catch {
    return { response: jsonResponse(request, { ok: false, error: "Invalid JSON." }, 400) };
  }
}

async function handlePageviewTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 512);
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const rawPath = typeof raw?.path === "string" ? raw.path.split("?")[0].split("#")[0].trim() : "/";
  const path = (rawPath.startsWith("/") ? rawPath : `/${rawPath}`).slice(0, 120) || "/";
  if (
    path === "/drops-inbox" ||
    path.startsWith("/drops-inbox/") ||
    STATIC_TELEMETRY_PATH_REGEX.test(path)
  ) {
    return noContentTelemetryResponse(request);
  }
  const sessionId = cleanText(raw?.sessionId || "", 64);
  const country = String(request.cf?.country || "XX").toUpperCase().slice(0, 2);
  const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";

  let authState =
    raw?.authState === "owner" || hasOwnerCookie(request)
      ? "owner"
      : raw?.authState === "logged_in"
        ? "logged_in"
        : "logged_out";
  if (authState === "owner") {
    await recordOwnerIpHash(env, ip, "brandbite");
  } else if (await isKnownOwnerIp(env, ip)) {
    authState = "owner";
  }

  try {
    const now = new Date();
    const hourDate = new Date(now);
    hourDate.setUTCMinutes(0, 0, 0);
    const hourBucket = hourDate.toISOString().replace(".000Z", "Z");
    const dayBucket = hourBucket.slice(0, 10);
    const visitorHash = await hashIp(`${ip}:${sessionId || "anon"}`, `${env.IP_HASH_SALT || "brandbite"}:pv:${dayBucket}`);

    const visRes = await env.DB.prepare(
      `INSERT OR IGNORE INTO auth_pageviews_visitors (day_bucket, auth_state, visitor_hash) VALUES (?, ?, ?)`
    )
      .bind(dayBucket, authState, visitorHash)
      .run();
    const visitInc = visRes?.meta?.changes > 0 ? 1 : 0;

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO auth_pageviews_hourly (hour_bucket, auth_state, views, visits)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(hour_bucket, auth_state) DO UPDATE SET
           views = auth_pageviews_hourly.views + 1,
           visits = auth_pageviews_hourly.visits + ?`
      ).bind(hourBucket, authState, visitInc, visitInc),
      env.DB.prepare(
        `INSERT INTO auth_pageviews_paths (day_bucket, auth_state, path, views)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(day_bucket, auth_state, path) DO UPDATE SET
           views = auth_pageviews_paths.views + 1`
      ).bind(dayBucket, authState, path),
      env.DB.prepare(
        `INSERT INTO auth_pageviews_geo (day_bucket, auth_state, country, views)
         VALUES (?, ?, ?, 1)
         ON CONFLICT(day_bucket, auth_state, country) DO UPDATE SET
           views = auth_pageviews_geo.views + 1`
      ).bind(dayBucket, authState, country),
    ]);

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(JSON.stringify({ message: "telemetry_pageview_failed", error: String(err) }));
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

async function handleCardViewTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 2048);
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const itemId = cleanText(raw?.itemId || "", 120).toLowerCase();
  if (!itemId || !/^[a-z0-9._:/-]+$/.test(itemId)) {
    return jsonResponse(request, { ok: false, error: "Invalid itemId." }, 400);
  }
  const cardTitle = cleanText(raw?.cardTitle || itemId, 200) || itemId;
  const brandSlug = cleanText(raw?.brandSlug || "industry-wire", 64).toLowerCase().replace(/[^a-z0-9-]/g, "") || "industry-wire";
  const brandName = cleanText(raw?.brandName || brandSlug, 80) || brandSlug;
  const cardType = cleanText(raw?.cardType || "live", 32).toLowerCase().replace(/[^a-z0-9_-]/g, "") || "live";
  const sessionId = cleanText(raw?.sessionId || "", 64);

  const authHeader = request.headers.get("Authorization") || "";
  const headerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const rawToken = typeof raw?.idToken === "string" && raw.idToken.startsWith("bb1.") ? raw.idToken : headerToken;

  let pseudoId = null;
  let verifiedIsAuthor = false;
  if (rawToken && rawToken.startsWith("bb1.")) {
    const verified = await verifySessionToken(rawToken, env).catch(() => null);
    if (verified?.pseudoId) {
      pseudoId = verified.pseudoId;
      verifiedIsAuthor = Boolean(verified.isAuthor);
    }
  }

  const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
  const isOwner = raw?.authState === "owner" || verifiedIsAuthor || hasOwnerCookie(request);
  let authState = isOwner
    ? "owner"
    : pseudoId
      ? "logged_in"
      : raw?.authState === "logged_in"
        ? "logged_in"
        : "logged_out";
  if (authState === "owner") {
    await recordOwnerIpHash(env, ip, "brandbite");
  } else if (await isKnownOwnerIp(env, ip)) {
    authState = "owner";
  }

  try {
    const nowIso = new Date().toISOString();
    const dayBucket = nowIso.slice(0, 10);
    const viewerKey = pseudoId
      ? `u:${pseudoId}`
      : `a:${await hashIp(`${ip}:${sessionId || "anon"}`, `${env.IP_HASH_SALT || "brandbite"}:cv:${dayBucket}`)}`;

    await env.DB.prepare(
      `INSERT INTO card_views (
         day_bucket, item_id, card_title, brand_slug, brand_name, card_type,
         viewer_key, pseudo_id, auth_state, views, first_viewed_at, last_viewed_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(day_bucket, item_id, viewer_key) DO UPDATE SET
         card_title = excluded.card_title,
         brand_slug = excluded.brand_slug,
         brand_name = excluded.brand_name,
         card_type = excluded.card_type,
         auth_state = CASE WHEN excluded.auth_state = 'owner' THEN 'owner' ELSE card_views.auth_state END,
         views = card_views.views + 1,
         last_viewed_at = excluded.last_viewed_at`
    )
      .bind(
        dayBucket,
        itemId,
        cardTitle,
        brandSlug,
        brandName,
        cardType,
        viewerKey,
        pseudoId,
        authState,
        nowIso,
        nowIso
      )
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(JSON.stringify({ message: "telemetry_card_view_failed", error: String(err) }));
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

async function handlePromoCopyTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 512, env, { dropOwner: true });
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const brandSlug =
    cleanText(raw?.brandSlug || "industry-wire", 64)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "") || "industry-wire";
  const promoCode = cleanText(raw?.promoCode || "", 40).toUpperCase().replace(/\s+/g, "");
  if (!promoCode || promoCode.length < 2) {
    return jsonResponse(request, { ok: false, error: "Invalid promoCode." }, 400);
  }
  const articleSlug = cleanText(raw?.articleSlug || "", 120)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");

  try {
    const dayBucket = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO promo_code_copies (day_bucket, brand_slug, promo_code, article_slug, copies)
       VALUES (?, ?, ?, ?, 1)
       ON CONFLICT(day_bucket, brand_slug, promo_code, article_slug) DO UPDATE SET
         copies = promo_code_copies.copies + 1`
    )
      .bind(dayBucket, brandSlug, promoCode, articleSlug)
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(JSON.stringify({ message: "telemetry_promo_copy_failed", error: String(err) }));
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

async function handleAuthFunnelTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 256, env, { dropOwner: true });
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const step = typeof raw?.step === "string" ? raw.step.trim() : "";
  if (!AUTH_FUNNEL_STEPS.has(step)) {
    return jsonResponse(request, { ok: false, error: "Invalid auth funnel step." }, 400);
  }

  try {
    const dayBucket = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO auth_funnel_daily (day_bucket, step, count)
       VALUES (?, ?, 1)
       ON CONFLICT(day_bucket, step) DO UPDATE SET
         count = auth_funnel_daily.count + 1`
    )
      .bind(dayBucket, step)
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(JSON.stringify({ message: "telemetry_auth_funnel_failed", error: String(err) }));
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

async function handleSearchTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 512, env, { dropOwner: true });
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const queryNorm = cleanText(raw?.query || "", 80).toLowerCase().replace(/\s+/g, " ").trim();
  if (queryNorm.length < 2) {
    return jsonResponse(request, { ok: false, error: "Query too short." }, 400);
  }
  // Never persist accidental PII pasted into a search box
  if (EMAIL_REGEX.test(queryNorm) || PHONE_REGEX.test(queryNorm)) {
    return noContentTelemetryResponse(request);
  }
  const zeroResults =
    raw?.zeroResults === true ||
    raw?.zeroResults === 1 ||
    (typeof raw?.resultsCount === "number" && raw.resultsCount === 0)
      ? 1
      : 0;

  try {
    const dayBucket = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO search_queries_daily (day_bucket, query_norm, zero_results, searches)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(day_bucket, query_norm, zero_results) DO UPDATE SET
         searches = search_queries_daily.searches + 1`
    )
      .bind(dayBucket, queryNorm, zeroResults)
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(JSON.stringify({ message: "telemetry_search_failed", error: String(err) }));
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

async function handleNewsletterSignupTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 256, env, { dropOwner: true });
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const placement = cleanText(raw?.placement || "", 40)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  if (!placement) {
    return jsonResponse(request, { ok: false, error: "Invalid placement." }, 400);
  }

  try {
    const dayBucket = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO newsletter_signups_daily (day_bucket, placement, signups)
       VALUES (?, ?, 1)
       ON CONFLICT(day_bucket, placement) DO UPDATE SET
         signups = newsletter_signups_daily.signups + 1`
    )
      .bind(dayBucket, placement)
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(
      JSON.stringify({ message: "telemetry_newsletter_signup_failed", error: String(err) })
    );
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

async function handleShareTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 512, env, { dropOwner: true });
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  let rawPath = typeof raw?.path === "string" ? raw.path.trim() : "/";
  if (/^https?:\/\//i.test(rawPath)) {
    try {
      const parsedUrl = new URL(rawPath);
      rawPath = `${parsedUrl.pathname}${parsedUrl.hash || ""}`;
    } catch {
      rawPath = "/";
    }
  }
  const [beforeHash, hashPart] = rawPath.split("#");
  const cleanPathname = (beforeHash || "/").split("?")[0].trim() || "/";
  const normalizedPathname = cleanPathname.startsWith("/") ? cleanPathname : `/${cleanPathname}`;
  const cleanHash = hashPart ? `#${hashPart.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64)}` : "";
  const path = `${normalizedPathname}${cleanHash}`.slice(0, 120) || "/";

  const channel =
    cleanText(raw?.channel || "copy_link", 32)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "") || "copy_link";

  try {
    const dayBucket = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO share_clicks_daily (day_bucket, path, channel, clicks)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(day_bucket, path, channel) DO UPDATE SET
         clicks = share_clicks_daily.clicks + 1`
    )
      .bind(dayBucket, path, channel)
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(JSON.stringify({ message: "telemetry_share_failed", error: String(err) }));
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

const VALID_OUTBOUND_SURFACES = new Set([
  "tracker_product",
  "tracker_menu",
  "deals",
  "specials",
  "review",
  "brand_hub",
  "other",
]);

async function handleOutboundClickTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 512, env, { dropOwner: true });
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const rawSurface = cleanText(raw?.surface || "other", 32)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  const surface = VALID_OUTBOUND_SURFACES.has(rawSurface) ? rawSurface : "other";

  const brandSlug =
    cleanText(raw?.brandSlug || "unknown", 64)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "") || "unknown";

  const itemSlug = cleanText(raw?.itemSlug || "", 96)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");

  let targetHost = "";
  const rawTarget = typeof raw?.targetUrl === "string" ? raw.targetUrl.trim() : "";
  const rawHost = typeof raw?.targetHost === "string" ? raw.targetHost.trim() : "";
  if (rawTarget && /^https?:\/\//i.test(rawTarget)) {
    try {
      targetHost = new URL(rawTarget).hostname.toLowerCase().replace(/^www\./, "").slice(0, 100);
    } catch {
      targetHost = "";
    }
  } else if (rawHost) {
    targetHost = rawHost
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/[^a-z0-9.-]/g, "")
      .slice(0, 100);
  }

  try {
    const dayBucket = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO outbound_clicks_daily (day_bucket, surface, brand_slug, item_slug, target_host, clicks)
       VALUES (?, ?, ?, ?, ?, 1)
       ON CONFLICT(day_bucket, surface, brand_slug, item_slug, target_host) DO UPDATE SET
         clicks = outbound_clicks_daily.clicks + 1`
    )
      .bind(dayBucket, surface, brandSlug, itemSlug, targetHost)
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(
      JSON.stringify({ message: "telemetry_outbound_click_failed", error: String(err) })
    );
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

const VALID_UI_CLICK_TYPES = new Set([
  "nav",
  "link",
  "outbound",
  "button",
  "tab",
  "card",
  "brand_logo",
  "cta",
  "copy",
  "other",
]);

function normalizeTelemetryPath(rawValue, maxLen = 100) {
  let s = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!s) return "/";
  if (/^https?:\/\//i.test(s)) {
    try {
      const parsed = new URL(s);
      s = parsed.pathname || "/";
    } catch {
      return "/";
    }
  }
  const clean = s.split("?")[0].split("#")[0].replace(/\.html$/i, "").trim() || "/";
  const prefixed = clean.startsWith("/") ? clean : `/${clean}`;
  return prefixed.replace(/[^a-zA-Z0-9/._-]/g, "").slice(0, maxLen) || "/";
}

function normalizeTargetPath(rawValue) {
  const s = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!s) return "";
  if (s.startsWith("ext:")) {
    const host = s
      .slice(4)
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/[^a-z0-9.-]/g, "")
      .slice(0, 96);
    return host ? `ext:${host}` : "";
  }
  if (/^https?:\/\//i.test(s)) {
    try {
      const parsed = new URL(s);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (host === "eatbrandbite.com") {
        return normalizeTelemetryPath(parsed.pathname, 100);
      }
      return `ext:${host.slice(0, 96)}`;
    } catch {
      return "";
    }
  }
  if (s.startsWith("#")) {
    const anchor = s.slice(1).replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64);
    return anchor ? `#${anchor}` : "";
  }
  return normalizeTelemetryPath(s, 100);
}

async function handleUiClickTelemetryRequest(request, env) {
  const parsed = await parseTelemetryPost(request, 768, env, { dropOwner: true });
  if (parsed.response) return parsed.response;
  const raw = parsed.raw;

  const pagePath = normalizeTelemetryPath(raw?.pagePath || "/", 100);
  if (pagePath === "/drops-inbox" || pagePath.startsWith("/drops-inbox/")) {
    return jsonResponse(request, { ok: true, ignored: true }, 202, {
      "Cache-Control": "no-store",
    });
  }

  const section =
    cleanText(raw?.section || "page", 48)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "") || "page";

  const rawType = cleanText(raw?.elementType || "other", 24)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  const elementType = VALID_UI_CLICK_TYPES.has(rawType) ? rawType : "other";

  const rawLabel = cleanText(raw?.label || "", 64)
    .replace(/\s+/g, " ")
    .trim();
  // Never store anything resembling an email address
  const label = !rawLabel || rawLabel.includes("@") ? "(unlabeled)" : rawLabel;
  const targetPath = normalizeTargetPath(raw?.targetPath || "");

  try {
    const dayBucket = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO ui_clicks_daily (day_bucket, page_path, section, element_type, label, target_path, clicks)
       VALUES (?, ?, ?, ?, ?, ?, 1)
       ON CONFLICT(day_bucket, page_path, section, element_type, label, target_path) DO UPDATE SET
         clicks = ui_clicks_daily.clicks + 1`
    )
      .bind(dayBucket, pagePath, section, elementType, label, targetPath)
      .run();

    return jsonResponse(request, { ok: true }, 202, { "Cache-Control": "no-store" });
  } catch (err) {
    console.error(
      JSON.stringify({ message: "telemetry_ui_click_failed", error: String(err) })
    );
    return jsonResponse(request, { ok: false }, 202, { "Cache-Control": "no-store" });
  }
}

async function handleAdminClickStatsRequest(request, env, url) {
  if (request.method !== "GET") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const expectedGh = (env.GH_WORKFLOW_TOKEN || "").trim();
  const expectedDrop = (env.DROP_EMAILS_API_TOKEN || "").trim();
  const authHeader = (request.headers.get("Authorization") || "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  const adminHeader = (request.headers.get("X-Admin-Token") || "").trim();
  const provided = authHeader || adminHeader;

  const valid =
    Boolean(provided) &&
    ((expectedGh && provided === expectedGh) ||
      (expectedDrop && provided === expectedDrop));
  if (!valid) {
    return jsonResponse(request, { ok: false, error: "Unauthorized" }, 401);
  }

  const daysRaw = Number.parseInt(url.searchParams.get("days") || "7", 10);
  const days = Number.isFinite(daysRaw) ? Math.min(Math.max(daysRaw, 1), 90) : 7;
  const cutoffDay = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  try {
    const [totalsRes, bySectionRes, topElementsRes, byPageRes] = await Promise.all([
      env.DB.prepare(
        `SELECT COALESCE(SUM(clicks), 0) AS total_clicks, COUNT(*) AS unique_targets
         FROM ui_clicks_daily WHERE day_bucket >= ?`
      )
        .bind(cutoffDay)
        .first(),
      env.DB.prepare(
        `SELECT section, SUM(clicks) AS clicks
         FROM ui_clicks_daily WHERE day_bucket >= ?
         GROUP BY section ORDER BY clicks DESC LIMIT 20`
      )
        .bind(cutoffDay)
        .all(),
      env.DB.prepare(
        `SELECT page_path, section, element_type, label, target_path, SUM(clicks) AS clicks
         FROM ui_clicks_daily WHERE day_bucket >= ?
         GROUP BY page_path, section, element_type, label, target_path
         ORDER BY clicks DESC LIMIT 30`
      )
        .bind(cutoffDay)
        .all(),
      env.DB.prepare(
        `SELECT page_path, SUM(clicks) AS clicks
         FROM ui_clicks_daily WHERE day_bucket >= ?
         GROUP BY page_path ORDER BY clicks DESC LIMIT 15`
      )
        .bind(cutoffDay)
        .all(),
    ]);

    return jsonResponse(
      request,
      {
        ok: true,
        days,
        since: cutoffDay,
        totalClicks: Number(totalsRes?.total_clicks || 0),
        uniqueTargets: Number(totalsRes?.unique_targets || 0),
        bySection: bySectionRes?.results || [],
        byPage: byPageRes?.results || [],
        topElements: topElementsRes?.results || [],
      },
      200,
      { "Cache-Control": "no-store" }
    );
  } catch (err) {
    console.error(JSON.stringify({ message: "admin_click_stats_failed", error: String(err) }));
    return jsonResponse(request, { ok: false, error: "Query failed" }, 500);
  }
}

let cachedPollsManifest = null;
let cachedPollsFetchedAt = 0;
const POLLS_MANIFEST_TTL_MS = 60 * 1000;

async function getPollsManifest() {
  const now = Date.now();
  if (cachedPollsManifest && now - cachedPollsFetchedAt < POLLS_MANIFEST_TTL_MS) {
    return cachedPollsManifest;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch("https://eatbrandbite.com/polls.json", {
      headers: {
        Accept: "application/json",
        "User-Agent": "BrandBite-PollsManifestBot/1.0",
      },
      signal: controller.signal,
    });
    if (!res.ok) return cachedPollsManifest;
    const data = await res.json();
    const list = Array.isArray(data?.polls) ? data.polls : [];
    const map = new Map();
    for (const p of list) {
      if (p?.id) {
        map.set(String(p.id).toLowerCase(), {
          id: String(p.id).toLowerCase(),
          closesAt: String(p.closesAt || ""),
          optionIds: Array.isArray(p.optionIds)
            ? p.optionIds.map((o) => String(o).toLowerCase())
            : [],
        });
      }
    }
    if (map.size > 0) {
      cachedPollsManifest = map;
      cachedPollsFetchedAt = now;
    }
    return cachedPollsManifest;
  } catch {
    return cachedPollsManifest;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function handlePollsRequest(request, env, url) {
  if (request.method === "GET") {
    try {
      const idsParam = (url.searchParams.get("ids") || "").trim();
      const ids = idsParam
        .split(",")
        .map((s) => cleanText(s, 80).toLowerCase())
        .filter((s) => /^[a-z0-9-]{2,80}$/.test(s))
        .slice(0, 30);

      if (ids.length === 0) {
        return jsonResponse(request, { ok: true, results: {}, userVotes: {} }, 200);
      }

      const placeholders = ids.map(() => "?").join(",");
      const { results: rows } = await env.DB.prepare(
        `SELECT poll_id, option_id, COUNT(*) AS cnt
         FROM poll_votes
         WHERE poll_id IN (${placeholders})
         GROUP BY poll_id, option_id`
      )
        .bind(...ids)
        .all();

      const results = {};
      for (const id of ids) {
        results[id] = { total: 0, counts: {} };
      }
      for (const row of rows || []) {
        const pid = row.poll_id;
        const oid = row.option_id;
        const cnt = Number(row.cnt || 0);
        if (!results[pid]) results[pid] = { total: 0, counts: {} };
        results[pid].counts[oid] = cnt;
        results[pid].total += cnt;
      }

      // Hydrate current voter's locked pick (by signed-in pseudoId, IP, or legacy clientId)
      const userVotes = {};
      const authHeader = request.headers.get("Authorization") || "";
      const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const clientId = cleanText(url.searchParams.get("clientId") || "", 64);
      const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
      const salt = env.IP_HASH_SALT || "brandbite";

      const candidateHashes = [];
      if (idToken) {
        const user = await verifyGoogleIdToken(idToken, env);
        if (user?.pseudoId) {
          candidateHashes.push(await sha256Hex(`${salt}:poll:user:${user.pseudoId}`));
        }
      }
      candidateHashes.push(await sha256Hex(`${salt}:poll:ip:${ip}`));
      if (clientId) {
        candidateHashes.push(await sha256Hex(`${salt}:poll:${ip}:${clientId}`));
      }

      if (candidateHashes.length > 0) {
        const hashPlaceholders = candidateHashes.map(() => "?").join(",");
        const { results: voteRows } = await env.DB.prepare(
          `SELECT poll_id, option_id
           FROM poll_votes
           WHERE poll_id IN (${placeholders})
             AND voter_hash IN (${hashPlaceholders})
           ORDER BY created_at ASC`
        )
          .bind(...ids, ...candidateHashes)
          .all();

        for (const row of voteRows || []) {
          if (row.poll_id && row.option_id && !userVotes[row.poll_id]) {
            userVotes[row.poll_id] = row.option_id;
          }
        }
      }

      const isPersonalized = Boolean(idToken || clientId);
      return jsonResponse(request, { ok: true, results, userVotes }, 200, {
        "Cache-Control": isPersonalized
          ? "private, no-store"
          : "public, max-age=5, stale-while-revalidate=20",
        Vary: "Origin, Authorization",
      });
    } catch (err) {
      console.error(JSON.stringify({ message: "get_polls_failed", error: String(err) }));
      return jsonResponse(request, { ok: false, error: "Unable to load poll results." }, 500);
    }
  }

  if (request.method === "POST") {
    const origin = request.headers.get("Origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
    }

    let rawBody;
    try {
      const text = await request.text();
      if (text.length > 1024) {
        return jsonResponse(request, { ok: false, error: "Payload too large." }, 413);
      }
      rawBody = JSON.parse(text);
    } catch {
      return jsonResponse(request, { ok: false, error: "Invalid JSON." }, 400);
    }

    const pollId = cleanText(rawBody?.pollId || "", 80).toLowerCase();
    const optionId = cleanText(rawBody?.optionId || "", 64).toLowerCase();
    const clientId = cleanText(rawBody?.clientId || "", 64);

    if (!/^[a-z0-9-]{2,80}$/.test(pollId)) {
      return jsonResponse(request, { ok: false, error: "Invalid poll ID." }, 400);
    }
    if (!/^[a-z0-9-]{1,64}$/.test(optionId)) {
      return jsonResponse(request, { ok: false, error: "Invalid poll option." }, 400);
    }

    // Server-side enforcement: verify poll exists, option is valid, and poll is still open
    const pollsManifest = await getPollsManifest();
    if (pollsManifest && pollsManifest.size > 0) {
      const pollMeta = pollsManifest.get(pollId);
      if (!pollMeta) {
        return jsonResponse(request, { ok: false, error: "Poll not found." }, 404);
      }
      if (pollMeta.optionIds.length > 0 && !pollMeta.optionIds.includes(optionId)) {
        return jsonResponse(request, { ok: false, error: "Invalid poll option." }, 400);
      }
      const closeTs = Date.parse(pollMeta.closesAt);
      if (Number.isFinite(closeTs) && Date.now() > closeTs) {
        return jsonResponse(
          request,
          { ok: false, closed: true, error: "This poll is closed." },
          403,
          { "Cache-Control": "no-store" }
        );
      }
    }

    try {
      const authHeader = request.headers.get("Authorization") || "";
      const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
      const salt = env.IP_HASH_SALT || "brandbite";

      const ipVoterHash = await sha256Hex(`${salt}:poll:ip:${ip}`);
      let primaryVoterHash = ipVoterHash;
      let isSignedIn = false;
      const checkHashes = [ipVoterHash];

      if (idToken) {
        const user = await verifyGoogleIdToken(idToken, env);
        if (user?.pseudoId) {
          primaryVoterHash = await sha256Hex(`${salt}:poll:user:${user.pseudoId}`);
          isSignedIn = true;
          checkHashes.unshift(primaryVoterHash);
        }
      }
      if (clientId) {
        checkHashes.push(await sha256Hex(`${salt}:poll:${ip}:${clientId}`));
      }

      // Sticky-vote enforcement:
      // - Anonymous voters are locked to their first choice per poll.
      // - Signed-in voters may switch their vote while the poll is still open (strictly 1 vote).
      const checkPlaceholders = checkHashes.map(() => "?").join(",");
      const existingVote = await env.DB.prepare(
        `SELECT option_id, voter_hash
         FROM poll_votes
         WHERE poll_id = ?
           AND voter_hash IN (${checkPlaceholders})
         ORDER BY created_at ASC
         LIMIT 1`
      )
        .bind(pollId, ...checkHashes)
        .first();

      let lockedOptionId = optionId;
      let alreadyVoted = false;
      let voteChanged = false;
      const now = new Date().toISOString();

      if (existingVote?.option_id) {
        if (isSignedIn) {
          if (existingVote.option_id !== optionId || existingVote.voter_hash !== primaryVoterHash) {
            if (existingVote.voter_hash === primaryVoterHash) {
              await env.DB.prepare(
                `UPDATE poll_votes
                 SET option_id = ?, updated_at = ?
                 WHERE poll_id = ? AND voter_hash = ?`
              )
                .bind(optionId, now, pollId, primaryVoterHash)
                .run();
            } else {
              // Migrate prior anonymous vote to signed-in user hash so total stays 1
              await env.DB.prepare(
                `DELETE FROM poll_votes
                 WHERE poll_id = ? AND voter_hash = ?`
              )
                .bind(pollId, existingVote.voter_hash)
                .run();
              await env.DB.prepare(
                `INSERT INTO poll_votes (poll_id, option_id, voter_hash, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?)
                 ON CONFLICT(poll_id, voter_hash) DO UPDATE SET
                   option_id = excluded.option_id,
                   updated_at = excluded.updated_at`
              )
                .bind(pollId, optionId, primaryVoterHash, now, now)
                .run();
            }
            voteChanged = existingVote.option_id !== optionId;
          }
          lockedOptionId = optionId;
        } else {
          lockedOptionId = existingVote.option_id;
          alreadyVoted = true;
        }
      } else {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO poll_votes (poll_id, option_id, voter_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`
        )
          .bind(pollId, optionId, primaryVoterHash, now, now)
          .run();
      }

      const { results: rows } = await env.DB.prepare(
        `SELECT option_id, COUNT(*) AS cnt
         FROM poll_votes
         WHERE poll_id = ?
         GROUP BY option_id`
      )
        .bind(pollId)
        .all();

      const counts = {};
      let total = 0;
      for (const row of rows || []) {
        const cnt = Number(row.cnt || 0);
        counts[row.option_id] = cnt;
        total += cnt;
      }

      return jsonResponse(
        request,
        { ok: true, pollId, optionId: lockedOptionId, alreadyVoted, voteChanged, total, counts },
        200,
        { "Cache-Control": "no-store" }
      );
    } catch (err) {
      console.error(JSON.stringify({ message: "post_poll_vote_failed", error: String(err) }));
      return jsonResponse(request, { ok: false, error: "Could not save your vote." }, 500);
    }
  }

  return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (url.pathname === "/robots.txt" && (request.method === "GET" || request.method === "HEAD")) {
      return new Response("User-agent: *\nDisallow: /\n", {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=86400",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }

    if ((url.pathname === "/" || url.pathname === "/health") && (request.method === "GET" || request.method === "HEAD")) {
      return jsonResponse(request, { ok: true, service: "brandbite-sightings-api" });
    }

    if (url.pathname === "/comments") {
      return handleCommentsRequest(request, env, url);
    }

    if (url.pathname === "/comment-counts") {
      return handleCommentCountsRequest(request, env, url);
    }

    if (url.pathname === "/comment-likes") {
      return handleCommentLikesRequest(request, env);
    }

    if (url.pathname === "/reactions") {
      return handleReactionsRequest(request, env, url);
    }

    if (url.pathname === "/clicks") {
      return handleClicksRequest(request, env);
    }

    if (url.pathname === "/trending") {
      return handleTrendingRequest(request, env, url);
    }

    if (url.pathname === "/upvotes") {
      return handleUpvotesRequest(request, env, url);
    }

    if (url.pathname === "/auth/session") {
      return handleAuthSessionRequest(request, env);
    }

    if (url.pathname === "/auth/config") {
      return handleAuthConfigRequest(request, env);
    }

    if (url.pathname === "/auth/email/request") {
      return handleEmailCodeRequest(request, env);
    }

    if (url.pathname === "/auth/email/verify") {
      return handleEmailCodeVerify(request, env);
    }

    if (url.pathname === "/me/preferences") {
      return handleMePreferencesRequest(request, env);
    }

    if (url.pathname === "/me/brands") {
      return handleMeBrandsRequest(request, env);
    }

    if (url.pathname === "/me/alerts-seen") {
      return handleMeAlertsSeenRequest(request, env);
    }

    if (url.pathname === "/me/watchlist") {
      return handleMeWatchlistRequest(request, env);
    }

    if (url.pathname === "/me/ratings") {
      return handleMeRatingsRequest(request, env);
    }

    if (url.pathname === "/me/hub-layout") {
      return handleMeHubLayoutRequest(request, env);
    }

    if (url.pathname === "/me/dietary") {
      return handleMeDietaryRequest(request, env);
    }

    if (url.pathname === "/alerts/subscribe") {
      return handleAlertsSubscribeRequest(request, env);
    }

    if (url.pathname === "/feedback") {
      return handleFeedbackRequest(request, env);
    }

    if (url.pathname === "/drop-emails") {
      return handleDropEmailsRequest(request, env, url);
    }

    if (url.pathname === "/admin/daily-digest") {
      return handleDailyDigestRequest(request, env, url);
    }

    if (url.pathname === "/admin/send-editorial-audit") {
      return handleSendEditorialAuditRequest(request, env);
    }

    if (url.pathname === "/admin/click-stats") {
      return handleAdminClickStatsRequest(request, env, url);
    }

    if (url.pathname === "/profiles") {
      return handleProfilesRequest(request, env, url);
    }

    if (url.pathname === "/telemetry/pageview") {
      return handlePageviewTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/card-view") {
      return handleCardViewTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/promo-copy") {
      return handlePromoCopyTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/auth-funnel") {
      return handleAuthFunnelTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/search") {
      return handleSearchTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/newsletter-signup") {
      return handleNewsletterSignupTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/share") {
      return handleShareTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/outbound-click") {
      return handleOutboundClickTelemetryRequest(request, env);
    }

    if (url.pathname === "/telemetry/ui-click") {
      return handleUiClickTelemetryRequest(request, env);
    }

    if (url.pathname === "/article-preview") {
      return handleArticlePreviewRequest(request, url);
    }

    if (url.pathname === "/synthesize-article") {
      return handleSynthesizeArticleRequest(request, env);
    }

    if (url.pathname === "/polls") {
      return handlePollsRequest(request, env, url);
    }

    if (url.pathname === "/ratings") {
      return handleRatingsRequest(request, env, url);
    }

    if (url.pathname !== "/sightings") {
      return jsonResponse(request, { ok: false, error: "Not found" }, 404);
    }

    if (request.method === "GET") {
      try {
        const brand = cleanText(url.searchParams.get("brand") || "", 50);
        const limitRaw = Number.parseInt(url.searchParams.get("limit") || "40", 10);
        const limit = Number.isFinite(limitRaw)
          ? Math.min(Math.max(limitRaw, 1), 60)
          : 40;

        let stmt;
        if (brand && brand !== "all") {
          stmt = env.DB.prepare(
            `SELECT id, brand_slug, brand_name, item_name, sighting_type, category, location, price, notes, spotted_by, created_at
             FROM sightings
             WHERE status = 'approved' AND brand_slug = ?
             ORDER BY created_at DESC
             LIMIT ?`
          ).bind(brand, limit);
        } else {
          stmt = env.DB.prepare(
            `SELECT id, brand_slug, brand_name, item_name, sighting_type, category, location, price, notes, spotted_by, created_at
             FROM sightings
             WHERE status = 'approved'
             ORDER BY created_at DESC
             LIMIT ?`
          ).bind(limit);
        }

        const { results } = await stmt.all();
        const items = (results || []).map(formatSightingRow);

        return jsonResponse(
          request,
          { ok: true, count: items.length, items },
          200,
          { "Cache-Control": "public, max-age=5, stale-while-revalidate=20" }
        );
      } catch (err) {
        console.error(
          JSON.stringify({
            message: "get_sightings_failed",
            error: err instanceof Error ? err.message : String(err),
          })
        );
        return jsonResponse(
          request,
          { ok: false, error: "Unable to load community sightings right now." },
          500
        );
      }
    }

    if (request.method === "POST") {
      const origin = request.headers.get("Origin") || "";
      if (origin && !ALLOWED_ORIGINS.has(origin)) {
        return jsonResponse(request, { ok: false, error: "Forbidden origin." }, 403);
      }

      const contentLength = Number.parseInt(
        request.headers.get("Content-Length") || "0",
        10
      );
      if (contentLength > 4096) {
        return jsonResponse(request, { ok: false, error: "Submission is too large." }, 413);
      }

      let rawBody;
      try {
        const text = await request.text();
        if (text.length > 4096) {
          return jsonResponse(request, { ok: false, error: "Submission is too large." }, 413);
        }
        rawBody = JSON.parse(text);
      } catch {
        return jsonResponse(request, { ok: false, error: "Invalid JSON payload." }, 400);
      }

      // Anti-bot honeypot & fill-time check
      if (rawBody.website && String(rawBody.website).trim() !== "") {
        return jsonResponse(request, { ok: false, error: "Spam detected." }, 400);
      }
      if (
        typeof rawBody.elapsedMs === "number" &&
        rawBody.elapsedMs > 0 &&
        rawBody.elapsedMs < 1200
      ) {
        return jsonResponse(
          request,
          { ok: false, error: "Submitted too quickly — please review your details and try again." },
          429
        );
      }

      const brandName = cleanText(rawBody.brandName, 50);
      const rawBrandSlug = cleanText(rawBody.brandSlug, 50);
      const brandSlug =
        rawBrandSlug && rawBrandSlug !== "other"
          ? slugifyBrand(rawBrandSlug)
          : slugifyBrand(brandName) || "community-find";

      const itemName = cleanText(rawBody.itemName, 90);
      const sightingType = cleanText(rawBody.sightingType, 32);
      const category = cleanText(rawBody.category, 40);
      const location = cleanText(rawBody.location || "", 60) || null;
      const price = cleanPrice(rawBody.price || "");
      const notes = cleanText(rawBody.notes, 320);
      const spottedBy =
        cleanText(rawBody.spottedBy || "", 26).replace(/^@+/, "") ||
        "Community Spotter";

      if (brandName.length < 2) {
        return jsonResponse(
          request,
          { ok: false, error: "Please select or enter a chain or snack brand name." },
          422
        );
      }
      if (itemName.length < 3) {
        return jsonResponse(
          request,
          { ok: false, error: "Please enter the menu item or snack name (at least 3 characters)." },
          422
        );
      }
      if (!ALLOWED_TYPES.has(sightingType)) {
        return jsonResponse(
          request,
          { ok: false, error: "Please choose a valid sighting type." },
          422
        );
      }
      if (!ALLOWED_CATEGORIES.has(category)) {
        return jsonResponse(
          request,
          { ok: false, error: "Please choose a valid food category." },
          422
        );
      }
      if (price === "INVALID") {
        return jsonResponse(
          request,
          { ok: false, error: "If entering a price, use a valid amount like $4.99." },
          422
        );
      }
      if (notes.length < 8) {
        return jsonResponse(
          request,
          { ok: false, error: "Please add a quick note (at least 8 characters) on where or how you spotted it." },
          422
        );
      }

      const patternError = containsProhibitedPatterns(
        brandName,
        itemName,
        location,
        notes,
        spottedBy
      );
      if (patternError) {
        return jsonResponse(request, { ok: false, error: patternError }, 422);
      }

      // Rate-limit & duplicate check in D1
      const clientIp = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
      const ipHash = await hashIp(clientIp, env.IP_HASH_SALT || "brandbite-v1");
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

      try {
        const rateRow = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM sightings WHERE ip_hash = ? AND created_at >= ?`
        )
          .bind(ipHash, oneHourAgo)
          .first();

        if (rateRow && Number(rateRow.cnt) >= 5) {
          return jsonResponse(
            request,
            {
              ok: false,
              error: "You've shared 5 sightings this hour — thank you! Please wait a bit before posting more.",
            },
            429
          );
        }

        const dupRow = await env.DB.prepare(
          `SELECT id FROM sightings WHERE brand_slug = ? AND LOWER(item_name) = LOWER(?) AND created_at >= ? LIMIT 1`
        )
          .bind(brandSlug, itemName, twoHoursAgo)
          .first();

        if (dupRow) {
          return jsonResponse(
            request,
            {
              ok: false,
              error: "That exact item sighting was just posted recently — check the live feed!",
            },
            409
          );
        }

        // Workers AI safety & food-relevance check
        const moderation = await runAiModeration(env, {
          brandName,
          itemName,
          sightingType,
          category,
          location,
          notes,
          spottedBy,
        });

        if (!moderation.allow) {
          console.log(
            JSON.stringify({
              message: "sighting_rejected_by_ai",
              brandSlug,
              reason: moderation.reason,
            })
          );
          return jsonResponse(request, { ok: false, error: moderation.reason }, 422);
        }

        const id = `sighting-${crypto.randomUUID()}`;
        const createdAt = new Date().toISOString();

        await env.DB.prepare(
          `INSERT INTO sightings (id, brand_slug, brand_name, item_name, sighting_type, category, location, price, notes, spotted_by, status, ip_hash, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)`
        )
          .bind(
            id,
            brandSlug,
            brandName,
            itemName,
            sightingType,
            category,
            location,
            price,
            notes,
            spottedBy,
            ipHash,
            createdAt
          )
          .run();

        console.log(
          JSON.stringify({
            message: "sighting_published",
            id,
            brandSlug,
            sightingType,
            category,
          })
        );

        const createdItem = formatSightingRow({
          id,
          brand_slug: brandSlug,
          brand_name: brandName,
          item_name: itemName,
          sighting_type: sightingType,
          category,
          location,
          price,
          notes,
          spotted_by: spottedBy,
          created_at: createdAt,
        });

        return jsonResponse(request, { ok: true, item: createdItem }, 201, {
          "Cache-Control": "no-store",
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            message: "post_sighting_failed",
            error: err instanceof Error ? err.message : String(err),
          })
        );
        return jsonResponse(
          request,
          { ok: false, error: "Could not save your sighting right now. Please try again." },
          500
        );
      }
    }

    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  },

  async scheduled(event, env) {
    // Prune card click telemetry older than 30 days to keep D1 footprint minimal
    if (env?.DB) {
      try {
        const pruneCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        await env.DB.prepare(`DELETE FROM card_clicks WHERE created_at < ?`)
          .bind(pruneCutoff)
          .run();
        const uiPruneDay = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        await env.DB.prepare(`DELETE FROM ui_clicks_daily WHERE day_bucket < ?`)
          .bind(uiPruneDay)
          .run();
      } catch {
        // Non-fatal
      }
    }

    // Daily morning executive digest email at 12:17 UTC (7:17 AM EST / 8:17 AM EDT),
    // piggybacking on the existing 3h Cloudflare cron to stay within the Free plan's 5-cron limit.
    const scheduledUtcHour = new Date(event.scheduledTime || Date.now()).getUTCHours();
    if (event.cron === "17 */3 * * *" && scheduledUtcHour === 12) {
      try {
        await sendDailyDigestEmail(env, { dryRun: false });
      } catch (digestErr) {
        console.error(
          JSON.stringify({ message: "daily_digest_cron_failed", error: String(digestErr) })
        );
      }
    }

    const token = (env.GH_WORKFLOW_TOKEN || "").trim();
    if (!token) {
      console.error(JSON.stringify({ message: "cron_missing_gh_token" }));
      return;
    }

    const utcHour = new Date(event.scheduledTime || Date.now()).getUTCHours();
    const CRON_TO_WORKFLOW = {
      "17 */3 * * *": { workflow: "sync-feeds.yml" },
      "15 15,19,23 * * *": {
        workflow: "social-queue.yml",
        inputs: {
          slot: utcHour < 17 ? "morning" : utcHour < 21 ? "afternoon" : "evening",
        },
      },
      "15 15 * * *": { workflow: "social-queue.yml", inputs: { slot: "morning" } },
      "15 19 * * *": { workflow: "social-queue.yml", inputs: { slot: "afternoon" } },
      "15 23 * * *": { workflow: "social-queue.yml", inputs: { slot: "evening" } },
      "0 23 * * 4": { workflow: "weekly-newsletter.yml" },
    };

    const target = CRON_TO_WORKFLOW[event.cron] || { workflow: "sync-feeds.yml" };

    const dispatchWorkflow = async (workflowFile, inputs) => {
      const dispatchBody = inputs ? { ref: "main", inputs } : { ref: "main" };
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      let res;
      try {
        res = await fetch(
          `https://api.github.com/repos/MattBriselli/Brand-Bite/actions/workflows/${workflowFile}/dispatches`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/vnd.github+json",
              "User-Agent": "BrandBite-Cloudflare-Cron/1.0",
              "X-GitHub-Api-Version": "2022-11-28",
              "Content-Type": "application/json",
            },
            body: JSON.stringify(dispatchBody),
            signal: controller.signal,
          }
        );
      } finally {
        clearTimeout(timeoutId);
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.error(
          JSON.stringify({
            message: "cron_dispatch_failed",
            cron: event.cron,
            workflow: workflowFile,
            status: res.status,
            body: errText.slice(0, 300),
          })
        );
        throw new Error(`GitHub workflow_dispatch (${workflowFile}) failed: HTTP ${res.status}`);
      }

      console.log(
        JSON.stringify({
          message: "cron_dispatch_ok",
          cron: event.cron,
          workflow: workflowFile,
          scheduledTime: new Date(event.scheduledTime).toISOString(),
        })
      );
    };

    await dispatchWorkflow(target.workflow, target.inputs);

    // Daily full CI + live production smoke check at 09:17 UTC (4:17 AM EST / 5:17 AM EDT),
    // 3 hours before the 12:17 UTC Daily Digest so any failure surfaces in the morning email.
    // Piggybacks on the existing 3h cron to consume zero additional Cloudflare cron slots.
    if (event.cron === "17 */3 * * *" && utcHour === 9) {
      try {
        await dispatchWorkflow("ci.yml", { run_live_smoke: "true" });
      } catch (ciErr) {
        console.error(
          JSON.stringify({ message: "daily_ci_smoke_dispatch_failed", error: String(ciErr) })
        );
      }
    }
  },

  /**
   * Inbound Cloudflare Email Routing handler for drops@eatbrandbite.com.
   * Never forwards to Matt's personal Gmail — parses brand newsletters in real time,
   * extracts official links, real product images, promo codes, and body text into D1
   * (brand_drop_emails) so our posting pipeline can use them directly.
   */
  async email(message, env) {
    try {
      const rawText = await new Response(message.raw).text();
      const fromAddress = cleanText(message.from || message.headers.get("from") || "unknown", 254).toLowerCase();
      const fromHeader = decodeMimeWord(message.headers.get("from") || fromAddress);
      const fromName = cleanText(
        fromHeader.replace(/<[^>]+>/g, "").replace(/["']/g, ""),
        120
      ) || null;
      const senderDomain = fromAddress.includes("@")
        ? fromAddress.split("@").pop().replace(/[^a-z0-9.-]/g, "")
        : null;
      const subject = cleanText(
        decodeMimeWord(message.headers.get("subject") || "(no subject)"),
        300
      );

      const parsed = parseInboundDropEmail(rawText, subject);
      const id = `drop_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 8)}`;
      const nowIso = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO brand_drop_emails
           (id, from_address, from_name, sender_domain, subject, received_at, text_body,
            extracted_links_json, extracted_images_json, extracted_codes_json, is_confirmation, processed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
        .bind(
          id,
          fromAddress,
          fromName,
          senderDomain,
          subject,
          nowIso,
          parsed.textBody.slice(0, 12000),
          JSON.stringify(parsed.links),
          JSON.stringify(parsed.images),
          JSON.stringify(parsed.codes),
          parsed.isConfirmation ? 1 : 0
        )
        .run();

      console.log(
        JSON.stringify({
          message: "drop_email_ingested",
          id,
          from: fromAddress,
          subject: subject.slice(0, 100),
          links: parsed.links.length,
          images: parsed.images.length,
          codes: parsed.codes.length,
          isConfirmation: parsed.isConfirmation,
        })
      );
    } catch (err) {
      console.error("drop_email_ingest_failed:", err);
    }
  },
};

function decodeBytesWithCharset(bytes, charset = "utf-8") {
  const normalized = String(charset || "utf-8").trim().toLowerCase();
  const label =
    normalized === "utf8" || normalized === "utf-8"
      ? "utf-8"
      : normalized === "iso-8859-1" || normalized === "latin1" || normalized === "windows-1252"
        ? "windows-1252"
        : "utf-8";
  try {
    return new TextDecoder(label, { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
}

function decodeBase64ToText(b64, charset = "utf-8") {
  try {
    const clean = String(b64 || "").replace(/[^A-Za-z0-9+/=]/g, "");
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return decodeBytesWithCharset(bytes, charset);
  } catch {
    return String(b64 || "");
  }
}

function decodeQuotedPrintable(input, charset = "utf-8") {
  const unfolded = String(input || "").replace(/=\r?\n/g, "");
  const bytes = [];
  for (let i = 0; i < unfolded.length; i++) {
    if (
      unfolded[i] === "=" &&
      i + 2 < unfolded.length &&
      /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))
    ) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = unfolded.charCodeAt(i);
      if (code <= 0xff) {
        bytes.push(code);
      } else {
        const encoded = new TextEncoder().encode(unfolded[i]);
        for (const b of encoded) bytes.push(b);
      }
    }
  }
  return decodeBytesWithCharset(new Uint8Array(bytes), charset);
}

function decodeMimeWord(input) {
  // Collapse RFC 2047 linear whitespace between adjacent encoded words
  const collapsed = String(input || "").replace(/\?=\s+=\?/g, "?==?");
  return collapsed.replace(
    /=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi,
    (_, charset, enc, payload) => {
      try {
        if (enc.toUpperCase() === "B") {
          return decodeBase64ToText(payload, charset);
        }
        return decodeQuotedPrintable(payload.replace(/_/g, " "), charset);
      } catch {
        return payload;
      }
    }
  );
}

function decodeHtmlEntities(input) {
  const named = {
    amp: "&",
    quot: '"',
    apos: "'",
    lt: "<",
    gt: ">",
    nbsp: " ",
    mdash: "—",
    ndash: "–",
    rsquo: "’",
    lsquo: "‘",
    rdquo: "”",
    ldquo: "“",
    hellip: "…",
    bull: "•",
    copy: "©",
    reg: "®",
    trade: "™",
    zwnj: "",
    zwj: "",
    shy: "",
    ensp: " ",
    emsp: " ",
    thinsp: " ",
  };
  return String(input || "")
    .replace(/&([a-z]+);/gi, (m, name) => {
      const hit = named[name.toLowerCase()];
      return hit !== undefined ? hit : m;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      try {
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      } catch {
        return "";
      }
    })
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      try {
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      } catch {
        return "";
      }
    });
}

function stripInvisibleEmailArtifacts(input) {
  return String(input || "")
    // Strip zero-width & email preheader spacer glyphs (\uFEFF, \u034F, \u200B-\u200F, \u2060, \u00AD, \u2800, \u180E)
    .replace(/[\uFEFF\u034F\u200B-\u200F\u2060\u00AD\u2800\u180E\u061C\u115F\u1160]/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitMimeHeaderAndBody(rawEntity) {
  const match = rawEntity.match(/\r?\n\r?\n/);
  if (!match || match.index === undefined) {
    return { headers: "", body: rawEntity };
  }
  const headers = rawEntity.slice(0, match.index).replace(/\r?\n[ \t]+/g, " ");
  const body = rawEntity.slice(match.index + match[0].length);
  return { headers, body };
}

function parseMimeEntity(rawEntity, parts, depth = 0) {
  if (depth > 6 || !rawEntity) return;
  const { headers, body } = splitMimeHeaderAndBody(rawEntity);
  const ctHeader = headers.match(/^Content-Type:\s*([^\r\n]+)/im)?.[1] || "";
  const cteHeader = headers.match(/^Content-Transfer-Encoding:\s*([^\r\n]+)/im)?.[1] || "";
  const ct = ctHeader.split(";")[0].toLowerCase().trim();
  const cte = cteHeader.split(";")[0].toLowerCase().trim();
  const charset =
    ctHeader.match(/charset=["']?([^"';\s]+)["']?/i)?.[1]?.trim() || "utf-8";
  const boundary =
    ctHeader.match(/boundary=["']?([^"';\r\n]+)["']?/i)?.[1]?.trim() || "";

  if (ct.startsWith("multipart/") && boundary) {
    const delimiter = `--${boundary}`;
    const segments = body.split(delimiter);
    // Skip segment 0 (MIME preamble) and any closing epilogue starting with "--"
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg || seg.startsWith("--")) continue;
      parseMimeEntity(seg.replace(/^\r?\n/, ""), parts, depth + 1);
    }
    return;
  }

  let decoded = body;
  if (cte === "base64") {
    decoded = decodeBase64ToText(body, charset);
  } else if (cte === "quoted-printable") {
    decoded = decodeQuotedPrintable(body, charset);
  }

  if (ct === "text/html") {
    parts.html += "\n" + decoded;
  } else if (ct === "text/plain" || (!ct && depth === 0)) {
    parts.text += "\n" + decoded;
  }
}

function parseInboundDropEmail(rawMime, subject) {
  const parts = { text: "", html: "" };
  parseMimeEntity(rawMime, parts, 0);

  const htmlSource = parts.html || "";
  const strippedHtml = stripInvisibleEmailArtifacts(
    decodeHtmlEntities(
      htmlSource
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/<(?:br|\/p|\/div|\/tr|\/li|\/h[1-6])\b[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    )
  );
  const cleanPlain = stripInvisibleEmailArtifacts(decodeHtmlEntities(parts.text));
  const textBody = cleanPlain.length >= 20 ? cleanPlain : strippedHtml || cleanPlain;

  // Extract clean HTTPS links (excluding unsubscribe/tracking pixels/fonts/social icon links)
  const linkSet = new Set();
  const skipLinkRe =
    /(unsubscribe|opt[-_]?out|manage[-_]?pref|privacy[-_]?policy|terms[-_]?of|facebook\.com|twitter\.com|x\.com|linkedin\.com|pinterest\.com|tiktok\.com|youtube\.com|instagram\.com\/?$|w3\.org|schemas\.|doubleclick|list-manage\.com\/unsubscribe|fonts\.gstatic\.com|fonts\.googleapis\.com|\/wf\/open\b)/i;
  for (const m of (htmlSource + "\n" + cleanPlain).matchAll(/https:\/\/[^\s"'<>()]+/gi)) {
    const u = decodeHtmlEntities(m[0]).replace(/[.,;:!?)]+$/, "");
    if (u.length < 16 || u.length > 500) continue;
    if (skipLinkRe.test(u)) continue;
    if (/\.(png|jpe?g|gif|webp|svg|css|js|ico|ttf|woff2?|eot|otf)(\?|$)/i.test(u)) continue;
    linkSet.add(u);
    if (linkSet.size >= 25) break;
  }

  // Extract real product image URLs (excluding 1x1 pixels, spacers, logos, gifs, svgs)
  const imgSet = new Set();
  const skipImgRe =
    /(pixel|open\.|track|beacon|spacer|transparent|1x1|logo|icon|facebook|twitter|instagram|tiktok|youtube|pinterest|badge|footer|social|unsubscribe|\.svg(\?|$)|\.gif(\?|$))/i;
  for (const m of htmlSource.matchAll(/<img[^>]+src=["'](https:\/\/[^"']+)["'][^>]*>/gi)) {
    const tag = m[0];
    const u = decodeHtmlEntities(m[1]);
    if (/\b(?:width|height)=["']?(?:0|1|2)["']?/i.test(tag)) continue;
    if (skipImgRe.test(u) || u.length > 600) continue;
    imgSet.add(u);
    if (imgSet.size >= 15) break;
  }

  // Extract likely verified promo/coupon codes
  const codeSet = new Set();
  const stopCodes = new Set([
    "HERE", "THIS", "MORE", "FREE", "SAVE", "SHOP", "CLICK", "EMAIL", "OFFER",
    "TODAY", "ORDER", "ONLINE", "STORE", "CODES", "PROMO", "COUPON", "VALID",
    "APPLY", "USING", "CHECK", "BELOW", "ABOVE", "DEALS", "PERKS", "REWARD",
  ]);
  for (const m of (subject + " " + textBody).matchAll(
    /\b(?:use\s+code|promo\s+code|coupon\s+code|code)\s*(?:is|:|#)?\s*["'*\[]?([A-Z0-9]{4,18})["'*\]]?/g
  )) {
    const code = m[1];
    if (!stopCodes.has(code) && /[A-Z]/.test(code)) {
      codeSet.add(code);
      if (codeSet.size >= 5) break;
    }
  }

  const isConfirmation =
    /\b(confirm your subscription|confirm your email|verify your email|confirm subscription|opt[- ]in|activate your subscription)\b/i.test(
      subject + " " + textBody.slice(0, 1500)
    );

  return {
    textBody,
    links: [...linkSet],
    images: [...imgSet],
    codes: [...codeSet],
    isConfirmation,
  };
}

async function handleDropEmailsRequest(request, env, url) {
  if (
    request.method !== "GET" &&
    request.method !== "PATCH" &&
    request.method !== "DELETE"
  ) {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const expectedGh = (env.GH_WORKFLOW_TOKEN || "").trim();
  const expectedDrop = (env.DROP_EMAILS_API_TOKEN || "").trim();
  const authHeader = (request.headers.get("Authorization") || "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  const adminHeader = (request.headers.get("X-Admin-Token") || "").trim();
  const provided = authHeader || adminHeader;

  const ip = request.headers.get("CF-Connecting-IP") || "0.0.0.0";
  const ipHash = await hashIp(ip, `${env.IP_HASH_SALT || "brandbite"}:drop-emails`);
  const country = String(request.cf?.country || "XX").toUpperCase().slice(0, 2);
  const ua = cleanText(request.headers.get("User-Agent") || "", 120);

  if (!provided) {
    console.warn(
      JSON.stringify({
        message: "drop_emails_auth_denied",
        status: 401,
        reason: "missing_credentials",
        method: request.method,
        ipHash,
        country,
        ua,
      })
    );
    return jsonResponse(request, { ok: false, error: "Unauthorized" }, 401);
  }

  let authorized = Boolean(
    (expectedDrop && provided === expectedDrop) ||
      (expectedGh && provided === expectedGh)
  );
  let actor = authorized ? "admin_token" : "unknown";
  if (!authorized) {
    const user = await verifyGoogleIdToken(provided, env);
    if (!user) {
      console.warn(
        JSON.stringify({
          message: "drop_emails_auth_denied",
          status: 401,
          reason: "invalid_token",
          method: request.method,
          ipHash,
          country,
          ua,
        })
      );
      return jsonResponse(request, { ok: false, error: "Unauthorized" }, 401);
    }
    if (!user.isAuthor) {
      console.warn(
        JSON.stringify({
          message: "drop_emails_auth_denied",
          status: 403,
          reason: "not_owner",
          method: request.method,
          pseudoId: user.pseudoId || null,
          ipHash,
          country,
        })
      );
      return jsonResponse(
        request,
        { ok: false, error: "Forbidden — owner account required" },
        403
      );
    }
    authorized = true;
    actor = `owner:${user.pseudoId || "author"}`;
  }

  if (request.method === "DELETE") {
    const queryId = cleanText(url.searchParams.get("id") || "", 80);
    let ids = queryId ? [queryId] : [];
    if (ids.length === 0) {
      const body = await request.json().catch(() => null);
      if (Array.isArray(body?.ids)) {
        ids = Array.from(
          new Set(
            body.ids
              .filter((x) => typeof x === "string")
              .map((x) => cleanText(x, 80))
              .filter(Boolean)
          )
        ).slice(0, 100);
      }
    }
    if (ids.length === 0) {
      return jsonResponse(request, { ok: false, error: "Missing email id(s)" }, 400);
    }
    const stmts = ids.map((id) =>
      env.DB.prepare(`DELETE FROM brand_drop_emails WHERE id = ?`).bind(id)
    );
    for (let i = 0; i < stmts.length; i += 50) {
      await env.DB.batch(stmts.slice(i, i + 50));
    }
    console.log(
      JSON.stringify({
        message: "drop_emails_mutation",
        method: "DELETE",
        actor,
        deletedCount: ids.length,
        id: ids.length === 1 ? ids[0] : undefined,
        ipHash,
      })
    );
    return jsonResponse(
      request,
      { ok: true, deleted: ids.length === 1 ? ids[0] : ids.length, deletedCount: ids.length },
      200
    );
  }

  if (request.method === "PATCH") {
    const body = await request.json().catch(() => null);
    const ids = Array.isArray(body?.ids)
      ? Array.from(
          new Set(
            body.ids
              .filter((x) => typeof x === "string")
              .map((x) => cleanText(x, 80))
              .filter(Boolean)
          )
        ).slice(0, 100)
      : [];
    if (ids.length === 0) {
      return jsonResponse(request, { ok: false, error: "Missing email ids" }, 400);
    }
    const nextProcessed = body?.processed === false ? 0 : 1;
    const stmts = ids.map((id) =>
      env.DB.prepare(`UPDATE brand_drop_emails SET processed = ? WHERE id = ?`).bind(
        nextProcessed,
        id
      )
    );
    for (let i = 0; i < stmts.length; i += 50) {
      await env.DB.batch(stmts.slice(i, i + 50));
    }
    console.log(
      JSON.stringify({
        message: "drop_emails_mutation",
        method: "PATCH",
        actor,
        processed: Boolean(nextProcessed),
        marked: ids.length,
        ipHash,
      })
    );
    return jsonResponse(request, { ok: true, marked: ids.length }, 200);
  }

  const limitRaw = Number.parseInt(url.searchParams.get("limit") || "25", 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 25;
  const onlyUnprocessed = url.searchParams.get("unprocessed") === "1";

  const stmt = onlyUnprocessed
    ? env.DB.prepare(
        `SELECT id, from_address, from_name, sender_domain, subject, received_at, text_body,
                extracted_links_json, extracted_images_json, extracted_codes_json, is_confirmation, processed
         FROM brand_drop_emails
         WHERE processed = 0
         ORDER BY received_at DESC
         LIMIT ?`
      ).bind(limit)
    : env.DB.prepare(
        `SELECT id, from_address, from_name, sender_domain, subject, received_at, text_body,
                extracted_links_json, extracted_images_json, extracted_codes_json, is_confirmation, processed
         FROM brand_drop_emails
         ORDER BY received_at DESC
         LIMIT ?`
      ).bind(limit);

  const safeParseArr = (raw) => {
    try {
      const parsed = JSON.parse(raw || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const { results } = await stmt.all();
  const emails = (results || []).map((row) => ({
    id: row.id,
    fromAddress: row.from_address,
    fromName: row.from_name,
    senderDomain: row.sender_domain,
    subject: row.subject,
    receivedAt: row.received_at,
    textBody: row.text_body,
    links: safeParseArr(row.extracted_links_json),
    images: safeParseArr(row.extracted_images_json),
    codes: safeParseArr(row.extracted_codes_json),
    isConfirmation: Boolean(row.is_confirmation),
    processed: Boolean(row.processed),
  }));

  return jsonResponse(
    request,
    {
      ok: true,
      inboxAddress: "drops@eatbrandbite.com",
      count: emails.length,
      emails,
    },
    200
  );
}

async function buildDailyDigestReport(env) {
  const now = new Date();
  const h24Iso = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const h48Iso = new Date(now.getTime() - 48 * 3600 * 1000).toISOString();
  const todayStr = now.toISOString().slice(0, 10);
  const yesterdayStr = new Date(now.getTime() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  const h24Hour = `${h24Iso.slice(0, 13)}:00:00Z`;
  const h48Hour = `${h48Iso.slice(0, 13)}:00:00Z`;

  const safeQuery = async (sql, bindings = []) => {
    if (!env?.DB) return [];
    try {
      const stmt = env.DB.prepare(sql);
      const res = bindings.length ? await stmt.bind(...bindings).all() : await stmt.all();
      return res?.results || [];
    } catch {
      return [];
    }
  };

  const [
    pvNowRows,
    pvPrevRows,
    topPathsRows,
    cardClicksRows,
    outboundRows,
    promoRows,
    newsletterRows,
    searchRows,
    feedbackRows,
    dropEmailRows,
    uiClicksTotalRows,
    uiClicksSectionRows,
  ] = await Promise.all([
    safeQuery(
      `SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(visits), 0) AS visits
       FROM auth_pageviews_hourly WHERE hour_bucket >= ?`,
      [h24Hour]
    ),
    safeQuery(
      `SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(visits), 0) AS visits
       FROM auth_pageviews_hourly WHERE hour_bucket >= ? AND hour_bucket < ?`,
      [h48Hour, h24Hour]
    ),
    safeQuery(
      `SELECT path, SUM(views) AS views
       FROM auth_pageviews_paths
       WHERE day_bucket IN (?, ?)
       GROUP BY path ORDER BY views DESC LIMIT 6`,
      [yesterdayStr, todayStr]
    ),
    safeQuery(
      `SELECT COUNT(*) AS cnt FROM card_clicks WHERE created_at >= ?`,
      [h24Iso]
    ),
    safeQuery(
      `SELECT COALESCE(SUM(clicks), 0) AS cnt FROM outbound_clicks_daily WHERE day_bucket IN (?, ?)`,
      [yesterdayStr, todayStr]
    ),
    safeQuery(
      `SELECT COALESCE(SUM(copies), 0) AS cnt FROM promo_code_copies WHERE day_bucket IN (?, ?)`,
      [yesterdayStr, todayStr]
    ),
    safeQuery(
      `SELECT COALESCE(SUM(signups), 0) AS cnt FROM newsletter_signups_daily WHERE day_bucket IN (?, ?)`,
      [yesterdayStr, todayStr]
    ),
    safeQuery(
      `SELECT query_norm, SUM(searches) AS cnt
       FROM search_queries_daily WHERE day_bucket IN (?, ?)
       GROUP BY query_norm ORDER BY cnt DESC LIMIT 5`,
      [yesterdayStr, todayStr]
    ),
    safeQuery(
      `SELECT topic, page_path, message FROM site_feedback WHERE created_at >= ? ORDER BY created_at DESC LIMIT 5`,
      [h24Iso]
    ),
    safeQuery(
      `SELECT sender_domain, subject FROM brand_drop_emails
       WHERE received_at >= ? AND COALESCE(is_confirmation, 0) = 0
       ORDER BY received_at DESC LIMIT 8`,
      [h24Iso]
    ),
    safeQuery(
      `SELECT COALESCE(SUM(clicks), 0) AS cnt FROM ui_clicks_daily WHERE day_bucket IN (?, ?)`,
      [yesterdayStr, todayStr]
    ),
    safeQuery(
      `SELECT section, SUM(clicks) AS cnt
       FROM ui_clicks_daily WHERE day_bucket IN (?, ?)
       GROUP BY section ORDER BY cnt DESC LIMIT 3`,
      [yesterdayStr, todayStr]
    ),
  ]);

  const pvNow = pvNowRows[0] || { views: 0, visits: 0 };
  const pvPrev = pvPrevRows[0] || { views: 0, visits: 0 };
  const cardClicks = Number(cardClicksRows[0]?.cnt || 0);
  const outboundClicks = Number(outboundRows[0]?.cnt || 0);
  const promoCopies = Number(promoRows[0]?.cnt || 0);
  const newsletterSignups = Number(newsletterRows[0]?.cnt || 0);
  const uiClicks = Number(uiClicksTotalRows[0]?.cnt || 0);
  const topClickSections = uiClicksSectionRows.map((r) => ({
    section: String(r.section || "page"),
    clicks: Number(r.cnt || 0),
  }));

  // Fetch GitHub Actions workflow runs (last 24h) + trend-alerts-history.json
  let ghRunsTotal = 0;
  let ghRunsFailed = [];
  let recentPosts = [];
  let imageWarnings = [];

  const ghToken = (env.GH_WORKFLOW_TOKEN || "").trim();
  if (ghToken) {
    try {
      const runsRes = await fetch(
        `https://api.github.com/repos/MattBriselli/Brand-Bite/actions/runs?per_page=30`,
        {
          headers: {
            Authorization: `Bearer ${ghToken}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "BrandBite-Daily-Digest/1.0",
          },
        }
      );
      if (runsRes.ok) {
        const runsJson = await runsRes.json();
        const cutoffMs = now.getTime() - 24 * 3600 * 1000;
        const allRuns = (runsJson.workflow_runs || []).slice().sort(
          (a, b) => Date.parse(b.created_at || "") - Date.parse(a.created_at || "")
        );
        const recent = allRuns.filter(
          (r) => Date.parse(r.created_at || "") >= cutoffMs
        );
        ghRunsTotal = recent.length;

        // Track the newest completed non-skipped run per workflow so already-recovered
        // failures (where a newer run succeeded) never trigger stale "Fix failed workflow" alerts.
        const latestCompletedByWorkflow = new Map();
        for (const r of allRuns) {
          if (
            r.status !== "completed" ||
            r.conclusion === "skipped" ||
            r.name === "Send BrandBite Daily Digest"
          ) {
            continue;
          }
          const wfKey = String(r.workflow_id || r.name || "");
          if (!wfKey || latestCompletedByWorkflow.has(wfKey)) continue;
          latestCompletedByWorkflow.set(wfKey, r);
        }

        ghRunsFailed = [];
        for (const latest of latestCompletedByWorkflow.values()) {
          if (
            latest.conclusion !== "success" &&
            Date.parse(latest.created_at || "") >= cutoffMs
          ) {
            ghRunsFailed.push({
              name: latest.name,
              conclusion: latest.conclusion,
              url: latest.html_url,
            });
          }
        }
      }
    } catch {
      // Non-fatal
    }
  }

  try {
    const histRes = await fetch(
      "https://raw.githubusercontent.com/MattBriselli/Brand-Bite/main/src/data/trend-alerts-history.json",
      { headers: { "User-Agent": "BrandBite-Daily-Digest/1.0" } }
    );
    if (histRes.ok) {
      const hist = await histRes.json();
      const cutoffMs = now.getTime() - 24 * 3600 * 1000;
      recentPosts = (hist.dailyPosts || []).filter(
        (p) => Date.parse(p.postedAt || "") >= cutoffMs
      );
      for (const p of recentPosts) {
        const img = String(p.imageUrl || "");
        if (!img || /brandbite-avatar|logo|explainer|placeholder/i.test(img)) {
          imageWarnings.push({
            label: p.label || p.originalSlug || "Post",
            url: p.originalSlug ? `https://eatbrandbite.com/reviews/${p.originalSlug}` : "https://eatbrandbite.com/live",
          });
        }
      }
    }
  } catch {
    // Non-fatal
  }

  const metricsSummary = {
    date: todayStr,
    views24h: Number(pvNow.views || 0),
    visits24h: Number(pvNow.visits || 0),
    viewsPrev24h: Number(pvPrev.views || 0),
    visitsPrev24h: Number(pvPrev.visits || 0),
    cardClicks,
    outboundClicks,
    promoCopies,
    newsletterSignups,
    uiClicks,
    topClickSections: topClickSections.map((s) => `${s.section} (${s.clicks})`),
    topPaths: topPathsRows.map((r) => `${r.path} (${r.views})`),
    searches: searchRows.map((r) => `${r.query_norm} (${r.cnt})`),
    ghRunsTotal,
    ghRunsFailedCount: ghRunsFailed.length,
    recentPostsCount: recentPosts.length,
    imageWarnings,
    feedbackCount: feedbackRows.length,
    dropEmailsCount: dropEmailRows.length,
  };

  const escHtml = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const resolvePageTitle = async (path) => {
    const cleanPath = String(path || "/").startsWith("/") ? String(path) : `/${path}`;
    const fullUrl = `https://eatbrandbite.com${cleanPath}`;
    const fallbackTitle = () => {
      if (cleanPath === "/") return "Homepage";
      if (cleanPath === "/deals") return "Deals";
      if (cleanPath === "/live") return "Live Feed";
      if (cleanPath === "/trackers") return "Trackers";
      const seg = cleanPath.split("/").filter(Boolean).pop() || cleanPath;
      return seg
        .replace(/-\d{4}-\d{2}-\d{2}$/, "")
        .replace(/-/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
    };
    try {
      const fetchUrl = `${fullUrl}${fullUrl.includes("?") ? "&" : "?"}ignore_analytics=1`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(fetchUrl, {
        headers: { "User-Agent": "BrandBite-Daily-DigestBot/1.0" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const html = await res.text();
        const ogMatch =
          html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
          html.match(/<title[^>]*>([^<]+)<\/title>/i);
        if (ogMatch && ogMatch[1]) {
          const decoded = ogMatch[1]
            .replace(/&amp;/g, "&")
            .replace(/&#x27;|&#39;|&apos;/g, "'")
            .replace(/&quot;/g, '"')
            .replace(/\s*[|—–-]\s*BrandBite.*$/i, "")
            .trim();
          if (decoded) return { title: decoded, url: fullUrl };
        }
      }
    } catch {
      // Fallback below
    }
    return { title: fallbackTitle(), url: fullUrl };
  };

  const actionItems = [];
  if (ghRunsFailed.length > 0) {
    for (const f of ghRunsFailed.slice(0, 2)) {
      actionItems.push({
        text: `- Fix failed workflow "${f.name}": ${f.url}`,
        html: `Fix failed workflow <a href="${escHtml(f.url)}">${escHtml(f.name)}</a>`,
      });
    }
  }
  if (imageWarnings.length > 0) {
    const first = imageWarnings[0];
    actionItems.push({
      text: `- Swap ${imageWarnings.length} flagged post image(s): ${first.label} (${first.url})`,
      html: `Swap ${imageWarnings.length} flagged post image(s): <a href="${escHtml(first.url)}">${escHtml(first.label)}</a>`,
    });
  }
  if (feedbackRows.length > 0) {
    const f = feedbackRows[0];
    const fbUrl = `https://eatbrandbite.com${f.page_path || "/"}`;
    const snippet = String(f.message || "").slice(0, 70);
    actionItems.push({
      text: `- Review ${feedbackRows.length} new reader feedback item(s): [${f.topic}] "${snippet}" (${fbUrl})`,
      html: `Review ${feedbackRows.length} new reader feedback item(s) on <a href="${escHtml(fbUrl)}">${escHtml(f.page_path || "/")}</a>: [${escHtml(f.topic)}] &ldquo;${escHtml(snippet)}&rdquo;`,
    });
  }

  let aiSuggestion = "";
  if (actionItems.length === 0 && env?.AI) {
    try {
      const aiRes = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
        messages: [
          {
            role: "system",
            content:
              "You advise a busy founder on BrandBite (a food-news site). Given 24h metrics, reply with either 'NONE' if nothing urgent needs attention, OR exactly ONE concrete action in <=16 words starting with '- '. Never invent issues.",
          },
          {
            role: "user",
            content: JSON.stringify(metricsSummary),
          },
        ],
        max_tokens: 50,
      });
      const candidate = String(aiRes?.response || "").trim().split(/\r?\n/)[0] || "";
      if (candidate && !/^none\b/i.test(candidate)) {
        aiSuggestion = candidate.replace(/^[-•]\s*/, "").trim();
      }
    } catch {
      // Non-fatal
    }
  }

  const viewsDelta =
    metricsSummary.viewsPrev24h > 0
      ? Math.round(((metricsSummary.views24h - metricsSummary.viewsPrev24h) / metricsSummary.viewsPrev24h) * 100)
      : null;
  const viewsDeltaText =
    viewsDelta === null ? "" : ` (${viewsDelta >= 0 ? "+" : ""}${viewsDelta}% vs prior 24h)`;

  const topArticle = topPathsRows.find((r) => r.path && r.path !== "/" && r.path !== "/live") || topPathsRows[0] || null;
  const topPageResolved = topArticle ? await resolvePageTitle(topArticle.path) : null;

  const actionsTotal = cardClicks + outboundClicks + promoCopies + newsletterSignups + uiClicks;
  const topSectionSummary =
    topClickSections.length > 0
      ? ` (top: ${topClickSections.map((s) => `${s.section.replace(/_/g, " ")} ${s.clicks}`).join(", ")})`
      : "";
  const engagementParts = [
    uiClicks ? `${uiClicks} UI clicks${topSectionSummary}` : null,
    outboundClicks ? `${outboundClicks} outbound` : null,
    cardClicks ? `${cardClicks} card clicks` : null,
    promoCopies ? `${promoCopies} promo copies` : null,
    newsletterSignups ? `${newsletterSignups} signups` : null,
  ].filter(Boolean);

  const actionsUrl = "https://github.com/MattBriselli/Brand-Bite/actions";
  const inboxUrl = "https://eatbrandbite.com/drops-inbox";

  const knowText = [
    `- Traffic: ${metricsSummary.views24h} views / ${metricsSummary.visits24h} visits${viewsDeltaText}.${topPageResolved ? ` Top page: ${topPageResolved.title} (${topArticle.views} views) — ${topPageResolved.url}` : ""}`,
    `- Pushes: ${recentPosts.length} social post(s) live; ${ghRunsFailed.length === 0 ? `all ${ghRunsTotal} workflows green` : `${ghRunsFailed.length} of ${ghRunsTotal} workflows failed`} (${actionsUrl})`,
    ...(engagementParts.length && actionsTotal > 0 ? [`- Engagement: ${engagementParts.join(", ")}.`] : []),
    ...(dropEmailRows.length > 0
      ? [`- Brand Inbox: ${dropEmailRows.length} new drop email(s) (latest: ${dropEmailRows[0].sender_domain}) — ${inboxUrl}`]
      : []),
  ];

  const knowHtml = [
    `<strong>Traffic:</strong> ${metricsSummary.views24h} views / ${metricsSummary.visits24h} visits${escHtml(viewsDeltaText)}.${
      topPageResolved
        ? ` Top page: <a href="${escHtml(topPageResolved.url)}">${escHtml(topPageResolved.title)}</a> (${topArticle.views} views).`
        : ""
    }`,
    `<strong>Pushes:</strong> ${recentPosts.length} social post(s) live; <a href="${actionsUrl}">${
      ghRunsFailed.length === 0
        ? `all ${ghRunsTotal} workflows green`
        : `${ghRunsFailed.length} of ${ghRunsTotal} workflows failed`
    }</a>.`,
    ...(engagementParts.length && actionsTotal > 0
      ? [`<strong>Engagement:</strong> ${escHtml(engagementParts.join(", "))}.`]
      : []),
    ...(dropEmailRows.length > 0
      ? [
          `<strong><a href="${inboxUrl}">Brand Inbox</a>:</strong> ${dropEmailRows.length} new drop email(s) (latest: ${escHtml(dropEmailRows[0].sender_domain)}).`,
        ]
      : []),
  ];

  const doText =
    actionItems.length > 0
      ? actionItems.slice(0, 3).map((a) => a.text)
      : aiSuggestion
      ? [`- ${aiSuggestion}`]
      : ["- Nothing — everything is running cleanly."];

  const doHtml =
    actionItems.length > 0
      ? actionItems.slice(0, 3).map((a) => a.html)
      : aiSuggestion
      ? [escHtml(aiSuggestion)]
      : ["Nothing — everything is running cleanly."];

  const statusTag = actionItems.length > 0 ? "ACTION NEEDED" : "ALL GREEN";
  const subject = `[BrandBite Daily] ${todayStr} — ${statusTag}`;

  const text = [
    `Daily 30-sec check-in from BrandBite's AI assistant (commissioned by Matt):`,
    ``,
    `1. WHAT YOU NEED TO KNOW`,
    ...knowText,
    ``,
    `2. WHAT YOU NEED TO DO`,
    ...doText,
    ``,
    `— BrandBite AI Assistant`,
  ].join("\n");

  const html = `<!doctype html>
<html>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:560px;margin:0;padding:12px 4px;">
  <p style="margin:0 0 14px;color:#6b7280;font-size:13px;">Daily 30-sec check-in from BrandBite's AI assistant (commissioned by Matt):</p>
  <h3 style="margin:0 0 6px;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;color:#111827;">1. What you need to know</h3>
  <ul style="margin:0 0 16px;padding-left:18px;">
    ${knowHtml.map((item) => `<li style="margin:0 0 6px;">${item}</li>`).join("\n    ")}
  </ul>
  <h3 style="margin:0 0 6px;font-size:13px;letter-spacing:0.04em;text-transform:uppercase;color:#111827;">2. What you need to do</h3>
  <ul style="margin:0 0 16px;padding-left:18px;">
    ${doHtml.map((item) => `<li style="margin:0 0 6px;">${item}</li>`).join("\n    ")}
  </ul>
  <p style="margin:0;color:#6b7280;font-size:13px;">— BrandBite AI Assistant</p>
</body>
</html>`;

  return {
    subject,
    text,
    html,
    allGreen: actionItems.length === 0,
    metrics: metricsSummary,
  };
}

async function sendDailyDigestEmail(env, { dryRun = false, force = false } = {}) {
  const report = await buildDailyDigestReport(env);
  if (dryRun) {
    return { ok: true, dryRun: true, sent: false, ...report };
  }

  // Quiet mode: only email Matt when something actually needs action.
  if (report.allGreen && !force) {
    console.log(
      JSON.stringify({ message: "daily_digest_skipped_all_green", subject: report.subject })
    );
    return { ok: true, sent: false, skipped: "all_green", subject: report.subject, metrics: report.metrics };
  }

  const toEmail = (env?.DIGEST_TO_EMAIL || env?.FEEDBACK_TO_EMAIL || "").trim() || "mattbriselli@gmail.com";
  const fromEmail = "digest@eatbrandbite.com";
  const msgId = `digest-${Date.now()}`;
  let sent = false;

  if (env?.FEEDBACK_EMAIL && typeof env.FEEDBACK_EMAIL.send === "function") {
    try {
      const { EmailMessage } = await import("cloudflare:email");
      const raw = buildFeedbackMime({
        from: fromEmail,
        fromName: "BrandBite Daily Digest",
        to: toEmail,
        replyTo: "digest@eatbrandbite.com",
        subject: report.subject,
        text: report.text,
        html: report.html,
        messageId: msgId,
      });
      await env.FEEDBACK_EMAIL.send(new EmailMessage(fromEmail, toEmail, raw));
      sent = true;
    } catch (mimeErr) {
      try {
        await env.FEEDBACK_EMAIL.send({
          from: { email: fromEmail, name: "BrandBite Daily Digest" },
          to: toEmail,
          replyTo: "digest@eatbrandbite.com",
          subject: report.subject,
          text: report.text,
        });
        sent = true;
      } catch (structErr) {
        console.error("Daily digest email send failed:", mimeErr, structErr);
      }
    }
  }

  console.log(
    JSON.stringify({
      message: "daily_digest_run",
      sent,
      to: toEmail,
      subject: report.subject,
    })
  );
  return { ok: sent, sent, to: toEmail, subject: report.subject, metrics: report.metrics };
}

async function handleDailyDigestRequest(request, env, url) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const expectedGh = (env.GH_WORKFLOW_TOKEN || "").trim();
  const expectedDrop = (env.DROP_EMAILS_API_TOKEN || "").trim();
  const authHeader = (request.headers.get("Authorization") || "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  const adminHeader = (request.headers.get("X-Admin-Token") || "").trim();
  const provided = authHeader || adminHeader;

  const valid =
    Boolean(provided) &&
    ((expectedGh && provided === expectedGh) ||
      (expectedDrop && provided === expectedDrop));
  if (!valid) {
    return jsonResponse(request, { ok: false, error: "Unauthorized" }, 401);
  }

  const dryRun = url.searchParams.get("dryRun") === "1" || url.searchParams.get("dry_run") === "true";
  const force = url.searchParams.get("force") === "1" || url.searchParams.get("force") === "true";
  const result = await sendDailyDigestEmail(env, { dryRun, force });
  return jsonResponse(request, result, result.ok ? 200 : 500, { "Cache-Control": "no-store" });
}

async function handleSendEditorialAuditRequest(request, env) {
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed" }, 405);
  }
  const expectedGh = (env.GH_WORKFLOW_TOKEN || "").trim();
  const expectedDrop = (env.DROP_EMAILS_API_TOKEN || "").trim();
  const authHeader = (request.headers.get("Authorization") || "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  const adminHeader = (request.headers.get("X-Admin-Token") || "").trim();
  const provided = authHeader || adminHeader;

  const valid =
    Boolean(provided) &&
    ((expectedGh && provided === expectedGh) ||
      (expectedDrop && provided === expectedDrop));
  if (!valid) {
    return jsonResponse(request, { ok: false, error: "Unauthorized" }, 401);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 60000) {
      return jsonResponse(request, { ok: false, error: "Payload too large" }, 413);
    }
    body = JSON.parse(raw);
  } catch {
    return jsonResponse(request, { ok: false, error: "Invalid JSON" }, 400);
  }

  const subject = cleanText(body?.subject || "[BrandBite] 24h Editorial Quality Audit", 160);
  const text = String(body?.text || "").trim();
  const html = String(body?.html || "").trim();
  if (!text) {
    return jsonResponse(request, { ok: false, error: "Missing email text" }, 400);
  }

  const toEmail =
    (env?.DIGEST_TO_EMAIL || env?.FEEDBACK_TO_EMAIL || "").trim() || "mattbriselli@gmail.com";
  const fromEmail = "digest@eatbrandbite.com";
  const msgId = `editorial-audit-${Date.now()}`;
  let sent = false;

  if (env?.FEEDBACK_EMAIL && typeof env.FEEDBACK_EMAIL.send === "function") {
    try {
      const { EmailMessage } = await import("cloudflare:email");
      const rawMime = buildFeedbackMime({
        from: fromEmail,
        fromName: "BrandBite Editorial Audit",
        to: toEmail,
        replyTo: "digest@eatbrandbite.com",
        subject,
        text,
        html: html || undefined,
        messageId: msgId,
      });
      await env.FEEDBACK_EMAIL.send(new EmailMessage(fromEmail, toEmail, rawMime));
      sent = true;
    } catch (mimeErr) {
      try {
        await env.FEEDBACK_EMAIL.send({
          from: { email: fromEmail, name: "BrandBite Editorial Audit" },
          to: toEmail,
          replyTo: "digest@eatbrandbite.com",
          subject,
          text,
        });
        sent = true;
      } catch (structErr) {
        console.error("Editorial audit email send failed:", mimeErr, structErr);
      }
    }
  }

  return jsonResponse(
    request,
    { ok: sent, sent, to: toEmail, subject },
    sent ? 200 : 500,
    { "Cache-Control": "no-store" }
  );
}
