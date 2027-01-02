import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";

function createMockDb({ ownerIpMatch = false } = {}) {
  const calls = [];
  const ownerIpCalls = [];
  const isOwnerIpSql = (sql) => /owner_ip_hashes/i.test(sql);
  const makeStmt = (sql, bound = []) => ({
    sql,
    bound,
    bind(...args) {
      return makeStmt(sql, args);
    },
    async run() {
      (isOwnerIpSql(sql) ? ownerIpCalls : calls).push({ kind: "run", sql, bound });
      return { success: true, meta: { changes: 1 } };
    },
    async all() {
      (isOwnerIpSql(sql) ? ownerIpCalls : calls).push({ kind: "all", sql, bound });
      return { results: [] };
    },
    async first() {
      (isOwnerIpSql(sql) ? ownerIpCalls : calls).push({ kind: "first", sql, bound });
      if (isOwnerIpSql(sql)) {
        return ownerIpMatch ? { hit: 1 } : null;
      }
      return null;
    },
  });

  return {
    calls,
    ownerIpCalls,
    prepare(sql) {
      return makeStmt(sql);
    },
    async batch(stmts) {
      for (const s of stmts) {
        (isOwnerIpSql(s.sql) ? ownerIpCalls : calls).push({ kind: "batch", sql: s.sql, bound: s.bound });
      }
      return stmts.map(() => ({ success: true, meta: { changes: 1 } }));
    },
  };
}

function makeReq(path, body, { ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36", origin = "https://eatbrandbite.com", cookie = "" } = {}) {
  const headers = new Headers({
    "Content-Type": "application/json",
    "CF-Connecting-IP": "203.0.113.10",
  });
  if (ua !== null) headers.set("User-Agent", ua);
  if (origin) headers.set("Origin", origin);
  if (cookie) headers.set("Cookie", cookie);
  return new Request(`https://api.eatbrandbite.com${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

const BOT_USER_AGENTS = [
  "Mediapartners-Google",
  "AdsBot-Google (+http://www.google.com/adsbot.html)",
  "APIs-Google (+https://developers.google.com/webmasters/APIs-Google.html)",
  "Mozilla/5.0 (compatible; Google-Read-Aloud; +https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers)",
  "Mozilla/5.0 (compatible; Google-InspectionTool/1.0)",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0.0.0 Safari/537.36",
  "Playwright/1.48.0",
  "Puppeteer",
  "Chrome-Lighthouse",
  "GTmetrix",
  "Pingdom.com_bot_version_1.4",
  "UptimeRobot/2.0",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  "Perplexity-User/1.0",
  "Claude-User/1.0",
  "Meta-ExternalAgent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "Google-Extended",
  "anthropic-ai",
  "Baiduspider/2.0",
  "Yahoo! Slurp",
  "",
  null,
];

const TELEMETRY_SAMPLES = [
  ["/telemetry/pageview", { path: "/reviews/test", authState: "logged_out", sessionId: "abc" }],
  ["/telemetry/card-view", { itemId: "item-1", cardTitle: "Test Card", brandSlug: "taco-bell" }],
  ["/telemetry/promo-copy", { brandSlug: "dominos", promoCode: "SAVE50", articleSlug: "dominos-deal" }],
  ["/telemetry/auth-funnel", { step: "interstitial_shown" }],
  ["/telemetry/search", { query: "taco bell", zeroResults: false }],
  ["/telemetry/newsletter-signup", { placement: "footer" }],
  ["/telemetry/share", { path: "/polls#weekly-1", channel: "poll_share" }],
  [
    "/telemetry/outbound-click",
    {
      surface: "tracker_product",
      brandSlug: "crumbl",
      itemSlug: "milk-chocolate-chip",
      targetUrl: "https://www.crumblcookies.com/menu?ref=brandbite",
    },
  ],
];

test("Bot and empty User-Agents return 204 with zero D1 writes across all telemetry endpoints", async () => {
  for (const [path, body] of TELEMETRY_SAMPLES) {
    for (const ua of BOT_USER_AGENTS) {
      const db = createMockDb();
      const res = await worker.fetch(makeReq(path, body, { ua }), { DB: db });
      assert.equal(res.status, 204, `Expected 204 for ${path} with UA=${JSON.stringify(ua)}`);
      assert.equal(db.calls.length, 0, `Expected 0 D1 calls for ${path} with UA=${JSON.stringify(ua)}`);
    }
  }
});

test("Human browser User-Agent writes daily-counter rows for all telemetry endpoints", async () => {
  for (const [path, body] of TELEMETRY_SAMPLES) {
    const db = createMockDb();
    const res = await worker.fetch(makeReq(path, body), { DB: db });
    assert.equal(res.status, 202, `Expected 202 for ${path}`);
    assert.ok(db.calls.length > 0, `Expected D1 write for ${path}`);
  }
});

test("Promo copy normalizes code, brand, and article slug", async () => {
  const db = createMockDb();
  const res = await worker.fetch(
    makeReq("/telemetry/promo-copy", {
      brandSlug: "Domino's!!",
      promoCode: "  free-pizza ",
      articleSlug: "Holiday-Deal-2026",
    }),
    { DB: db }
  );
  assert.equal(res.status, 202);
  assert.equal(db.calls.length, 1);
  assert.match(db.calls[0].sql, /INSERT INTO promo_code_copies/);
  assert.equal(db.calls[0].bound[1], "dominos");
  assert.equal(db.calls[0].bound[2], "FREE-PIZZA");
  assert.equal(db.calls[0].bound[3], "holiday-deal-2026");
});

test("Auth funnel accepts only valid steps and rejects unknown steps", async () => {
  for (const step of ["interstitial_shown", "auth_started", "handle_shown", "completed"]) {
    const db = createMockDb();
    const res = await worker.fetch(makeReq("/telemetry/auth-funnel", { step }), { DB: db });
    assert.equal(res.status, 202);
    assert.equal(db.calls[0].bound[1], step);
  }
  const dbBad = createMockDb();
  const badRes = await worker.fetch(makeReq("/telemetry/auth-funnel", { step: "bogus" }), { DB: dbBad });
  assert.equal(badRes.status, 400);
  assert.equal(dbBad.calls.length, 0);
});

test("Search telemetry normalizes query, records zero_results flag, and skips PII", async () => {
  const db = createMockDb();
  const res = await worker.fetch(
    makeReq("/telemetry/search", { query: "  Ben & Jerry's  ", zeroResults: true }),
    { DB: db }
  );
  assert.equal(res.status, 202);
  assert.equal(db.calls[0].bound[1], "ben & jerry's");
  assert.equal(db.calls[0].bound[2], 1);

  const dbPii = createMockDb();
  const piiRes = await worker.fetch(
    makeReq("/telemetry/search", { query: "matt@example.com", zeroResults: true }),
    { DB: dbPii }
  );
  assert.equal(piiRes.status, 204);
  assert.equal(dbPii.calls.length, 0);
});

test("Share telemetry strips query strings and preserves clean path + fragment", async () => {
  const db = createMockDb();
  const res = await worker.fetch(
    makeReq("/telemetry/share", {
      path: "https://eatbrandbite.com/polls?utm_source=ig#weekly-cookie",
      channel: "poll_share",
    }),
    { DB: db }
  );
  assert.equal(res.status, 202);
  assert.equal(db.calls[0].bound[1], "/polls#weekly-cookie");
  assert.equal(db.calls[0].bound[2], "poll_share");
});

test("Outbound click normalizes surface, slugs, and extracts clean target host without query params", async () => {
  const db = createMockDb();
  const res = await worker.fetch(
    makeReq("/telemetry/outbound-click", {
      surface: "tracker_product",
      brandSlug: "Ben & Jerry's!",
      itemSlug: "Chubby-Hubby!!",
      targetUrl: "https://www.benjerry.com/flavors/chubby-hubby?utm_source=brandbite&token=secret",
    }),
    { DB: db }
  );
  assert.equal(res.status, 202);
  assert.equal(db.calls.length, 1);
  assert.match(db.calls[0].sql, /INSERT INTO outbound_clicks_daily/);
  assert.equal(db.calls[0].bound[1], "tracker_product");
  assert.equal(db.calls[0].bound[2], "benjerrys");
  assert.equal(db.calls[0].bound[3], "chubby-hubby");
  assert.equal(db.calls[0].bound[4], "benjerry.com");
});

test("Pageview telemetry ignores private /drops-inbox path", async () => {
  const db = createMockDb();
  const res = await worker.fetch(
    makeReq("/telemetry/pageview", { path: "/drops-inbox", authState: "logged_in", sessionId: "owner" }),
    { DB: db }
  );
  assert.equal(res.status, 204);
  assert.equal(db.calls.length, 0);
});

test("Drop emails endpoint rejects missing credentials with 401 and logs audit warning", async () => {
  const db = createMockDb();
  const res = await worker.fetch(
    new Request("https://api.eatbrandbite.com/drop-emails", {
      method: "GET",
      headers: { "CF-Connecting-IP": "203.0.113.55", "User-Agent": "Mozilla/5.0" },
    }),
    { DB: db, GH_WORKFLOW_TOKEN: "secret-token" }
  );
  assert.equal(res.status, 401);
  assert.equal(db.calls.length, 0);
});

test("Feedback endpoint rejects disallowed Origin with 403", async () => {
  const db = createMockDb();
  const res = await worker.fetch(
    makeReq("/feedback", { topic: "bug", message: "hello world" }, { origin: "https://evil.example" }),
    { DB: db }
  );
  assert.equal(res.status, 403);
  assert.equal(db.calls.length, 0);
});

test("Pageview and card-view telemetry preserve owner authState for isolated owner tracking", async () => {
  const dbPv = createMockDb();
  const pvRes = await worker.fetch(
    makeReq("/telemetry/pageview", { path: "/trackers", authState: "owner", sessionId: "matt" }),
    { DB: dbPv }
  );
  assert.equal(pvRes.status, 202);
  assert.equal(dbPv.calls[0].bound[1], "owner");
  assert.equal(dbPv.calls[1].bound[1], "owner");

  const dbCv = createMockDb();
  const cvRes = await worker.fetch(
    makeReq("/telemetry/card-view", {
      itemId: "item-owner-test",
      cardTitle: "Owner Test",
      brandSlug: "crumbl",
      authState: "owner",
      sessionId: "matt",
    }),
    { DB: dbCv }
  );
  assert.equal(cvRes.status, 202);
  assert.equal(dbCv.calls[0].bound[8], "owner");
});

test("Localhost and staging origins return 204 with zero D1 writes across all telemetry endpoints and /clicks", async () => {
  const nonProdOrigins = [
    "http://localhost:3000",
    "https://brandbite-feed.web.app",
    "https://brandbite-feed.firebaseapp.com",
  ];
  const samples = [
    ...TELEMETRY_SAMPLES,
    ["/clicks", { itemId: "item-1", brandSlug: "taco-bell", clientId: "local-dev" }],
  ];

  for (const origin of nonProdOrigins) {
    for (const [path, body] of samples) {
      const db = createMockDb();
      const res = await worker.fetch(makeReq(path, body, { origin }), { DB: db });
      assert.equal(res.status, 204, `Expected 204 for ${path} from ${origin}`);
      assert.equal(db.calls.length, 0, `Expected 0 D1 calls for ${path} from ${origin}`);
    }
  }

  // Also block when Origin is omitted (e.g. same-site/scripted) but Referer is localhost
  const dbRef = createMockDb();
  const reqWithLocalReferer = new Request("https://api.eatbrandbite.com/telemetry/pageview", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": "203.0.113.10",
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36",
      Referer: "http://localhost:3000/deals",
    },
    body: JSON.stringify({ path: "/deals", authState: "logged_out", sessionId: "dev" }),
  });
  const refRes = await worker.fetch(reqWithLocalReferer, { DB: dbRef });
  assert.equal(refRes.status, 204);
  assert.equal(dbRef.calls.length, 0);
});

test("Known owner IP auto-classifies logged_out pageviews as owner and drops event telemetry", async () => {
  const dbPv = createMockDb({ ownerIpMatch: true });
  const pvRes = await worker.fetch(
    makeReq("/telemetry/pageview", { path: "/deals", authState: "logged_out", sessionId: "fresh-incognito" }),
    { DB: dbPv }
  );
  assert.equal(pvRes.status, 202);
  assert.equal(dbPv.calls[0].bound[1], "owner");
  assert.equal(dbPv.calls[1].bound[1], "owner");

  const dbSearch = createMockDb({ ownerIpMatch: true });
  const searchRes = await worker.fetch(
    makeReq("/telemetry/search", { query: "mcdonalds", resultsCount: 5 }),
    { DB: dbSearch }
  );
  assert.equal(searchRes.status, 204);
  assert.equal(dbSearch.calls.length, 0);
});

test("Pageview telemetry drops Next.js and static asset paths with 204", async () => {
  const db = createMockDb();
  for (const assetPath of ["/_next/static/chunks/app/layout-9270235fed68ddf3.js", "/favicon.ico", "/robots.txt"]) {
    const res = await worker.fetch(
      makeReq("/telemetry/pageview", { path: assetPath, authState: "logged_out", sessionId: "test" }),
      { DB: db }
    );
    assert.equal(res.status, 204, `Expected 204 for ${assetPath}`);
  }
  assert.equal(db.calls.length, 0);
});

test("bb_owner=1 cookie classifies logged_out pageviews as owner and drops event telemetry", async () => {
  const dbPv = createMockDb();
  const pvRes = await worker.fetch(
    makeReq("/telemetry/pageview", { path: "/polls", authState: "logged_out", sessionId: "fresh" }, { cookie: "bb_owner=1" }),
    { DB: dbPv }
  );
  assert.equal(pvRes.status, 202);
  assert.equal(dbPv.calls[0].bound[1], "owner");
  assert.equal(dbPv.ownerIpCalls.length, 1);

  const dbOutbound = createMockDb();
  const outRes = await worker.fetch(
    makeReq("/telemetry/outbound-click", { surface: "deals", brandSlug: "wendys", targetUrl: "https://wendys.com" }, { cookie: "bb_owner=1" }),
    { DB: dbOutbound }
  );
  assert.equal(outRes.status, 204);
  assert.equal(dbOutbound.calls.length, 0);
});

test("Scheduled 09:17 UTC 3h cron dispatches daily CI live smoke alongside sync-feeds", async () => {
  const originalFetch = globalThis.fetch;
  const dispatched = [];
  globalThis.fetch = async (url, init) => {
    dispatched.push({ url: String(url), body: JSON.parse(init?.body || "{}") });
    return new Response(null, { status: 204 });
  };
  try {
    await worker.scheduled(
      { cron: "17 */3 * * *", scheduledTime: Date.UTC(2027, 0, 2, 9, 17, 0) },
      { GH_WORKFLOW_TOKEN: "test-token" }
    );
    assert.equal(dispatched.length, 2);
    assert.match(dispatched[0].url, /\/actions\/workflows\/sync-feeds\.yml\/dispatches$/);
    assert.match(dispatched[1].url, /\/actions\/workflows\/ci\.yml\/dispatches$/);
    assert.deepEqual(dispatched[1].body, { ref: "main", inputs: { run_live_smoke: "true" } });

    dispatched.length = 0;
    await worker.scheduled(
      { cron: "17 */3 * * *", scheduledTime: Date.UTC(2027, 0, 2, 15, 17, 0) },
      { GH_WORKFLOW_TOKEN: "test-token" }
    );
    assert.equal(dispatched.length, 1);
    assert.match(dispatched[0].url, /\/actions\/workflows\/sync-feeds\.yml\/dispatches$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Internal BrandBite automation User-Agents return 204 with zero D1 writes", async () => {
  const db = createMockDb();
  for (const ua of [
    "BrandBite-Daily-Digest/1.0",
    "BrandBite-Daily-DigestBot/1.0",
    "BrandBite-CI-SmokeBot/1.0 (+https://eatbrandbite.com)",
    "BrandBite-Cloudflare-Cron/1.0",
    "BrandBite-PollsManifestBot/1.0",
    "Mozilla/5.0 (compatible; BrandBite-SocialBot/1.0)",
  ]) {
    const res = await worker.fetch(
      makeReq("/telemetry/pageview", { path: "/", authState: "logged_out" }, { ua }),
      { DB: db }
    );
    assert.equal(res.status, 204, `Expected 204 for internal UA "${ua}"`);
  }
  assert.equal(db.calls.length, 0, "Internal BrandBite UAs must never write to D1");
});
