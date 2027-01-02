#!/usr/bin/env node
/**
 * Unit regression tests for scripts/site-worker.mjs (canonical redirects,
 * aged-out roundup 302 fallbacks, cache hygiene, security headers & llms.txt MIME).
 */
import assert from "node:assert/strict";
import siteWorker from "./site-worker.mjs";

function makeEnv(statusByPath = {}, contentTypeByPath = {}) {
  return {
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        const status = statusByPath[u.pathname] ?? 200;
        const ct = contentTypeByPath[u.pathname] ?? "text/html; charset=utf-8";
        return new Response(status === 200 ? "<html><body>ok</body></html>" : "Not Found", {
          status,
          headers: { "Content-Type": ct },
        });
      },
    },
  };
}

// 1. www -> apex and http -> https 301 canonical redirects
{
  const resWww = await siteWorker.fetch(
    new Request("https://www.eatbrandbite.com/deals?x=1", {
      headers: { "x-forwarded-proto": "https" },
    }),
    makeEnv()
  );
  assert.equal(resWww.status, 301);
  assert.equal(resWww.headers.get("Location"), "https://eatbrandbite.com/deals?x=1");

  const resHttp = await siteWorker.fetch(
    new Request("http://eatbrandbite.com/live", {
      headers: { "x-forwarded-proto": "http" },
    }),
    makeEnv()
  );
  assert.equal(resHttp.status, 301);
  assert.equal(resHttp.headers.get("Location"), "https://eatbrandbite.com/live");
}

// 2. Explicit legacy slug redirects (including trailing slash normalization, zero loops)
const legacyExpectations = [
  ["/brands/churchs-texas-chicken", 301, "/brands/churchs-chicken"],
  ["/brands/churchs-texas-chicken/", 301, "/brands/churchs-chicken"],
  ["/reviews/sales-wave-2026-12-04", 301, "/reviews/sales-wave-2026-12-18"],
  ["/reviews/sales-wave-2026-12-06", 301, "/reviews/sales-wave-2026-12-18"],
  ["/reviews/christmas-2026-grocery-snack-roundup", 301, "/reviews/2026-holiday-fast-food-and-snack-drops"],
  ["/reviews/ben-and-jerrys-razz-up-limited-batch-review-2026", 301, "/reviews/ben-and-jerrys-razz-up-crackling-fudge-ice-cream-2026"],
  ["/reviews/starbucks-rewards-redeem-stars-jan-2027-2027-01-01", 302, "/brands/starbucks"],
];
for (const [fromPath, expectedStatus, expectedTarget] of legacyExpectations) {
  const res = await siteWorker.fetch(
    new Request(`https://eatbrandbite.com${fromPath}`),
    makeEnv()
  );
  assert.equal(res.status, expectedStatus, `Expected ${expectedStatus} for ${fromPath}`);
  assert.equal(
    res.headers.get("Location"),
    `https://eatbrandbite.com${expectedTarget}`,
    `Unexpected redirect target for ${fromPath}`
  );
  // Ensure target does not redirect again (no chains/loops)
  const hop2 = await siteWorker.fetch(
    new Request(`https://eatbrandbite.com${expectedTarget}`),
    makeEnv()
  );
  assert.equal(hop2.status, 200, `Redirect target ${expectedTarget} should resolve directly without chaining`);
}

// 3. Aged-out daily trend roundups redirect 302 -> /reviews on 404, but live ones stay 200
{
  const agedRes = await siteWorker.fetch(
    new Request("https://eatbrandbite.com/reviews/sales-wave-2025-11-01"),
    makeEnv({ "/reviews/sales-wave-2025-11-01": 404 })
  );
  assert.equal(agedRes.status, 302);
  assert.equal(agedRes.headers.get("Location"), "https://eatbrandbite.com/reviews");

  const liveRes = await siteWorker.fetch(
    new Request("https://eatbrandbite.com/reviews/sales-wave-2026-12-28"),
    makeEnv({ "/reviews/sales-wave-2026-12-28": 200 })
  );
  assert.equal(liveRes.status, 200);
}

// 4. 4xx/5xx responses are NEVER edge-cached; static chunks get immutable only on 200
{
  const notFoundRes = await siteWorker.fetch(
    new Request("https://eatbrandbite.com/reviews/does-not-exist"),
    makeEnv({ "/reviews/does-not-exist": 404 })
  );
  assert.equal(notFoundRes.status, 404);
  assert.equal(notFoundRes.headers.get("Cache-Control"), "no-store");

  const staticOk = await siteWorker.fetch(
    new Request("https://eatbrandbite.com/_next/static/chunks/app.js"),
    makeEnv({ "/_next/static/chunks/app.js": 200 }, { "/_next/static/chunks/app.js": "application/javascript" })
  );
  assert.equal(staticOk.headers.get("Cache-Control"), "public, max-age=31536000, immutable");

  const static404 = await siteWorker.fetch(
    new Request("https://eatbrandbite.com/_next/static/chunks/missing.js"),
    makeEnv({ "/_next/static/chunks/missing.js": 404 })
  );
  assert.equal(static404.headers.get("Cache-Control"), "no-store");
}

// 5. llms.txt gets text/markdown MIME + security & Link headers on HTML
{
  const llmsRes = await siteWorker.fetch(
    new Request("https://eatbrandbite.com/llms.txt"),
    makeEnv({ "/llms.txt": 200 }, { "/llms.txt": "text/plain" })
  );
  assert.equal(llmsRes.headers.get("Content-Type"), "text/markdown; charset=utf-8");
  assert.match(llmsRes.headers.get("Cache-Control") || "", /max-age=300/);

  const htmlRes = await siteWorker.fetch(
    new Request("https://eatbrandbite.com/"),
    makeEnv()
  );
  assert.equal(htmlRes.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(htmlRes.headers.get("X-Frame-Options"), "SAMEORIGIN");
  assert.match(htmlRes.headers.get("Strict-Transport-Security") || "", /max-age=31536000/);
  assert.match(htmlRes.headers.get("Link") || "", /llms\.txt/);
}

console.log("✅ Site worker redirect, cache & security tests passed.");
