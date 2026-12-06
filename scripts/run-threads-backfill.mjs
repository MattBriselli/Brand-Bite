#!/usr/bin/env node
/**
 * Publishes the next due item from scripts/threads-backfill-queue.json to Threads ONLY.
 * Designed to run on a cloud GitHub Actions schedule without touching Instagram,
 * Bluesky, or the normal 3x/day social slot ledger.
 *
 * Usage:
 *   node scripts/run-threads-backfill.mjs [--dry-run] [--force]
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { publishToThreadsDirect } from "./direct-social-publishers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUEUE_PATH = path.resolve(__dirname, "threads-backfill-queue.json");

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const force = args.includes("--force");

  const queue = JSON.parse(await fs.readFile(QUEUE_PATH, "utf8"));
  const now = Date.now();
  const pending = queue.filter((item) => !item.postedAt);

  if (pending.length === 0) {
    console.log("✅ Threads backfill queue is empty — all items already posted.");
    return;
  }

  const nextItem = force
    ? pending[0]
    : pending.find((item) => {
        const notBefore = Date.parse(item.notBeforeUtc || "");
        return !Number.isFinite(notBefore) || now >= notBefore;
      });

  if (!nextItem) {
    const earliest = pending[0];
    console.log(
      `⏳ Next backfill item (${earliest.id}) not due until ${earliest.notBeforeUtc}. Remaining: ${pending.length}.`
    );
    return;
  }

  console.log(`🧵 Backfilling to Threads ONLY: ${nextItem.title} (${nextItem.id})`);
  console.log(`---\n${nextItem.text}\n--- (${nextItem.text.length} chars)`);
  console.log(`🖼️  Image: ${nextItem.image}`);

  if (dryRun) {
    console.log("✅ Dry run complete — nothing published.");
    return;
  }

  const userId = (process.env.THREADS_USER_ID || "").trim();
  const accessToken = (process.env.THREADS_ACCESS_TOKEN || "").trim();
  if (!userId || !accessToken) {
    throw new Error("Missing THREADS_USER_ID or THREADS_ACCESS_TOKEN.");
  }

  const result = await publishToThreadsDirect({
    userId,
    accessToken,
    text: nextItem.text,
    imageAttempts: [nextItem.image],
    topicTag: nextItem.topicTag || null,
  });

  if (!result.ok) {
    throw new Error(`Threads publish failed for ${nextItem.id}: ${result.error}`);
  }

  nextItem.postedAt = new Date().toISOString();
  nextItem.threadsId = result.id;
  await fs.writeFile(QUEUE_PATH, JSON.stringify(queue, null, 2) + "\n", "utf8");

  const remaining = queue.filter((item) => !item.postedAt).length;
  console.log(
    `✅ Published Threads backfill (${nextItem.id}) -> id=${result.id}. Remaining in queue: ${remaining}.`
  );
}

main().catch((err) => {
  console.error("❌ Threads backfill error:", err.message);
  process.exit(1);
});
