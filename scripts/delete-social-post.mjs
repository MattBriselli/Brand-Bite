#!/usr/bin/env node
/**
 * Delete previously published BrandBite social posts via direct APIs.
 *
 * - Bluesky: deletes directly via ATProto `com.atproto.repo.deleteRecord`.
 * - Threads: attempts `DELETE https://graph.threads.net/v1.0/{id}` (works when token has `threads_delete`).
 * - Instagram: Meta Graph API does not support deleting feed posts (reports manual-delete notice).
 *
 * Usage:
 *   node scripts/delete-social-post.mjs --bluesky <at-uri|bsky-url|rkey> [--threads <id>] [--slug <article-slug>] [--dry-run]
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  deleteBlueskyPostDirect,
  deleteThreadsPostDirect,
} from "./direct-social-publishers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HISTORY_PATH = path.resolve(__dirname, "../src/data/trend-alerts-history.json");

function parseArgs(argv) {
  const opts = {
    bluesky: [],
    threads: [],
    slug: null,
    dryRun: argv.includes("--dry-run"),
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--bluesky" && argv[i + 1]) {
      opts.bluesky.push(...argv[i + 1].split(/[\s,]+/).filter(Boolean));
      i++;
    } else if (argv[i] === "--threads" && argv[i + 1]) {
      opts.threads.push(...argv[i + 1].split(/[\s,]+/).filter(Boolean));
      i++;
    } else if (argv[i] === "--slug" && argv[i + 1]) {
      opts.slug = argv[i + 1].trim();
      i++;
    }
  }
  return opts;
}

async function lookupIdsBySlug(slug) {
  if (!slug) return { bluesky: [], threads: [], instagram: [] };
  try {
    const raw = JSON.parse(await fs.readFile(HISTORY_PATH, "utf8"));
    const matches = (raw.dailyPosts || []).filter(
      (p) => p.originalSlug === slug && p.publishedIds
    );
    return {
      bluesky: matches.map((m) => m.publishedIds?.bluesky).filter(Boolean),
      threads: matches.map((m) => m.publishedIds?.threads).filter(Boolean),
      instagram: matches.map((m) => m.publishedIds?.instagram).filter(Boolean),
    };
  } catch {
    return { bluesky: [], threads: [], instagram: [] };
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const slugLookup = await lookupIdsBySlug(opts.slug);

  const bskyTargets = Array.from(new Set([...opts.bluesky, ...slugLookup.bluesky]));
  const threadsTargets = Array.from(new Set([...opts.threads, ...slugLookup.threads]));

  if (bskyTargets.length === 0 && threadsTargets.length === 0) {
    console.log("ℹ️  No Bluesky or Threads post IDs specified or found in ledger.");
    return;
  }

  let anyHardFailure = false;

  for (const target of bskyTargets) {
    if (opts.dryRun) {
      console.log(`🧪 [dry-run] Would delete Bluesky post: ${target}`);
      continue;
    }
    const identifier = (process.env.BSKY_IDENTIFIER || "").trim();
    const appPassword = (process.env.BSKY_APP_PASSWORD || "").trim();
    if (!identifier || !appPassword) {
      console.error("❌ Missing BSKY_IDENTIFIER or BSKY_APP_PASSWORD.");
      anyHardFailure = true;
      continue;
    }
    const res = await deleteBlueskyPostDirect({
      identifier,
      appPassword,
      uriOrRkey: target,
    });
    if (res.ok) {
      console.log(`🗑️  Deleted Bluesky post -> ${res.id}`);
    } else {
      console.error(`❌ Failed to delete Bluesky post (${target}): ${res.error}`);
      anyHardFailure = true;
    }
  }

  for (const postId of threadsTargets) {
    if (opts.dryRun) {
      console.log(`🧪 [dry-run] Would attempt Threads delete: ${postId}`);
      continue;
    }
    const accessToken = (process.env.THREADS_ACCESS_TOKEN || "").trim();
    if (!accessToken) {
      console.warn(`⚠️  Missing THREADS_ACCESS_TOKEN; delete Threads post ${postId} manually in-app.`);
      continue;
    }
    const res = await deleteThreadsPostDirect({ accessToken, postId });
    if (res.ok) {
      console.log(`🗑️  Deleted Threads post -> id=${res.id}`);
    } else {
      console.warn(
        `⚠️  Threads API delete unavailable for id=${postId} (${res.error}) — delete manually in the Threads app (or grant threads_delete scope).`
      );
    }
  }

  if (slugLookup.instagram.length > 0) {
    console.log(
      `ℹ️  Instagram Graph API does not allow post deletion — delete manually in-app if needed: ${slugLookup.instagram.join(", ")}`
    );
  }

  if (anyHardFailure) process.exit(1);
}

main().catch((err) => {
  console.error("❌ Social delete error:", err.message);
  process.exit(1);
});
