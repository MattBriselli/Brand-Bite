#!/usr/bin/env node
/**
 * Refreshes the 60-day long-lived Threads API access token (no App Secret needed),
 * updates local .env (0600), and syncs THREADS_ACCESS_TOKEN to GitHub Actions Secrets
 * when `gh` CLI is available.
 *
 * Usage: node scripts/refresh-threads-token.mjs
 */
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOTENV_PATH = path.resolve(__dirname, "../.env");

async function loadThreadsToken() {
  if (process.env.THREADS_ACCESS_TOKEN) return process.env.THREADS_ACCESS_TOKEN.trim();
  const raw = await fs.readFile(DOTENV_PATH, "utf8");
  const match = raw.match(/^THREADS_ACCESS_TOKEN=(.+)$/m);
  if (!match?.[1]) throw new Error("Missing THREADS_ACCESS_TOKEN in .env or environment.");
  return match[1].trim().replace(/^['"]|['"]$/g, "");
}

async function main() {
  const currentToken = await loadThreadsToken();
  const url = `https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(
    currentToken
  )}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error?.message || `HTTP ${res.status}`);
  }

  const newToken = data.access_token.trim();
  const expiresDays = data.expires_in ? Math.round(data.expires_in / 86400) : 60;

  try {
    let env = await fs.readFile(DOTENV_PATH, "utf8");
    env = /^THREADS_ACCESS_TOKEN=/m.test(env)
      ? env.replace(/^THREADS_ACCESS_TOKEN=.*$/m, `THREADS_ACCESS_TOKEN=${newToken}`)
      : env.trimEnd() + `\nTHREADS_ACCESS_TOKEN=${newToken}\n`;
    await fs.writeFile(DOTENV_PATH, env, { mode: 0o600 });
    await fs.chmod(DOTENV_PATH, 0o600);
    console.log(`✅ Updated THREADS_ACCESS_TOKEN in .env (valid for ~${expiresDays} days).`);
  } catch {
    console.log(`ℹ️  Refreshed token (valid for ~${expiresDays} days); no local .env file to update.`);
  }

  if (!process.env.SKIP_GH_SYNC) {
    try {
      execFileSync("gh", ["secret", "set", "THREADS_ACCESS_TOKEN"], {
        input: newToken,
        stdio: ["pipe", "inherit", "inherit"],
      });
      console.log("✅ Synced refreshed THREADS_ACCESS_TOKEN to GitHub Actions Secrets.");
    } catch (err) {
      console.warn("⚠️  Could not sync to GitHub Secrets via gh CLI:", err.message);
    }
  }
}

main().catch((err) => {
  console.error("❌ Threads token refresh failed:", err.message);
  process.exit(1);
});
