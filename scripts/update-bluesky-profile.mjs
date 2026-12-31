#!/usr/bin/env node
/**
 * Updates the BrandBite Bluesky profile description, displayName, and/or avatar
 * while preserving existing banner, pinnedPost, and other profile fields.
 *
 * Usage:
 *   BSKY_IDENTIFIER=... BSKY_APP_PASSWORD=... node scripts/update-bluesky-profile.mjs \
 *     [--description "New bio text"] [--display-name "BrandBite"] [--avatar public/brandbite-avatar.png]
 */
import fs from "node:fs";
import path from "node:path";

const PDS = "https://bsky.social";

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--description" && i + 1 < argv.length) {
      out.description = argv[++i];
    } else if (k === "--display-name" && i + 1 < argv.length) {
      out.displayName = argv[++i];
    } else if (k === "--avatar" && i + 1 < argv.length) {
      out.avatar = argv[++i];
    }
  }
  return out;
}

async function main() {
  const identifier = (process.env.BSKY_IDENTIFIER || "").trim();
  const password = (process.env.BSKY_APP_PASSWORD || "").trim();
  if (!identifier || !password) {
    throw new Error("Missing BSKY_IDENTIFIER or BSKY_APP_PASSWORD");
  }

  const args = parseArgs(process.argv);
  const description = (args.description ?? process.env.BSKY_DESCRIPTION ?? "").trim();
  const displayName = (args.displayName ?? process.env.BSKY_DISPLAY_NAME ?? "").trim();
  const avatarPath = (args.avatar ?? process.env.BSKY_AVATAR_PATH ?? "").trim();
  if (!description && !displayName && !avatarPath) {
    throw new Error("Provide --description, --display-name, and/or --avatar");
  }
  if (description && [...description].length > 256) {
    throw new Error(`Bluesky bio exceeds 256 graphemes (${[...description].length})`);
  }

  // 1. Authenticate
  const loginRes = await fetch(`${PDS}/xrpc/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (!loginRes.ok) {
    throw new Error(`Bluesky login failed (${loginRes.status}): ${await loginRes.text()}`);
  }
  const session = await loginRes.json();
  const did = session.did;
  const accessJwt = session.accessJwt;

  // 2. Read current profile record so avatar, banner, pinnedPost, etc. are preserved
  const getUrl = `${PDS}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=app.bsky.actor.profile&rkey=self`;
  const getRes = await fetch(getUrl, {
    headers: { Authorization: `Bearer ${accessJwt}` },
  });
  let existing = { $type: "app.bsky.actor.profile" };
  let swapRecord;
  if (getRes.ok) {
    const data = await getRes.json();
    existing = data.value || existing;
    swapRecord = data.cid;
  }

  const nextRecord = {
    ...existing,
    $type: "app.bsky.actor.profile",
  };
  if (description) nextRecord.description = description;
  if (displayName) nextRecord.displayName = displayName;

  // 2b. Optional avatar blob upload
  if (avatarPath) {
    const resolved = path.resolve(avatarPath);
    const bytes = fs.readFileSync(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".webp"
        ? "image/webp"
        : "image/png";
    const uploadRes = await fetch(`${PDS}/xrpc/com.atproto.repo.uploadBlob`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessJwt}`,
        "Content-Type": mime,
      },
      body: bytes,
    });
    if (!uploadRes.ok) {
      throw new Error(`Bluesky avatar upload failed (${uploadRes.status}): ${await uploadRes.text()}`);
    }
    const { blob } = await uploadRes.json();
    if (!blob) throw new Error("Bluesky uploadBlob returned no blob ref");
    nextRecord.avatar = blob;
  }

  // 3. Put updated profile record
  const putBody = {
    repo: did,
    collection: "app.bsky.actor.profile",
    rkey: "self",
    record: nextRecord,
    ...(swapRecord ? { swapRecord } : {}),
  };
  const putRes = await fetch(`${PDS}/xrpc/com.atproto.repo.putRecord`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessJwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(putBody),
  });
  if (!putRes.ok) {
    throw new Error(`Bluesky putRecord failed (${putRes.status}): ${await putRes.text()}`);
  }
  const updated = await putRes.json();
  console.log("Updated Bluesky profile:", {
    uri: updated.uri,
    displayName: nextRecord.displayName,
    descriptionLength: [...(nextRecord.description || "")].length,
    avatarUpdated: Boolean(avatarPath),
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
