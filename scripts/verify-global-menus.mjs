#!/usr/bin/env node
/**
 * Automated Freshness & Link-Health Auditor for Global Menu Comparisons.
 *
 * Checks every country profile in src/data/global-menu-comparisons.ts for:
 *  1. Quarterly freshness (`lastVerified` older than MAX_AGE_DAYS = 90)
 *  2. Official regional menu URL liveness (flags true 404/410/5xx/DNS failures;
 *     notes 403/429 WAF blocks separately so bot-shields don't cause false alarms)
 *  3. Recent international live-feed drops (last 30 days) mentioning our tracked
 *     global chains so quarterly refreshes take 2 minutes instead of manual hunting.
 *
 * Usage:
 *   node scripts/verify-global-menus.mjs
 *   node scripts/verify-global-menus.mjs --max-age-days=90 --report-markdown=/tmp/report.md
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const COMPARISONS_PATH = path.join(ROOT, "src/data/global-menu-comparisons.ts");
const LIVE_FEED_PATH = path.join(ROOT, "src/data/live-feed.json");

const args = process.argv.slice(2);
const maxAgeArg = args.find((a) => a.startsWith("--max-age-days="));
const MAX_AGE_DAYS = maxAgeArg ? Number(maxAgeArg.split("=")[1]) || 90 : 90;
const reportArg = args.find((a) => a.startsWith("--report-markdown="));
const REPORT_PATH = reportArg ? reportArg.split("=")[1] : null;
const SKIP_NETWORK = args.includes("--skip-network");

function parseProfiles(source) {
  const profiles = [];
  const startIdx = source.indexOf("export const GLOBAL_MENU_COMPARISONS");
  const endIdx = source.indexOf("export const QUICK_COMPARE_PRESETS");
  const slice = startIdx >= 0 ? source.slice(startIdx, endIdx > startIdx ? endIdx : undefined) : source;

  const chainBlocks = slice.split(/(?=\{\s*\n\s*brandSlug:)/);
  for (const block of chainBlocks) {
    const brandMatch = block.match(/brandSlug:\s*"([^"]+)",\s*\n\s*brandName:\s*"([^"]+)"/);
    if (!brandMatch) continue;
    const [, brandSlug, brandName] = brandMatch;

    const countryRegex =
      /countryCode:\s*"([^"]+)",\s*\n\s*countryName:\s*"([^"]+)",\s*\n\s*flag:\s*"([^"]+)",\s*\n\s*lastVerified:\s*"([^"]+)"[\s\S]*?officialMenuUrl:\s*"([^"]+)"/g;
    let cm;
    while ((cm = countryRegex.exec(block)) !== null) {
      profiles.push({
        brandSlug,
        brandName,
        countryCode: cm[1],
        countryName: cm[2],
        flag: cm[3],
        lastVerified: cm[4],
        officialMenuUrl: cm[5],
      });
    }
  }
  return profiles;
}

async function checkUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  };

  try {
    let res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers,
    });
    if (res.status === 405 || res.status === 400 || res.status === 501) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers,
      });
    }
    return { ok: res.status >= 200 && res.status < 400, status: res.status };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err?.name === "AbortError" ? "timeout" : String(err?.message || err),
    };
  } finally {
    clearTimeout(timer);
  }
}

function findRecentInternationalSignals(profiles) {
  if (!fs.existsSync(LIVE_FEED_PATH)) return [];
  const feed = JSON.parse(fs.readFileSync(LIVE_FEED_PATH, "utf8"));
  const items = Array.isArray(feed) ? feed : feed.items || [];
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const chainNames = [...new Set(profiles.map((p) => p.brandName.toLowerCase().split(" / ")[0]))];
  const intlRe =
    /\b(japan|ireland|thailand|uk|united kingdom|britain|canada|india|australia|france|germany|korea|china|mexico|philippines|brazil|international|abroad|overseas)\b/i;

  const matches = [];
  for (const item of items) {
    const title = String(item.title || "");
    const pubMs = Date.parse(item.publishedAt || item.pubDate || item.date || "");
    if (Number.isFinite(pubMs) && pubMs < cutoff) continue;
    const lower = title.toLowerCase();
    const matchedBrand = chainNames.find((b) => lower.includes(b));
    if (matchedBrand && intlRe.test(title)) {
      matches.push({
        brand: matchedBrand,
        title,
        url: item.link || item.url || "",
      });
    }
  }
  return matches.slice(0, 15);
}

async function main() {
  const source = fs.readFileSync(COMPARISONS_PATH, "utf8");
  const profiles = parseProfiles(source);

  if (profiles.length === 0) {
    console.error("❌ Failed to parse any profiles from src/data/global-menu-comparisons.ts");
    process.exit(1);
  }

  const nowMs = Date.now();
  const stale = [];
  for (const p of profiles) {
    const verifiedMs = Date.parse(`${p.lastVerified}T00:00:00Z`);
    const ageDays = Number.isFinite(verifiedMs)
      ? Math.floor((nowMs - verifiedMs) / (24 * 60 * 60 * 1000))
      : 9999;
    if (ageDays > MAX_AGE_DAYS) {
      stale.push({ ...p, ageDays });
    }
  }

  const brokenLinks = [];
  const wafShielded = [];
  if (!SKIP_NETWORK) {
    // Check unique URLs in small batches of 6
    const uniqueUrls = [...new Set(profiles.map((p) => p.officialMenuUrl))];
    const urlResults = new Map();
    for (let i = 0; i < uniqueUrls.length; i += 6) {
      const batch = uniqueUrls.slice(i, i + 6);
      const resList = await Promise.all(batch.map((u) => checkUrl(u)));
      batch.forEach((u, idx) => urlResults.set(u, resList[idx]));
    }

    for (const p of profiles) {
      const r = urlResults.get(p.officialMenuUrl);
      if (!r || r.ok) continue;
      if (r.status === 403 || r.status === 429 || r.status === 406) {
        wafShielded.push({ ...p, status: r.status });
      } else if (r.status === 404 || r.status === 410 || r.status >= 500 || r.status === 0) {
        brokenLinks.push({ ...p, status: r.status, error: r.error });
      }
    }
  }

  const signals = findRecentInternationalSignals(profiles);
  const needsAttention = stale.length > 0 || brokenLinks.length > 0;

  console.log(
    `🌍 Global Menu Audit: ${profiles.length} country profiles across ${
      new Set(profiles.map((p) => p.brandSlug)).size
    } chains`
  );
  console.log(
    `   • Stale (>${MAX_AGE_DAYS}d): ${stale.length} | Broken URLs: ${brokenLinks.length} | WAF-shielded (ok): ${wafShielded.length} | Recent intl signals: ${signals.length}`
  );

  if (brokenLinks.length > 0) {
    console.log("\n⚠️ Broken Official Menu URLs:");
    for (const b of brokenLinks) {
      console.log(
        `  - ${b.brandName} ${b.flag} ${b.countryName}: ${b.officialMenuUrl} (status=${b.status}${b.error ? `, ${b.error}` : ""})`
      );
    }
  }

  if (stale.length > 0) {
    console.log(`\n🕒 Profiles Older Than ${MAX_AGE_DAYS} Days:`);
    for (const s of stale) {
      console.log(
        `  - ${s.brandName} ${s.flag} ${s.countryName}: lastVerified=${s.lastVerified} (${s.ageDays} days ago)`
      );
    }
  }

  if (REPORT_PATH) {
    const lines = [
      `## Global Menu Comparisons — Automated Freshness Report`,
      ``,
      `- **Profiles checked:** ${profiles.length} across ${new Set(profiles.map((p) => p.brandSlug)).size} chains`,
      `- **Stale (>${MAX_AGE_DAYS} days):** ${stale.length}`,
      `- **Broken official menu URLs:** ${brokenLinks.length}`,
      `- **WAF-shielded (403/429 — expected on enterprise fast-food domains):** ${wafShielded.length}`,
      ``,
    ];
    if (brokenLinks.length > 0) {
      lines.push(`### Broken Official Menu URLs`);
      for (const b of brokenLinks) {
        lines.push(
          `- [ ] **${b.brandName} ${b.flag} ${b.countryName}** — ${b.officialMenuUrl} (\`${b.status || b.error}\`)`
        );
      }
      lines.push(``);
    }
    if (stale.length > 0) {
      lines.push(`### Profiles Due for Quarterly Refresh (>${MAX_AGE_DAYS}d)`);
      for (const s of stale) {
        lines.push(
          `- [ ] **${s.brandName} ${s.flag} ${s.countryName}** — last verified \`${s.lastVerified}\` (${s.ageDays}d ago) → [Official Menu](${s.officialMenuUrl})`
        );
      }
      lines.push(``);
    }
    if (signals.length > 0) {
      lines.push(`### Recent International Live-Wire Signals (Last 30 Days)`);
      for (const sig of signals) {
        lines.push(`- ${sig.url ? `[${sig.title}](${sig.url})` : sig.title}`);
      }
      lines.push(``);
    }
    fs.writeFileSync(REPORT_PATH, lines.join("\n"), "utf8");
  }

  // Exit non-zero only if run with --strict and issues exist
  if (args.includes("--strict") && needsAttention) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
