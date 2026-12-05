#!/usr/bin/env node
/**
 * BrandBite Review Photo Compressor & Cloudflare R2 Uploader
 *
 * Automatically strips EXIF/GPS metadata, auto-rotates, resizes to max 1200px wide,
 * and compresses any photo (JPG/PNG/HEIC/WebP) into crisp ~100-150 KB WebP.
 *
 * Usage:
 *   npm run photo:upload -- <input-file> <slug> [--local | --r2] [--bucket=brandbite-media] [--width=1200] [--quality=82]
 *
 * Examples:
 *   npm run photo:upload -- ~/Downloads/crumbl-box.jpg crumbl-hostess-review --local
 *   npm run photo:upload -- ~/Downloads/crumbl-box.jpg crumbl-hostess-review --r2
 */

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const LOCAL_POSTS_DIR = path.join(ROOT, "public/images/posts");

function slugify(raw = "") {
  return String(raw)
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {
    mode: "local",
    bucket: process.env.BRANDBITE_R2_BUCKET || "brandbite-media",
    publicBase: process.env.BRANDBITE_MEDIA_URL || "https://media.eatbrandbite.com",
    width: 1200,
    quality: 82,
    prefix: "posts",
    dryRun: false,
  };

  for (const arg of argv) {
    if (arg === "--r2") flags.mode = "r2";
    else if (arg === "--local") flags.mode = "local";
    else if (arg === "--dry-run") flags.dryRun = true;
    else if (arg.startsWith("--bucket=")) flags.bucket = arg.slice("--bucket=".length);
    else if (arg.startsWith("--base=")) flags.publicBase = arg.slice("--base=".length).replace(/\/+$/, "");
    else if (arg.startsWith("--prefix=")) flags.prefix = arg.slice("--prefix=".length).replace(/^\/+|\/+$/g, "");
    else if (arg.startsWith("--width=")) flags.width = Math.max(400, Number(arg.slice("--width=".length)) || 1200);
    else if (arg.startsWith("--quality=")) flags.quality = Math.max(40, Math.min(95, Number(arg.slice("--quality=".length)) || 82));
    else if (!arg.startsWith("--")) positionals.push(arg);
  }

  return { inputPath: positionals[0], slugArg: positionals[1], flags };
}

function fmtKb(bytes) {
  return `${Math.round(bytes / 1024).toLocaleString("en-US")} KB`;
}

async function main() {
  const { inputPath, slugArg, flags } = parseArgs(process.argv.slice(2));
  if (!inputPath) {
    console.error(
      "Usage: npm run photo:upload -- <input-photo> [slug] [--local | --r2] [--width=1200] [--quality=82] [--dry-run]"
    );
    process.exit(1);
  }

  const resolvedInput = path.resolve(process.cwd(), inputPath);
  const inputStat = await fs.stat(resolvedInput).catch(() => null);
  if (!inputStat || !inputStat.isFile()) {
    console.error(`Error: file not found at ${resolvedInput}`);
    process.exit(1);
  }

  const slug = slugify(slugArg || path.basename(resolvedInput));
  if (!slug) {
    console.error("Error: could not derive a valid slug.");
    process.exit(1);
  }

  const sharpMod = await import("sharp");
  const sharp = sharpMod.default || sharpMod;

  // Auto-orient from EXIF, strip all metadata (GPS/camera), resize without upscaling, encode WebP
  const pipeline = sharp(resolvedInput)
    .rotate()
    .resize({ width: flags.width, withoutEnlargement: true })
    .webp({ quality: flags.quality, effort: 5 });

  const { data: webpBuffer, info } = await pipeline.toBuffer({ resolveWithObject: true });
  const savedPct = Math.max(0, Math.round((1 - webpBuffer.length / inputStat.size) * 100));

  console.log(
    `Compressed ${path.basename(resolvedInput)}: ${fmtKb(inputStat.size)} -> ${fmtKb(webpBuffer.length)} (${savedPct}% smaller, ${info.width}x${info.height} WebP, EXIF stripped)`
  );

  if (flags.dryRun) {
    console.log(`[dry-run] Would write ${slug}.webp (mode=${flags.mode})`);
    return;
  }

  const fileName = `${slug}.webp`;

  if (flags.mode === "r2") {
    const tmpFile = path.join(os.tmpdir(), `brandbite-${Date.now()}-${fileName}`);
    const objectKey = `${flags.prefix}/${fileName}`;
    await fs.writeFile(tmpFile, webpBuffer);
    try {
      const res = spawnSync(
        "npx",
        [
          "wrangler",
          "r2",
          "object",
          "put",
          `${flags.bucket}/${objectKey}`,
          `--file=${tmpFile}`,
          "--content-type=image/webp",
          "--cache-control=public, max-age=31536000, immutable",
          "--remote",
        ],
        { cwd: ROOT, stdio: "inherit" }
      );
      if (res.status !== 0) {
        console.error(
          "\nR2 upload failed. Make sure R2 is enabled in Cloudflare Dashboard and bucket `brandbite-media` exists, or re-run with `--local`."
        );
        process.exit(res.status || 1);
      }
      const url = `${flags.publicBase}/${objectKey}`;
      console.log(`\nUploaded to R2: ${url}`);
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
    return;
  }

  await fs.mkdir(LOCAL_POSTS_DIR, { recursive: true });
  const destPath = path.join(LOCAL_POSTS_DIR, fileName);
  await fs.writeFile(destPath, webpBuffer);
  console.log(`\nSaved locally: /images/posts/${fileName}`);
  console.log(`(Tip: once R2 is enabled in Cloudflare Dashboard, pass --r2 to host on ${flags.publicBase}/${flags.prefix}/${fileName} with $0 egress.)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
