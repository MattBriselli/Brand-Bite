#!/usr/bin/env node
/**
 * Unit regression tests for BrandBite's "Freshness Is King" promotion guard.
 * Runs automatically inside scripts/verify-site-integrity.mjs before every build.
 */
import assert from "node:assert/strict";
import {
  formatUpdatedFreshnessLabel,
  getEndingSoonInfo,
  getPromotionFreshness,
  isStaleForPromotion,
} from "../src/lib/timeliness.ts";

// 1. National Cookie Day (Dec. 4, 2026) — single-day event with 24h post-day grace window
const nationalCookieDay = {
  title: "National Cookie Day 2026: Every Free Cookie, BOGO Deal & Promo Code for Dec. 4",
  subtitle:
    "From free cookies at Great American Cookies, Subway, and Circle K to Insomnia's one-day-only Chocolate Meltdown — here's your full Dec. 4 game plan.",
  publishedAt: "2026-12-03",
  publishedTimestamp: "2026-12-04T02:38:00Z",
  ltoEndDate: "Dec 4, 2026 (select offers through Dec 23)",
  quickFacts: {
    launchDate: "Friday, Dec 4, 2026",
    endDate: "Dec 4 (select promos through Dec 23)",
  },
};

// On Dec 4 (day of event): FRESH
assert.equal(
  isStaleForPromotion(nationalCookieDay, Date.UTC(2026, 11, 4, 18, 0, 0)),
  false,
  "National Cookie Day must stay fresh on Dec 4"
);

// On Dec 5 afternoon (< 24h after Dec 4 ends at Dec 5 04:59 UTC): FRESH
assert.equal(
  isStaleForPromotion(nationalCookieDay, Date.UTC(2026, 11, 5, 20, 0, 0)),
  false,
  "National Cookie Day must stay fresh within 24h after Dec 4"
);

// On Dec 6 (> 24h after Dec 4 ends): STALE!
const dec6Res = getPromotionFreshness(nationalCookieDay, Date.UTC(2026, 11, 6, 12, 0, 0));
assert.equal(dec6Res.stale, true, "National Cookie Day must become stale >24h after Dec 4");
assert.equal(dec6Res.reason, "single-day-passed");

// On Dec 28 (today): STALE!
assert.equal(
  isStaleForPromotion(nationalCookieDay, Date.UTC(2026, 11, 28, 8, 0, 0)),
  true,
  "National Cookie Day must NEVER be promoted on Dec 28"
);

// 2. Wire item mentioning National Cookie Day without explicit date in title
const insomniaCookieDayWire = {
  title:
    "Insomnia Cookies Celebrates National Cookie Day With a New Flavor and It's Only Available for 24 Hours - Parade Magazine",
  publishedAt: "2026-12-04T14:00:00Z",
};
assert.equal(
  isStaleForPromotion(insomniaCookieDayWire, Date.UTC(2026, 11, 6, 12, 0, 0)),
  true,
  "Wire story about National Cookie Day / 24 Hours must drop after 24h grace window"
);

// 3. Christmas Day open hours / deals — fresh on Dec 25 & Dec 26, stale by Dec 27
const christmasDayPost = {
  title: "Restaurants Open on Christmas Day 2026",
  publishedAt: "2026-12-23",
};
assert.equal(
  isStaleForPromotion(christmasDayPost, Date.UTC(2026, 11, 25, 18, 0, 0)),
  false,
  "Christmas Day guide should stay fresh on Dec 25"
);
assert.equal(
  isStaleForPromotion(christmasDayPost, Date.UTC(2026, 11, 27, 12, 0, 0)),
  true,
  "Christmas Day guide must become stale >24h after Dec 25"
);

// 4. Explicitly expired multi-day deal
const expiredDeal = {
  title: "Arby's Free Roast Beef Slider Week",
  publishedAt: "2026-12-10",
  quickFacts: { endDate: "Dec 18, 2026" },
};
assert.equal(
  isStaleForPromotion(expiredDeal, Date.UTC(2026, 11, 20, 12, 0, 0)),
  true,
  "Deal past explicit endDate must be marked stale"
);

// 5. Active winter / multi-week promo still running through Jan 5, 2027: FRESH on Dec 28
const activeWinterDrop = {
  title: "Aldi Winter Finds & Holiday Treats Lineup",
  publishedAt: "2026-12-26",
  quickFacts: { endDate: "Through Jan 5, 2027" },
};
assert.equal(
  isStaleForPromotion(activeWinterDrop, Date.UTC(2026, 11, 28, 12, 0, 0)),
  false,
  "Active multi-week promo through Jan 5 must stay fresh on Dec 28"
);

// 6. Evergreen first-hand review with no end date: FRESH
const evergreenReview = {
  title: "Review: Entenmann's Hot Cocoa Marshmallow Donuts",
  publishedAt: "2026-12-05",
};
assert.equal(
  isStaleForPromotion(evergreenReview, Date.UTC(2026, 11, 28, 12, 0, 0)),
  false,
  "Evergreen product review without expiration should remain fresh"
);

// 7. Ending-Soon (<48h) urgency boost: active deal ending tomorrow vs next week vs expired
const endingTomorrowDeal = {
  title: "Chipotle BOGO Entree Week",
  publishedAt: "2026-12-24",
  quickFacts: { endDate: "Dec 29, 2026" },
};
const soonInfo = getEndingSoonInfo(endingTomorrowDeal, Date.UTC(2026, 11, 28, 12, 0, 0));
assert.equal(soonInfo.isEndingSoon, true, "Deal ending Dec 29 should trigger ending-soon boost on Dec 28");
assert.equal(soonInfo.label, "Ends in 41h");

const notSoonDeal = getEndingSoonInfo(activeWinterDrop, Date.UTC(2026, 11, 28, 12, 0, 0));
assert.equal(notSoonDeal.isEndingSoon, false, "Deal ending Jan 5 should not trigger 48h ending-soon on Dec 28");

const alreadyEndedDeal = getEndingSoonInfo(expiredDeal, Date.UTC(2026, 11, 20, 12, 0, 0));
assert.equal(alreadyEndedDeal.isEndingSoon, false, "Expired deal must never trigger ending-soon boost");

// 8. Hour-first freshness labels (<48h always show hours over days)
assert.equal(
  formatUpdatedFreshnessLabel("Dec 28, 2026", Date.UTC(2026, 11, 28, 12, 0, 0), "2026-12-28T09:18:00Z"),
  "Updated 2h ago"
);
assert.equal(
  formatUpdatedFreshnessLabel("2026-12-27T06:00:00Z", Date.UTC(2026, 11, 28, 12, 0, 0)),
  "Updated 30h ago"
);
assert.equal(
  formatUpdatedFreshnessLabel("Dec 28, 2026", Date.UTC(2026, 11, 28, 12, 0, 0)),
  "Updated Today"
);

console.log("✅ Freshness Is King, Ending-Soon & Hour-First unit tests passed (8/8 suites).");
