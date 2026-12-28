#!/usr/bin/env node
/**
 * BrandBite GA4 Admin Automation CLI (Zero external dependencies)
 *
 * Uses a Google Cloud Service Account JSON key stored outside Git at:
 *   ~/.config/brandbite/ga4-admin-sa.json (chmod 600)
 * (override with BRANDBITE_GA4_SA_KEY=/path/to/key.json)
 *
 * Commands:
 *   node scripts/ga4-admin.mjs status
 *   node scripts/ga4-admin.mjs sync-dimensions [--dry-run]
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TARGET_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "G-5BRTRVG3EM";
const DEFAULT_KEY_PATH = path.join(
  os.homedir(),
  ".config",
  "brandbite",
  "ga4-admin-sa.json"
);
const KEY_PATH = process.env.BRANDBITE_GA4_SA_KEY || DEFAULT_KEY_PATH;

const GA4_ADMIN_BASE = "https://analyticsadmin.googleapis.com/v1beta";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPES = [
  "https://www.googleapis.com/auth/analytics.edit",
  "https://www.googleapis.com/auth/analytics.readonly",
].join(" ");

const DESIRED_CUSTOM_DIMENSIONS = [
  {
    parameterName: "section",
    displayName: "Click Section",
    description: "Semantic site region where a UI click occurred (e.g. header_nav, brand_shelf).",
    scope: "EVENT",
  },
  {
    parameterName: "element_type",
    displayName: "Click Type",
    description: "Element category clicked (nav, link, outbound, button, card, brand_logo, copy).",
    scope: "EVENT",
  },
  {
    parameterName: "label",
    displayName: "Click Label",
    description: "Clean sanitized text or aria-label of the clicked UI control.",
    scope: "EVENT",
  },
  {
    parameterName: "target_path",
    displayName: "Click Target",
    description: "Internal destination path or ext:<host> for outbound clicks.",
    scope: "EVENT",
  },
];

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, "utf8");
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function loadServiceAccount() {
  if (!fs.existsSync(KEY_PATH)) {
    throw new Error(
      `Service account key not found at ${KEY_PATH}. Save the downloaded GCP JSON key there (chmod 600) and retry.`
    );
  }
  const raw = JSON.parse(fs.readFileSync(KEY_PATH, "utf8"));
  if (!raw.client_email || !raw.private_key) {
    throw new Error(`Invalid service account JSON at ${KEY_PATH} (missing client_email or private_key).`);
  }
  return raw;
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: SCOPES,
      aud: OAUTH_TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsigned)
    .sign(sa.private_key);
  const assertion = `${unsigned}.${base64UrlEncode(signature)}`;

  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(
      `OAuth token exchange failed (${res.status}): ${data.error_description || data.error || "unknown error"}`
    );
  }
  return data.access_token;
}

async function gaFetch(token, apiPath, options = {}) {
  const url = `${GA4_ADMIN_BASE}${apiPath}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const msg = json?.error?.message || text || `HTTP ${res.status}`;
    throw new Error(`GA4 Admin API error (${res.status}) on ${apiPath}: ${msg}`);
  }
  return json;
}

async function findTargetProperty(token) {
  const summaries = await gaFetch(token, "/accountSummaries?pageSize=200");
  const candidates = [];
  for (const acct of summaries.accountSummaries || []) {
    for (const prop of acct.propertySummaries || []) {
      candidates.push({
        accountName: acct.displayName,
        property: prop.property, // "properties/123456789"
        displayName: prop.displayName,
      });
    }
  }
  if (candidates.length === 0) {
    throw new Error(
      "Service account has access to 0 GA4 properties. Add its client_email as Editor under GA4 Admin → Property Access Management."
    );
  }

  for (const cand of candidates) {
    const streams = await gaFetch(token, `/${cand.property}/dataStreams?pageSize=50`);
    const match = (streams.dataStreams || []).find(
      (s) => s.webStreamData?.measurementId === TARGET_MEASUREMENT_ID
    );
    if (match) {
      return { ...cand, streamName: match.displayName, measurementId: TARGET_MEASUREMENT_ID };
    }
  }

  throw new Error(
    `Found ${candidates.length} GA4 property(s) (${candidates.map((c) => c.displayName).join(", ")}), but none matched ${TARGET_MEASUREMENT_ID}.`
  );
}

async function listCustomDimensions(token, property) {
  const data = await gaFetch(token, `/${property}/customDimensions?pageSize=200`);
  return data.customDimensions || [];
}

async function main() {
  const cmd = process.argv[2] || "status";
  const dryRun = process.argv.includes("--dry-run");
  const sa = loadServiceAccount();
  const token = await getAccessToken(sa);
  const target = await findTargetProperty(token);

  console.log(
    `✅ Connected to GA4 property: ${target.displayName} (${target.property}, ${target.measurementId})`
  );

  const existing = await listCustomDimensions(token, target.property);
  const existingByParam = new Map(
    existing.map((d) => [`${d.scope}:${d.parameterName}`, d])
  );

  if (cmd === "status") {
    console.log(`📊 Existing custom dimensions (${existing.length}):`);
    for (const d of existing) {
      console.log(`  - [${d.scope}] ${d.displayName} → ${d.parameterName}`);
    }
    const missing = DESIRED_CUSTOM_DIMENSIONS.filter(
      (d) => !existingByParam.has(`${d.scope}:${d.parameterName}`)
    );
    console.log(
      missing.length === 0
        ? "✅ All BrandBite ui_click custom dimensions are already registered."
        : `⏳ Missing ${missing.length} dimension(s): ${missing.map((d) => d.parameterName).join(", ")}`
    );
    return;
  }

  if (cmd === "sync-dimensions") {
    let created = 0;
    for (const dim of DESIRED_CUSTOM_DIMENSIONS) {
      const key = `${dim.scope}:${dim.parameterName}`;
      if (existingByParam.has(key)) {
        console.log(`  ✓ Already exists: ${dim.displayName} (${dim.parameterName})`);
        continue;
      }
      if (dryRun) {
        console.log(`  [dry-run] Would create: ${dim.displayName} (${dim.parameterName})`);
        continue;
      }
      await gaFetch(token, `/${target.property}/customDimensions`, {
        method: "POST",
        body: JSON.stringify(dim),
      });
      created++;
      console.log(`  ✅ Created: ${dim.displayName} → ${dim.parameterName}`);
    }
    console.log(
      dryRun
        ? "Dry run complete."
        : `🎉 Done (${created} created, ${DESIRED_CUSTOM_DIMENSIONS.length - created} already present).`
    );
    return;
  }

  console.error(`Unknown command: ${cmd}. Use 'status' or 'sync-dimensions'.`);
  process.exit(1);
}

main().catch((err) => {
  console.error(`❌ ${err.message}`);
  process.exit(1);
});
