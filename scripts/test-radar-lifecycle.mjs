#!/usr/bin/env node
/**
 * Unit regression tests for Coming Soon / Just Landed / Temporal lifecycle rules.
 * Runs automatically inside scripts/verify-site-integrity.mjs before every build.
 */
import assert from "node:assert/strict";
import {
  classifyRadarKind,
  extractExplicitLaunchDateMs,
  isLaunchedAnnouncement,
} from "../src/lib/radar-lifecycle.ts";

const DEC_27_2026 = Date.UTC(2026, 11, 27, 16, 0, 0);
const DEC_21_2026 = Date.UTC(2026, 11, 21, 16, 0, 0);

// 1. Future-dated headlines must NEVER be classified as already launched
assert.equal(
  isLaunchedAnnouncement(
    "Dunkin' banana milk and protein drinks arrive Dec. 30",
    "",
    DEC_21_2026,
    DEC_27_2026
  ),
  false,
  "Future launch date (Dec. 30 on Dec. 27) must not be marked as launched"
);

// 2. Once the explicit launch date passes, the same headline IS launched
const JAN_02_2027 = Date.UTC(2027, 0, 2, 16, 0, 0);
assert.equal(
  isLaunchedAnnouncement(
    "Dunkin' banana milk and protein drinks arrive Dec. 30",
    "",
    DEC_21_2026,
    JAN_02_2027
  ),
  true,
  "Past launch date (Dec. 30 on Jan. 2) should be marked as launched"
);

// 3. Explicit date extractor handles abbreviated months with period
const dec30 = extractExplicitLaunchDateMs(
  "Dunkin' banana milk and protein drinks arrive Dec. 30",
  "",
  DEC_21_2026
);
assert.equal(
  dec30,
  Date.UTC(2026, 11, 30, 23, 59, 59),
  "extractExplicitLaunchDateMs should parse 'arrive Dec. 30'"
);

// 4. Non-drop 2027 op-eds / listicles / stock pieces must NEVER enter Coming Soon
const rejectedNonDrops = [
  "7 Restaurant Tech Trends for 2027",
  "Big Changes Coming to Fast Food in 2027",
  "10 Costco Products to Skip in 2027",
  "Hot Takes on Restaurant Operations in 2027",
  "2 Restaurant Stocks With Upside to Chase in 2027",
];
for (const title of rejectedNonDrops) {
  assert.equal(
    classifyRadarKind(title, "", DEC_21_2026, DEC_27_2026),
    null,
    `Non-drop headline must be rejected: "${title}"`
  );
}

// 5. Real upcoming drops stay in Coming Soon until their launch date passes
assert.equal(
  classifyRadarKind(
    "Oreo Mint Cheesecake Cookies Coming January 2027",
    "",
    DEC_21_2026,
    DEC_27_2026
  ),
  "coming-soon",
  "Real upcoming January 2027 drop should classify as coming-soon"
);

// 6. Expired Coming Soon preview auto-retires once explicit launch date passes
assert.equal(
  classifyRadarKind(
    "Taco Bell Luxe Value Menu Launches January 6, 2027",
    "",
    DEC_21_2026,
    Date.UTC(2027, 0, 8, 12, 0, 0)
  ),
  null,
  "Coming Soon item must auto-retire once its explicit launch date has passed"
);

// 7. Already-launched headlines are excluded from Coming Soon
assert.equal(
  classifyRadarKind(
    "We Tried the New Oreo Mint Cheesecake — Now Available Nationwide",
    "",
    DEC_21_2026,
    DEC_27_2026
  ),
  null,
  "Already-launched review must not classify as coming-soon"
);

console.log("✅ Radar lifecycle unit tests passed (7/7 suites).");
