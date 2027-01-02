#!/usr/bin/env node
/**
 * Regression test suite for BrandBite's editorial & publishing pipeline.
 * Locks in every major failure class discovered in production so fixes never regress.
 */
import assert from "node:assert/strict";
import { classifyBrand, classifyCategory, classifyCrossover } from "./sync-feeds.mjs";
import { auditPost, computeQualityMetrics } from "./audit-recent-posts.mjs";
import { stripNegativePromoFiller, trimSeoTitleAtWord } from "./article-reader.mjs";
import { buildRichPlatformCaptions } from "./social-captions.mjs";
import { isActionableDropEmail } from "./fetch-drop-emails.mjs";
import { clampMetaAtWord } from "./queue-buffer.mjs";
import { formatStoryHeadline } from "./render-story-card.mjs";

// 1. Blind-item negated competitor headlines must NOT bind to negated brands
{
  const res = classifyBrand(
    "Not Starbucks, Not Dunkin': This Beloved Booming Coffee Chain Opened Over 500 Locations — 7 Brew expands nationwide"
  );
  assert.equal(res.brandSlug, "7-brew", `Expected 7-brew, got ${res.brandSlug}`);
}

// 2. False crossovers (comparisons, dupes, negations, competitor pairs) must return isCrossover=false
for (const title of [
  "Not Starbucks, Not Dunkin': This Beloved Booming Coffee Chain Opened Over 500 Locations",
  "KFC vs Popeyes Value Menus (2026): Best Deals Compared",
  "Subway Tops Jimmy John's, Jersey Mike's Among Boomers (Dec 2026)",
  "Costco Breakfast Sandwich: Starbucks Double-Smoked Bacon Dupe (2026)",
  "Papa Johns Crust Beats Domino's & Pizza Hut (2026): Freshness Wins",
  "Taco Bell Breakfast Quesadilla Bacon: Heavier Than Egg McMuffin (2026)",
  "Taco Bell Spicy Potato Soft Taco Outshines Doritos Line (2027): Flavor & Price",
  "Aldi and Trader Joe's Holiday Panettone Taste Test",
]) {
  const res = classifyCrossover(title);
  assert.equal(res.isCrossover, false, `False crossover detected for: "${title}"`);
}

// 3. Real brand collaborations must still return isCrossover=true
for (const title of [
  "Krispy Kreme Cinnamon Roll: Biscoff Cookie Crumbles",
  "7-Eleven Trolli Spicy Mango Slurpee Spotted In-Store",
  "Dunkin' Reese's Puffs Peanut Butter Mocha Cereal",
  "McDonald's x Grinch Holiday Meal Drops Nationwide",
]) {
  const res = classifyCrossover(title);
  assert.equal(res.isCrossover, true, `Missed real crossover for: "${title}"`);
}

// 4. Category inference for unregistered sweet brands (e.g. Mrs. Fields drop emails)
{
  const cat = classifyCategory("Mrs. Fields Polar Bear Cookie Towers (2026): Prices & Details");
  assert.equal(cat, "Cookies & Sweets", `Expected Cookies & Sweets, got ${cat}`);
}

// 5. trimSeoTitleAtWord never leaves dangling bare price "$6"
{
  const trimmed = trimSeoTitleAtWord(
    "Shake Shack Cage-Free Chicken & Long John Silver's $6 Chicken Basket",
    55
  );
  assert.ok(!/\$\d+$/.test(trimmed), `Dangling price in seoTitle: "${trimmed}"`);
}

// 6. auditPost catches BRAND_TITLE_MISMATCH, IMAGE_BRAND_MISMATCH, FAKE_CROSSOVER, CATEGORY_TITLE_MISMATCH, DANGLING_SEO_TITLE
{
  const badBrand = auditPost({
    slug: "test-7brew",
    title: "7 Brew Coffee Chain Growth 2026: 500+ Locations Opened",
    brand: "Starbucks",
    brandSlug: "starbucks",
    category: "Coffee & Drinks",
    type: "News",
    isCrossover: true,
    image: "https://example.com/7brew.jpg",
    sections: [{ heading: "Growth", items: ["500+ locations"] }],
    body: ["Visit [7 Brew](https://www.7brew.com)."],
  });
  assert.ok(
    badBrand.findings.some((f) => f.code === "BRAND_TITLE_MISMATCH"),
    "Expected BRAND_TITLE_MISMATCH"
  );

  const badImg = auditPost({
    slug: "test-scooters",
    title: "The Daily Bite: Scooter's Coffee & Caribou Coffee Winter Protein Drinks",
    brand: "The Daily Bite",
    brandSlug: "industry-wire",
    category: "Coffee & Drinks",
    type: "Limited-Time Offer",
    image: "https://www.qsrmagazine.com/wp-content/uploads/2026/12/starbucksfood.jpg",
    sections: [{ heading: "Drinks", items: ["Scooter's and Caribou protein drinks"] }],
    body: ["Oat milk available."],
  });
  assert.ok(
    badImg.findings.some((f) => f.code === "IMAGE_BRAND_MISMATCH"),
    "Expected IMAGE_BRAND_MISMATCH"
  );

  const badCatAndSeo = auditPost({
    slug: "test-mrsfields",
    title: "Mrs. Fields Polar Bear Cookie Towers (2026): Prices & Details",
    seoTitle: "Long John Silver's $6",
    brand: "Mrs. Fields",
    brandSlug: "industry-wire",
    category: "Burgers & Sandwiches",
    type: "Deal",
    isCrossover: true,
    image: "https://example.com/cookie.png",
    sections: [{ heading: "Lineup", items: ["Polar Bear Tower: $90"] }],
    body: ["Order online."],
  });
  assert.ok(
    badCatAndSeo.findings.some((f) => f.code === "CATEGORY_TITLE_MISMATCH"),
    "Expected CATEGORY_TITLE_MISMATCH"
  );
  assert.ok(
    badCatAndSeo.findings.some((f) => f.code === "DANGLING_SEO_TITLE"),
    "Expected DANGLING_SEO_TITLE"
  );

  const badXover = auditPost({
    slug: "test-kfc-popeyes",
    title: "KFC vs Popeyes Value Menus (2026): Best Deals Compared",
    brand: "KFC",
    brandSlug: "kfc",
    category: "Chicken & Wings",
    type: "News",
    isCrossover: true,
    image: "https://example.com/chicken.jpg",
    sections: [{ heading: "Deals", items: ["$3.49 bucket"] }],
    body: ["Details."],
  });
  assert.ok(
    badXover.findings.some((f) => f.code === "FAKE_CROSSOVER"),
    "Expected FAKE_CROSSOVER"
  );

  // Mid-title prices and generic basename paths should NOT trigger false positives
  const cleanPriceSeo = auditPost({
    slug: "test-clean-price",
    title: "The Daily Bite: Long John Silver's $6 Chicken Basket",
    seoTitle: "Long John Silver's $6 Chicken Basket & Shake Shack Chicken",
    brand: "The Daily Bite",
    brandSlug: "industry-wire",
    category: "Chicken & Wings",
    type: "Limited-Time Offer",
    image: "https://www.tastingtable.com/img/gallery/not-starbucks-example/l-intro-123.jpg",
    sections: [{ heading: "Deals", items: ["$6 Chicken Basket"] }],
    body: ["Details."],
  });
  assert.equal(cleanPriceSeo.findings.length, 0, `Unexpected findings: ${JSON.stringify(cleanPriceSeo.findings)}`);
}

// 7. Bluesky caption stays <= 290 chars and avoids dangling prepositions before ellipsis
{
  const captions = buildRichPlatformCaptions({
    article: {
      title: "Mrs. Fields Polar Bear Cookie Towers (2026): Prices & Details",
      brand: "Mrs. Fields",
      brandSlug: "industry-wire",
      category: "Cookies & Sweets",
      type: "Deal",
      excerpt:
        "Mrs. Fields introduces new Polar Bear Cookie Towers starting at $90.00, with free standard shipping on orders over $75 nationwide.",
      quickFacts: { price: "$90.00", whereToGet: "Mrs. Fields website" },
    },
    url: "https://eatbrandbite.com/reviews/mrs-fields-polar-bear-cookie-towers-2026-12-30",
  });
  assert.ok(captions.text.length <= 290, `Bluesky caption exceeded 290 chars (${captions.text.length})`);
  assert.ok(
    !/\b(?:with|to|for|of|in|on|at|and|over|the|a|an)…/i.test(captions.text),
    `Dangling preposition before ellipsis in Bluesky caption: "${captions.text}"`
  );
}

// 8. North-star quality metrics compute cleanly
{
  const samplePosts = [
    { slug: "a", title: "Mrs. Fields Cookies", type: "Deal", isCrossover: false },
    { slug: "b", title: "KFC vs Popeyes", type: "News", isCrossover: false },
    { slug: "c", title: "Krispy Kreme x Biscoff", type: "Limited-Time Offer", isCrossover: true },
  ];
  const sampleResults = [
    { slug: "a", findings: [] },
    { slug: "b", findings: [] },
    { slug: "c", findings: [] },
  ];
  const sampleEvents = [{ slug: "b", action: "repaired", codes: ["FAKE_CROSSOVER"] }];
  const m = computeQualityMetrics(samplePosts, sampleResults, sampleEvents);
  assert.equal(m.firstPassCleanCount, 2);
  assert.equal(m.firstPassCleanPct, 67);
  assert.equal(m.realDropCount, 2);
  assert.equal(m.aggregatorNewsCount, 1);
  assert.equal(m.crossoverPublishedCount, 1);
  assert.equal(m.falseCrossoverCount, 0);
  assert.equal(m.falseCrossoversBlockedOrRepaired, 1);
}

// 9. Onboarding / evergreen loyalty tier-chart emails must be blocked by isActionableDropEmail
{
  const starbucksNmo = {
    subject: "Ways to redeem your Stars",
    textBody:
      "Starbucks Rewards members can redeem 25 Stars for $1 off a drink customization, 60 Stars for up to $2 off an order, 100 Stars for brewed coffee or bakery items, and 200 Stars for a handcrafted drink. Green tier earns 1 Star per $1, Gold earns 1.2 Stars per $1, and Reserve earns 1.7 Stars per $1.",
    images: [
      "https://cloudassets.starbucks.com/is/image/sbuxcorp/FY26_NMO_Step6_HERO?fmt=png-alpha",
    ],
    codes: [],
    isConfirmation: false,
    processed: false,
  };
  assert.equal(
    isActionableDropEmail(starbucksNmo),
    false,
    "Expected Starbucks NMO onboarding tier email to be filtered out"
  );

  const realTimedDeal = {
    subject: "31% off scoops today only at Baskin-Robbins",
    textBody:
      "Celebrate the 31st with Baskin-Robbins! Rewards members get 31% off all scoops today only through December 31 in-shop or in the BR App. Excludes waffle cones, toppings, and sundaes.",
    images: ["https://baskinrobbins.example.com/26_BR_C31_Hero_F.jpg"],
    codes: [],
    isConfirmation: false,
    processed: false,
  };
  assert.equal(
    isActionableDropEmail(realTimedDeal),
    true,
    "Expected real timed 31% off deal email to remain actionable"
  );
}

// 10. clampMetaAtWord terminates long subtitles at clean clause boundaries without dangling "through…"
{
  const clamped = clampMetaAtWord(
    "Get a plush Diet Coke bouquet with two cans, a heart-shaped sentiment, and roses for $19.99 at Walmart, or try your luck to win one on January 4 through the Diet Coke website.",
    158
  );
  assert.ok(!clamped.endsWith("…"), `Expected complete sentence without ellipsis, got: "${clamped}"`);
  assert.ok(clamped.length <= 158, `Expected <= 158 chars, got ${clamped.length}`);
}

// 11. formatStoryHeadline strips (2027) cleanly without leaving "Line :" spacing or SEO suffix junk
{
  const headline = formatStoryHeadline(
    "Taco Bell Spicy Potato Soft Taco Outshines Doritos Line (2027): Flavor & Price",
    "FOOD NEWS"
  );
  assert.ok(!/\s:/.test(headline), `Stray space before colon in Story headline: "${headline}"`);
  assert.equal(headline, "Taco Bell Spicy Potato Soft Taco Outshines Doritos Line");
}

// 12. stripNegativePromoFiller removes "with no verified promo code available" filler cleanly
{
  const cleaned1 = stripNegativePromoFiller(
    "Try the Cheese King sandwich, part of the lineup, with no verified promo code available."
  );
  assert.equal(cleaned1, "Try the Cheese King sandwich, part of the lineup.");

  const cleaned2 = stripNegativePromoFiller(
    "Visit participating stores for perks, with no promo code needed. Standout pick: app ordering."
  );
  assert.equal(cleaned2, "Visit participating stores for perks. Standout pick: app ordering.");
}

console.log("✅ Editorial pipeline regression tests passed (12/12 suites).");
