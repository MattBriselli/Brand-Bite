#!/usr/bin/env node
/**
 * EXPERIMENTAL / UNTESTED & UNPOLISHED — NOT USED IN AUTOMATED WORKFLOWS.
 *
 * Standalone CLI for publishing a 9:16 photo or video directly to Instagram Stories
 * via Meta's Instagram Graph API (`media_type=STORIES`).
 *
 * Usage:
 *   # Dry-run (default — prints payload without publishing):
 *   node scripts/post-instagram-story.mjs --image-url "https://eatbrandbite.com/path/to/story-9x16.jpg"
 *
 *   # Live publish (requires explicit --publish flag):
 *   node scripts/post-instagram-story.mjs --image-url "https://eatbrandbite.com/path/to/story-9x16.jpg" --publish
 *   node scripts/post-instagram-story.mjs --video-url "https://eatbrandbite.com/path/to/story-9x16.mp4" --publish
 *
 * Known Meta API limitations:
 *   - No interactive stickers (Link, Poll, Mention, Music) can be attached via Graph API.
 *   - Media URL must be publicly reachable over HTTPS (recommended 1080x1920 / 9:16).
 *   - Not yet end-to-end tested against a live Instagram Story post.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { publishToInstagramStoryDirect } from "./direct-social-publishers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOTENV_PATH = path.resolve(__dirname, "../.env");

let cachedDotenv = null;
async function loadEnvVar(name) {
  if (process.env[name]) return process.env[name].trim();
  if (cachedDotenv === null) {
    try {
      cachedDotenv = await fs.readFile(DOTENV_PATH, "utf8");
    } catch {
      cachedDotenv = "";
    }
  }
  const m = cachedDotenv.match(new RegExp(`^${name}=(.+)$`, "m"));
  return m?.[1] ? m[1].trim().replace(/^['"]|['"]$/g, "") : null;
}

function parseArgs(argv) {
  const opts = { imageUrl: null, videoUrl: null, publish: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--image-url" && argv[i + 1]) opts.imageUrl = argv[++i];
    else if (arg === "--video-url" && argv[i + 1]) opts.videoUrl = argv[++i];
    else if (arg === "--publish") opts.publish = true;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log("⚠️  EXPERIMENTAL (untested & unpolished): Instagram Stories direct publisher");

  if (!opts.imageUrl && !opts.videoUrl) {
    console.error(
      "Usage: node scripts/post-instagram-story.mjs (--image-url <https://...> | --video-url <https://...>) [--publish]"
    );
    process.exit(1);
  }
  if (opts.imageUrl && opts.videoUrl) {
    console.error("Pass either --image-url OR --video-url, not both.");
    process.exit(1);
  }

  const userId = await loadEnvVar("IG_USER_ID");
  const accessToken = await loadEnvVar("IG_ACCESS_TOKEN");
  if (!userId || !accessToken) {
    console.error("Missing IG_USER_ID or IG_ACCESS_TOKEN in environment / .env.");
    process.exit(1);
  }

  if (!opts.publish) {
    console.log("🧪 Dry run (pass --publish to actually post to Instagram Stories):");
    console.log(
      JSON.stringify(
        {
          status: "DRY_RUN",
          mediaType: opts.videoUrl ? "video" : "image",
          mediaUrl: opts.videoUrl || opts.imageUrl,
          note: "Untested & unpolished; Meta Graph API does not support interactive Link/Poll stickers.",
        },
        null,
        2
      )
    );
    return;
  }

  const result = await publishToInstagramStoryDirect({
    userId,
    accessToken,
    imageAttempts: opts.imageUrl ? [opts.imageUrl] : [],
    videoUrl: opts.videoUrl,
  });

  if (!result.ok) {
    console.error("❌ Instagram Story publish failed:", result.error);
    process.exit(1);
  }

  console.log("✅ Instagram Story published:", JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
