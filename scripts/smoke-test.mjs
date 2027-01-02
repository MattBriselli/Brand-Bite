#!/usr/bin/env node
/**
 * BrandBite smoke test suite.
 *
 * Modes:
 *   - Default (static): Validates Next.js static export output in `out/`
 *     (core HTML routes, generated brand/review pages, XML/JSON feeds, and copy guards).
 *   - `--live`: Validates live production pages on eatbrandbite.com (always using
 *     `?ignore_analytics=1` + a bot User-Agent so telemetry is never polluted)
 *     and api.eatbrandbite.com health/public endpoints.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "out");
const LIVE_MODE = process.argv.includes("--live");
const SITE_ORIGIN = (process.env.SMOKE_SITE_ORIGIN || "https://eatbrandbite.com").replace(/\/$/, "");
const API_ORIGIN = (process.env.SMOKE_API_ORIGIN || "https://api.eatbrandbite.com").replace(/\/$/, "");
const BOT_UA = "BrandBite-CI-SmokeBot/1.0 (+https://eatbrandbite.com)";

const CORE_ROUTES = [
  "/",
  "/live",
  "/deals",
  "/reviews",
  "/crossovers",
  "/specials",
  "/brands",
  "/trackers",
  "/polls",
  "/taste",
  "/map",
  "/about",
  "/newsletter",
  "/press",
  "/privacy",
];

const ERROR_MARKERS = [
  "__next_error__",
  "NEXT_HTTP_ERROR_FALLBACK",
  "Application error: a client-side exception",
];

const FORBIDDEN_VISIBLE_COPY_RE =
  /\b(?:Matty B|Matt Briselli|AI-powered|AI-assisted|AI-free|artificial intelligence)\b/i;

const errors = [];

function stripScriptsAndStyles(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

function validateHtml(label, html, { checkCopy = true } = {}) {
  if (!html || html.length < 2000) {
    errors.push(`${label}: HTML unexpectedly short (${html?.length || 0} bytes)`);
    return;
  }
  if (!/<html\b/i.test(html) || !/<\/html>/i.test(html)) {
    errors.push(`${label}: Missing <html> wrapper`);
  }
  if (!/<title>[^<]+<\/title>/i.test(html)) {
    errors.push(`${label}: Missing non-empty <title>`);
  }
  for (const marker of ERROR_MARKERS) {
    if (html.includes(marker)) {
      errors.push(`${label}: Contains Next.js error marker "${marker}"`);
    }
  }
  if (checkCopy) {
    const visible = stripScriptsAndStyles(html);
    const match = visible.match(FORBIDDEN_VISIBLE_COPY_RE);
    if (match) {
      errors.push(`${label}: Forbidden reader-facing copy matched "${match[0]}"`);
    }
  }
}

function resolveStaticHtmlPath(route) {
  if (route === "/") return path.join(OUT_DIR, "index.html");
  const clean = route.replace(/^\/+/, "");
  const direct = path.join(OUT_DIR, `${clean}.html`);
  if (fs.existsSync(direct)) return direct;
  return path.join(OUT_DIR, clean, "index.html");
}

function runStaticSmoke() {
  if (!fs.existsSync(OUT_DIR)) {
    errors.push(`Build output directory missing: ${OUT_DIR} (run "npm run build" first)`);
    return;
  }

  // 1. Core HTML routes
  for (const route of CORE_ROUTES) {
    const filePath = resolveStaticHtmlPath(route);
    if (!fs.existsSync(filePath)) {
      errors.push(`Missing exported page for ${route} (${path.relative(ROOT, filePath)})`);
      continue;
    }
    const html = fs.readFileSync(filePath, "utf8");
    validateHtml(route, html, { checkCopy: route !== "/privacy" });
  }

  // 2. Dynamic SSG pages (/brands/* and /reviews/*)
  const brandsDir = path.join(OUT_DIR, "brands");
  const brandHtmlFiles = fs.existsSync(brandsDir)
    ? fs.readdirSync(brandsDir).filter((f) => f.endsWith(".html"))
    : [];
  if (brandHtmlFiles.length < 100) {
    errors.push(`Expected >= 100 exported brand pages, found ${brandHtmlFiles.length}`);
  } else {
    const sampleBrand = brandHtmlFiles[0];
    validateHtml(`/brands/${sampleBrand}`, fs.readFileSync(path.join(brandsDir, sampleBrand), "utf8"));
  }

  const reviewsDir = path.join(OUT_DIR, "reviews");
  const reviewHtmlFiles = fs.existsSync(reviewsDir)
    ? fs.readdirSync(reviewsDir).filter((f) => f.endsWith(".html"))
    : [];
  if (reviewHtmlFiles.length < 10) {
    errors.push(`Expected >= 10 exported review/article pages, found ${reviewHtmlFiles.length}`);
  } else {
    const sampleReview = reviewHtmlFiles[0];
    validateHtml(`/reviews/${sampleReview}`, fs.readFileSync(path.join(reviewsDir, sampleReview), "utf8"));
  }

  // 3. Machine-readable feeds & discovery artifacts
  for (const jsonRel of ["feed.json", "polls.json", "catalogs.json", "live-feed.json"]) {
    const full = path.join(OUT_DIR, jsonRel);
    if (!fs.existsSync(full)) {
      errors.push(`Missing exported JSON artifact: out/${jsonRel}`);
      continue;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(full, "utf8"));
      if (!parsed || (typeof parsed !== "object" && !Array.isArray(parsed))) {
        errors.push(`Empty or non-object JSON in out/${jsonRel}`);
      }
    } catch (err) {
      errors.push(`Invalid JSON in out/${jsonRel}: ${err.message}`);
    }
  }

  for (const [xmlRel, requiredToken] of [
    ["sitemap.xml", "<urlset"],
    ["rss.xml", "<rss"],
    ["live.xml", "<rss"],
    ["robots.txt", "User-agent:"],
    ["llms.txt", "EatBrandBite"],
  ]) {
    const full = path.join(OUT_DIR, xmlRel);
    if (!fs.existsSync(full)) {
      errors.push(`Missing exported artifact: out/${xmlRel}`);
      continue;
    }
    const content = fs.readFileSync(full, "utf8");
    if (!content.includes(requiredToken)) {
      errors.push(`out/${xmlRel} missing expected token "${requiredToken}"`);
    }
  }

  if (errors.length === 0) {
    console.log(
      `✅ Static smoke test passed (${CORE_ROUTES.length} core routes, ${brandHtmlFiles.length} brand pages, ${reviewHtmlFiles.length} article pages, feeds & sitemap verified).`
    );
  }
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      headers: {
        "User-Agent": BOT_UA,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function runLiveSmoke() {
  const liveRoutes = ["/", "/live", "/deals", "/reviews", "/brands", "/polls", "/specials"];

  await Promise.all(
    liveRoutes.map(async (route) => {
      const url = `${SITE_ORIGIN}${route}?ignore_analytics=1`;
      try {
        const res = await fetchWithTimeout(url);
        if (res.status !== 200) {
          errors.push(`Live GET ${route} returned HTTP ${res.status}`);
          return;
        }
        const html = await res.text();
        validateHtml(`live:${route}`, html);
      } catch (err) {
        errors.push(`Live GET ${route} failed: ${err?.message || err}`);
      }
    })
  );

  // API health check
  try {
    const res = await fetchWithTimeout(`${API_ORIGIN}/health`);
    if (res.status !== 200) {
      errors.push(`API GET /health returned HTTP ${res.status}`);
    } else {
      const data = await res.json();
      if (!data?.ok) errors.push(`API /health returned ok !== true: ${JSON.stringify(data)}`);
    }
  } catch (err) {
    errors.push(`API GET /health failed: ${err?.message || err}`);
  }

  // API public polls endpoint
  try {
    const res = await fetchWithTimeout(`${API_ORIGIN}/polls`);
    if (res.status !== 200) {
      errors.push(`API GET /polls returned HTTP ${res.status}`);
    } else {
      const data = await res.json();
      if (!data || typeof data !== "object") {
        errors.push("API /polls returned unexpected payload");
      }
    }
  } catch (err) {
    errors.push(`API GET /polls failed: ${err?.message || err}`);
  }

  // Confirm bot traffic is excluded from telemetry writes (must return 204)
  try {
    const res = await fetchWithTimeout(`${API_ORIGIN}/telemetry/pageview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: SITE_ORIGIN,
      },
      body: JSON.stringify({ path: "/", authState: "logged_out" }),
    });
    if (res.status !== 204) {
      errors.push(`API POST /telemetry/pageview with bot UA expected 204, got ${res.status}`);
    }
  } catch (err) {
    errors.push(`API POST /telemetry/pageview bot check failed: ${err?.message || err}`);
  }

  if (errors.length === 0) {
    console.log(
      `✅ Live smoke test passed (${liveRoutes.length} production routes + API /health, /polls, and bot-telemetry exclusion verified).`
    );
  }
}

if (LIVE_MODE) {
  await runLiveSmoke();
} else {
  runStaticSmoke();
}

if (errors.length > 0) {
  console.error(`❌ Smoke test failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
  for (const e of errors) console.error(`   - ${e}`);
  process.exit(1);
}
