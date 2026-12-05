#!/usr/bin/env node
/**
 * Fetch ingested brand-direct newsletters from drops@eatbrandbite.com (stored in D1)
 * via https://api.eatbrandbite.com/drop-emails so editorial & social posting scripts
 * can pull verified brand links, real product images, promo codes, and text directly.
 *
 * Usage:
 *   GH_WORKFLOW_TOKEN=... node scripts/fetch-drop-emails.mjs [--unprocessed] [--limit=20]
 */

const token = (process.env.GH_WORKFLOW_TOKEN || process.env.BRANDBITE_ADMIN_TOKEN || "").trim();
if (!token) {
  console.error("Missing GH_WORKFLOW_TOKEN or BRANDBITE_ADMIN_TOKEN env var.");
  process.exit(1);
}

const unprocessed = process.argv.includes("--unprocessed") ? "1" : "0";
const limitArg = process.argv.find((a) => a.startsWith("--limit="));
const limit = limitArg ? limitArg.split("=")[1] : "20";

const url = `https://api.eatbrandbite.com/drop-emails?limit=${encodeURIComponent(limit)}&unprocessed=${unprocessed}`;
const res = await fetch(url, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!res.ok) {
  console.error(`HTTP ${res.status}:`, await res.text());
  process.exit(1);
}
const data = await res.json();
console.log(JSON.stringify(data, null, 2));
