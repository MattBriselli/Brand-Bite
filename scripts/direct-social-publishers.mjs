/**
 * Direct official API publishers for BrandBite:
 *   - Instagram Graph API (graph.facebook.com/v22.0) — permanent System User token
 *   - Threads API (graph.threads.net/v1.0) — 60-day refreshable token + topic tags
 *   - Bluesky ATProto (bsky.social/xrpc) — App Password + UTF-8 facets + rich link card
 */

const GRAPH_VERSION = "v22.0";
const BSKY_SERVICE = "https://bsky.social";
const BSKY_MAX_BLOB_BYTES = 950_000; // Bluesky enforces a 1,000,000-byte blob limit

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function pickThreadsTopicTag(category = "", type = "") {
  if (type === "Deal") return "Food Deals";
  const lower = String(category || "").toLowerCase();
  if (/burger|sandwich/.test(lower)) return "Burgers";
  if (/chicken|wing/.test(lower)) return "Fast Food";
  if (/taco|burrito/.test(lower)) return "Tacos";
  if (/pizza|italian/.test(lower)) return "Pizza";
  if (/breakfast|diner/.test(lower)) return "Breakfast";
  if (/coffee|drink/.test(lower)) return "Coffee";
  if (/cookie|sweet|dessert/.test(lower)) return "Desserts";
  if (/chip|crisp|snack/.test(lower)) return "Snacks";
  if (/grocery|frozen/.test(lower)) return "Grocery Finds";
  return "Fast Food";
}

async function pollContainerStatus(url, okValues, failValues, maxAttempts = 12, delayMs = 4000) {
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(url);
    const data = await res.json().catch(() => ({}));
    const status = String(data.status_code || data.status || "").toUpperCase();
    if (okValues.includes(status)) return { ok: true, status, data };
    if (failValues.includes(status) || data.error) {
      return {
        ok: false,
        status: status || "ERROR",
        error: data.error_message || data.error?.message || `Container status=${status}`,
      };
    }
    await sleep(delayMs);
  }
  return { ok: false, status: "TIMEOUT", error: "Timed out waiting for media container" };
}

/**
 * Publish a multi-image carousel (2–10 photos) directly to Instagram via Meta Graph API.
 * Each child photo is uploaded with `is_carousel_item=true`, polled to FINISHED,
 * then bundled into a `media_type=CAROUSEL` parent container and published.
 */
function buildInstagramUserTagsParam(userTags = []) {
  const clean = Array.from(
    new Set(
      (Array.isArray(userTags) ? userTags : [])
        .map((h) => String(h || "").trim().replace(/^@+/, "").toLowerCase())
        .filter((h) => /^[a-z0-9._]{1,30}$/.test(h))
    )
  ).slice(0, 3);
  if (clean.length === 0) return null;
  const xs =
    clean.length === 1
      ? [0.5]
      : clean.length === 2
      ? [0.34, 0.66]
      : [0.24, 0.5, 0.76];
  return JSON.stringify(
    clean.map((username, idx) => ({
      username,
      x: xs[idx] ?? 0.5,
      y: 0.86,
    }))
  );
}

async function publishInstagramCarouselDirect({
  userId,
  accessToken,
  caption,
  carouselImages = [],
  userTags = [],
}) {
  const uniqueUrls = Array.from(new Set(carouselImages.filter(Boolean))).slice(0, 10);
  if (uniqueUrls.length < 2) {
    return { ok: false, error: "Carousel requires at least 2 valid image URLs" };
  }

  const userTagsJson = buildInstagramUserTagsParam(userTags);
  const childIds = [];
  const succeededUrls = [];

  for (let idx = 0; idx < uniqueUrls.length; idx++) {
    const imageUrl = uniqueUrls[idx];
    const attachTags = idx === 0 && Boolean(userTagsJson);
    try {
      const createChild = async (withTags) => {
        const childBody = new URLSearchParams({
          image_url: imageUrl,
          is_carousel_item: "true",
          access_token: accessToken,
          ...(withTags && userTagsJson ? { user_tags: userTagsJson } : {}),
        });
        const childRes = await fetch(
          `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(userId)}/media`,
          { method: "POST", body: childBody }
        );
        const childData = await childRes.json().catch(() => ({}));
        return { ok: childRes.ok && Boolean(childData.id), data: childData, status: childRes.status };
      };

      let childAttempt = await createChild(attachTags);
      if (!childAttempt.ok && attachTags) {
        console.warn(
          `⚠️  Instagram carousel rejected user_tags (${childAttempt.data.error?.message || `HTTP ${childAttempt.status}`}); retrying slide 1 without photo tags...`
        );
        childAttempt = await createChild(false);
      }
      if (!childAttempt.ok) {
        console.warn(
          `⚠️  Instagram carousel skipping image (${childAttempt.data.error?.message || `HTTP ${childAttempt.status}`}): ${imageUrl}`
        );
        continue;
      }

      const childData = childAttempt.data;
      const childStatusUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
        childData.id
      )}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`;
      const childPoll = await pollContainerStatus(
        childStatusUrl,
        ["FINISHED", "PUBLISHED"],
        ["ERROR", "EXPIRED"]
      );
      if (!childPoll.ok) {
        console.warn(
          `⚠️  Instagram carousel child container failed (${childPoll.error}): ${imageUrl}`
        );
        continue;
      }

      childIds.push(childData.id);
      succeededUrls.push(imageUrl);
    } catch (err) {
      console.warn(`⚠️  Instagram carousel item error (${err.message}): ${imageUrl}`);
    }
  }

  if (childIds.length < 2) {
    return {
      ok: false,
      error: `Only ${childIds.length} carousel image(s) succeeded; need at least 2`,
    };
  }

  // Create parent CAROUSEL container
  const parentBody = new URLSearchParams({
    media_type: "CAROUSEL",
    children: childIds.join(","),
    caption,
    access_token: accessToken,
  });
  const parentRes = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(userId)}/media`,
    { method: "POST", body: parentBody }
  );
  const parentData = await parentRes.json().catch(() => ({}));
  if (!parentRes.ok || !parentData.id) {
    return {
      ok: false,
      error: parentData.error?.message || `HTTP ${parentRes.status}`,
    };
  }

  const parentStatusUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
    parentData.id
  )}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`;
  const parentPoll = await pollContainerStatus(
    parentStatusUrl,
    ["FINISHED", "PUBLISHED"],
    ["ERROR", "EXPIRED"]
  );
  if (!parentPoll.ok) {
    return { ok: false, error: parentPoll.error };
  }

  const pubBody = new URLSearchParams({
    creation_id: parentData.id,
    access_token: accessToken,
  });
  const pubRes = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(userId)}/media_publish`,
    { method: "POST", body: pubBody }
  );
  const pubData = await pubRes.json().catch(() => ({}));
  if (!pubRes.ok || !pubData.id) {
    return {
      ok: false,
      error: pubData.error?.message || `HTTP ${pubRes.status}`,
    };
  }

  return {
    ok: true,
    id: pubData.id,
    imageUrl: succeededUrls[0],
    carouselCount: childIds.length,
    imageUrls: succeededUrls,
  };
}

/**
 * Publish a photo post (or 2–10 image carousel when `carouselImages` has 2+ URLs)
 * directly to Instagram via Meta Graph API, with optional verified brand photo `user_tags`.
 */
function sanitizeInstagramCaption(raw = "") {
  return String(raw || "")
    .replace(/\bhttps?:\/\/\S+/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isMetaRateLimitError(data) {
  return (
    data?.error?.code === 4 ||
    /request limit reached|too many calls/i.test(data?.error?.message || "")
  );
}

function formatMetaError(data, status = 500) {
  const err = data?.error;
  if (!err) return `HTTP ${status}`;
  const parts = [err.message || `HTTP ${status}`];
  if (err.code != null) parts.push(`code=${err.code}`);
  if (err.error_subcode != null) parts.push(`subcode=${err.error_subcode}`);
  if (err.error_user_msg) parts.push(`(${err.error_user_msg})`);
  return parts.join(" ");
}

function normalizeCaptionMatchKey(text = "") {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 40);
}

/**
 * Meta Graph API frequently returns Code 4 ("Application request limit reached")
 * or a transient 5xx on `media_publish` even though the post ACTUALLY published
 * ("ghost success"). Reconcile against the user's recent feed before retrying so
 * we record the real ID, avoid duplicate posts, and still trigger Story cross-posts.
 */
async function reconcileRecentInstagramPost({ userId, accessToken, caption, sinceMs }) {
  try {
    await sleep(6000);
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
        userId
      )}/media?fields=id,caption,timestamp&limit=5&access_token=${encodeURIComponent(accessToken)}`
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data?.data)) return null;
    const expectedKey = normalizeCaptionMatchKey(caption);
    for (const item of data.data) {
      const ts = Date.parse(item?.timestamp || "");
      if (!Number.isFinite(ts) || ts < sinceMs - 30_000) continue;
      const itemKey = normalizeCaptionMatchKey(item?.caption || "");
      if (
        expectedKey.length >= 12 &&
        itemKey &&
        (itemKey.startsWith(expectedKey.slice(0, 24)) ||
          expectedKey.startsWith(itemKey.slice(0, 24)))
      ) {
        return item.id;
      }
    }
  } catch {
    // Non-fatal reconciliation error
  }
  return null;
}

async function reconcileRecentInstagramStory({ userId, accessToken, sinceMs }) {
  try {
    await sleep(6000);
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
        userId
      )}/stories?fields=id,timestamp&limit=5&access_token=${encodeURIComponent(accessToken)}`
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(data?.data)) return null;
    for (const item of data.data) {
      const ts = Date.parse(item?.timestamp || "");
      if (Number.isFinite(ts) && ts >= sinceMs - 30_000 && item?.id) {
        return item.id;
      }
    }
  } catch {
    // Non-fatal reconciliation error
  }
  return null;
}

function buildWsrvNormalizedUrl(rawUrl, { w = 1080, h = 1080, fit = "cover", cbg = "" } = {}) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  if (/^https?:\/\/(?:wsrv\.nl|images\.weserv\.nl)\//i.test(rawUrl)) return null;
  const params = new URLSearchParams({
    url: rawUrl,
    w: String(w),
    h: String(h),
    fit,
    output: "jpg",
    q: "88",
  });
  if (cbg) params.set("cbg", cbg);
  return `https://wsrv.nl/?${params.toString()}`;
}

export async function publishToInstagramDirect({
  userId,
  accessToken,
  caption,
  imageAttempts = [],
  carouselImages = [],
  userTags = [],
}) {
  const safeCaption = sanitizeInstagramCaption(caption);
  if (Array.isArray(carouselImages) && carouselImages.length >= 2) {
    const carouselRes = await publishInstagramCarouselDirect({
      userId,
      accessToken,
      caption: safeCaption,
      carouselImages,
      userTags,
    });
    if (carouselRes.ok) return carouselRes;
    console.warn(
      `⚠️  Instagram carousel publish failed (${carouselRes.error}); falling back to single-image post...`
    );
  }

  // Never silently fall back to the default BrandBite avatar logo on Instagram —
  // product posts must always show a real product photo.
  const productImageAttempts = (imageAttempts || []).filter(
    (u) => typeof u === "string" && u.trim() && !/brandbite-avatar\.png/i.test(u)
  );
  if (productImageAttempts.length === 0) {
    return {
      ok: false,
      error: "Refusing to post default BrandBite logo on Instagram — real product photo required.",
    };
  }

  const userTagsJson = buildInstagramUserTagsParam(userTags);
  let lastError = "No image URL provided";

  // Build attempt queue dynamically so an aspect-ratio / format rejection can
  // immediately retry the same real product photo normalized to 1080x1080 JPEG.
  const attemptQueue = productImageAttempts.map((url) => ({
    url,
    normalizedFallback: false,
  }));

  for (let i = 0; i < attemptQueue.length; i++) {
    const { url: imageUrl, normalizedFallback } = attemptQueue[i];
    try {
      // 1. Create media container (with optional verified photo user_tags + safe fallback)
      const createContainer = async (withTags) => {
        const createBody = new URLSearchParams({
          image_url: imageUrl,
          caption: safeCaption,
          access_token: accessToken,
          ...(withTags && userTagsJson ? { user_tags: userTagsJson } : {}),
        });
        for (let attempt = 0; attempt < 2; attempt++) {
          const createRes = await fetch(
            `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(userId)}/media`,
            { method: "POST", body: createBody }
          );
          const createData = await createRes.json().catch(() => ({}));
          const isRateLimit = isMetaRateLimitError(createData);
          if (isRateLimit && attempt === 0) {
            console.warn("⚠️  Meta Graph API transient rate limit; waiting 15s and retrying once...");
            await sleep(15000);
            continue;
          }
          return {
            ok: createRes.ok && Boolean(createData.id),
            data: createData,
            status: createRes.status,
            isRateLimit,
          };
        }
        return { ok: false, data: {}, status: 429, isRateLimit: true };
      };

      let createAttempt = await createContainer(Boolean(userTagsJson));
      const initialErrMsg = createAttempt.data?.error?.message || "";
      const isAspectOrMediaErr =
        /aspect ratio is not supported|only photo or video|image format|could not be fetched|media download/i.test(
          initialErrMsg
        );
      if (
        !createAttempt.ok &&
        userTagsJson &&
        !createAttempt.isRateLimit &&
        !isAspectOrMediaErr
      ) {
        console.warn(
          `⚠️  Instagram rejected user_tags (${initialErrMsg || `HTTP ${createAttempt.status}`}); retrying without photo tags...`
        );
        createAttempt = await createContainer(false);
      }

      const createData = createAttempt.data;
      if (!createAttempt.ok) {
        lastError = createData.error?.message || `HTTP ${createAttempt.status}`;
        if (!normalizedFallback && /aspect ratio is not supported|image format|only photo|could not be fetched/i.test(lastError)) {
          const normalized = buildWsrvNormalizedUrl(imageUrl, {
            w: 1080,
            h: 1080,
            fit: "cover",
          });
          if (normalized && !attemptQueue.some((a) => a.url === normalized)) {
            console.warn(
              `⚠️  Instagram rejected image (${lastError}); retrying with 1:1 normalized JPEG...`
            );
            attemptQueue.splice(i + 1, 0, { url: normalized, normalizedFallback: true });
            continue;
          }
        }
        if (i + 1 < attemptQueue.length) {
          console.warn(`⚠️  Instagram rejected image (${lastError}); retrying next image...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      // 2. Wait for container to finish processing
      const statusUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
        createData.id
      )}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`;
      const poll = await pollContainerStatus(
        statusUrl,
        ["FINISHED", "PUBLISHED"],
        ["ERROR", "EXPIRED"]
      );
      if (!poll.ok) {
        lastError = poll.error;
        if (i + 1 < attemptQueue.length) {
          console.warn(`⚠️  Instagram container failed (${lastError}); retrying next image...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      // 3. Publish container (reconcile ghost-success Code 4 before ever retrying)
      const pubBody = new URLSearchParams({
        creation_id: createData.id,
        access_token: accessToken,
      });
      const publishStartedMs = Date.now();
      let pubRes = null;
      let pubData = {};
      for (let pubAttempt = 0; pubAttempt < 2; pubAttempt++) {
        pubRes = await fetch(
          `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(userId)}/media_publish`,
          { method: "POST", body: pubBody }
        );
        pubData = await pubRes.json().catch(() => ({}));
        if (pubRes.ok && pubData.id) break;

        // Meta often publishes the post anyway when returning Code 4 / 5xx ("ghost success")
        if (isMetaRateLimitError(pubData) || pubRes.status >= 500) {
          console.warn(
            `⚠️  Instagram media_publish returned ${formatMetaError(pubData, pubRes.status)}; checking if post already went live...`
          );
          const ghostId = await reconcileRecentInstagramPost({
            userId,
            accessToken,
            caption: safeCaption,
            sinceMs: publishStartedMs,
          });
          if (ghostId) {
            console.log(`✅ Reconciled Instagram ghost-success post -> id=${ghostId}`);
            return { ok: true, id: ghostId, imageUrl, reconciled: true };
          }
          if (pubAttempt === 0) {
            console.warn(
              "⚠️  Post not live yet; waiting 12s and retrying same container once..."
            );
            await sleep(12000);
            continue;
          }
        }
        break;
      }
      if (!pubRes?.ok || !pubData.id) {
        lastError = formatMetaError(pubData, pubRes?.status || 500);
        if (i + 1 < attemptQueue.length) {
          console.warn(`⚠️  Instagram publish failed (${lastError}); retrying next image...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      return { ok: true, id: pubData.id, imageUrl };
    } catch (err) {
      lastError = err.message;
      if (i + 1 < attemptQueue.length) {
        console.warn(`⚠️  Instagram attempt error (${lastError}); retrying next image...`);
      }
    }
  }

  return { ok: false, error: lastError };
}

/**
 * Publish a 9:16 photo or video directly to Instagram Stories via Meta Graph API
 * (`media_type=STORIES`).
 *
 * Limitations of Meta's official Graph API:
 *   - Interactive stickers (clickable Link, Poll, Mention, Music) are NOT supported.
 *   - Media must be hosted at a publicly reachable HTTPS URL (JPEG for images, MP4 for video;
 *     recommended 1080x1920 / 9:16 vertical aspect ratio).
 */
export async function publishToInstagramStoryDirect({
  userId,
  accessToken,
  imageAttempts = [],
  mediaUrl = null,
  videoUrl = null,
  isPreRenderedCard = false,
}) {
  const rawImages = [
    ...(Array.isArray(imageAttempts) ? imageAttempts : []),
    ...(mediaUrl ? [mediaUrl] : []),
  ].filter((u) => typeof u === "string" && u.trim() && !/brandbite-avatar\.png/i.test(u));

  // Frame photos into clean 9:16 (1080x1920) Story JPEGs via wsrv.nl.
  // For pre-rendered BrandBite 1080x1920 Story Cards (PNG), convert cleanly to JPEG with fit=cover.
  const expandedImageUrls = [];
  for (const raw of rawImages) {
    const framed = isPreRenderedCard
      ? buildWsrvNormalizedUrl(raw, {
          w: 1080,
          h: 1920,
          fit: "cover",
        })
      : buildWsrvNormalizedUrl(raw, {
          w: 1080,
          h: 1920,
          fit: "contain",
          cbg: "1C1410",
        });
    if (framed && !expandedImageUrls.includes(framed)) expandedImageUrls.push(framed);
    if (!isPreRenderedCard && !expandedImageUrls.includes(raw)) expandedImageUrls.push(raw);
  }

  const candidates = videoUrl
    ? [{ kind: "video", url: videoUrl }]
    : expandedImageUrls.map((url) => ({ kind: "image", url }));

  if (candidates.length === 0) {
    return { ok: false, error: "No Story image or video URL provided" };
  }

  let lastError = "Unknown Instagram Story publish error";

  for (let i = 0; i < candidates.length; i++) {
    const media = candidates[i];
    try {
      // 1. Create STORIES media container (with rate-limit retry)
      const createBody = new URLSearchParams({
        media_type: "STORIES",
        access_token: accessToken,
      });
      if (media.kind === "video") {
        createBody.set("video_url", media.url);
      } else {
        createBody.set("image_url", media.url);
      }

      let createRes = null;
      let createData = {};
      for (let attempt = 0; attempt < 2; attempt++) {
        createRes = await fetch(
          `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(userId)}/media`,
          { method: "POST", body: createBody }
        );
        createData = await createRes.json().catch(() => ({}));
        if (createRes.ok && createData.id) break;
        if (isMetaRateLimitError(createData) && attempt === 0) {
          console.warn("⚠️  Instagram Story create hit rate limit; waiting 15s and retrying...");
          await sleep(15000);
          continue;
        }
        break;
      }
      if (!createRes?.ok || !createData.id) {
        lastError = createData.error?.message || `HTTP ${createRes?.status || 500}`;
        if (i + 1 < candidates.length) {
          console.warn(`⚠️  Instagram Story rejected media (${lastError}); retrying next...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      // 2. Poll container status (videos may take longer to transcode than images)
      const statusUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
        createData.id
      )}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`;
      const poll = await pollContainerStatus(
        statusUrl,
        ["FINISHED", "PUBLISHED"],
        ["ERROR", "EXPIRED"],
        media.kind === "video" ? 24 : 14,
        media.kind === "video" ? 3000 : 2500
      );
      if (!poll.ok) {
        lastError = poll.error;
        if (i + 1 < candidates.length) {
          console.warn(`⚠️  Instagram Story container failed (${lastError}); retrying next...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      // 3. Publish Story container (reconcile ghost-success Code 4 before ever retrying)
      const pubBody = new URLSearchParams({
        creation_id: createData.id,
        access_token: accessToken,
      });
      const storyPublishStartedMs = Date.now();
      let pubRes = null;
      let pubData = {};
      for (let pubAttempt = 0; pubAttempt < 2; pubAttempt++) {
        pubRes = await fetch(
          `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(userId)}/media_publish`,
          { method: "POST", body: pubBody }
        );
        pubData = await pubRes.json().catch(() => ({}));
        if (pubRes.ok && pubData.id) break;
        if (isMetaRateLimitError(pubData) || pubRes.status >= 500) {
          console.warn(
            `⚠️  Instagram Story publish returned ${formatMetaError(pubData, pubRes.status)}; checking if Story went live...`
          );
          const ghostStoryId = await reconcileRecentInstagramStory({
            userId,
            accessToken,
            sinceMs: storyPublishStartedMs,
          });
          if (ghostStoryId) {
            console.log(`✅ Reconciled Instagram Story ghost-success -> id=${ghostStoryId}`);
            return {
              ok: true,
              id: ghostStoryId,
              mediaType: media.kind,
              mediaUrl: media.url,
              reconciled: true,
            };
          }
          if (pubAttempt === 0) {
            await sleep(12000);
            continue;
          }
        }
        break;
      }
      if (!pubRes?.ok || !pubData.id) {
        lastError = formatMetaError(pubData, pubRes?.status || 500);
        if (i + 1 < candidates.length) {
          console.warn(`⚠️  Instagram Story publish failed (${lastError}); retrying next...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      return { ok: true, id: pubData.id, mediaType: media.kind, mediaUrl: media.url };
    } catch (err) {
      lastError = err.message;
      if (i + 1 < candidates.length) {
        console.warn(`⚠️  Instagram Story attempt error (${lastError}); retrying next...`);
      }
    }
  }

  return { ok: false, error: lastError };
}

/**
 * Publish a photo + text post directly to Threads via Meta Threads API.
 */
export async function publishToThreadsDirect({
  userId,
  accessToken,
  text,
  imageAttempts = [],
  topicTag = null,
}) {
  let lastError = "No image URL provided";

  for (let i = 0; i < imageAttempts.length; i++) {
    const imageUrl = imageAttempts[i];
    try {
      // 1. Create Threads IMAGE container
      const createParams = new URLSearchParams({
        media_type: "IMAGE",
        image_url: imageUrl,
        text: text.slice(0, 500),
        access_token: accessToken,
      });
      if (topicTag && !/[.&]/.test(topicTag)) {
        createParams.set("topic_tag", topicTag.slice(0, 50));
      }

      const createRes = await fetch(
        `https://graph.threads.net/v1.0/${encodeURIComponent(userId)}/threads`,
        { method: "POST", body: createParams }
      );
      const createData = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !createData.id) {
        lastError = createData.error?.message || `HTTP ${createRes.status}`;
        if (i + 1 < imageAttempts.length) {
          console.warn(`⚠️  Threads rejected image (${lastError}); retrying next image...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      // 2. Wait for container to finish processing
      const statusUrl = `https://graph.threads.net/v1.0/${encodeURIComponent(
        createData.id
      )}?fields=status,error_message&access_token=${encodeURIComponent(accessToken)}`;
      const poll = await pollContainerStatus(
        statusUrl,
        ["FINISHED", "PUBLISHED"],
        ["ERROR", "EXPIRED"]
      );
      if (!poll.ok) {
        lastError = poll.error;
        if (i + 1 < imageAttempts.length) {
          console.warn(`⚠️  Threads container failed (${lastError}); retrying next image...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      // 3. Publish Threads container (retry once on Meta's eventual-consistency "resource does not exist" flake)
      const pubParams = new URLSearchParams({
        creation_id: createData.id,
        access_token: accessToken,
      });
      let pubRes;
      let pubData = {};
      for (let pubAttempt = 0; pubAttempt < 3; pubAttempt++) {
        if (pubAttempt > 0) {
          const delayMs = pubAttempt * 4000;
          console.warn(
            `⚠️  Threads publish transient error (${pubData.error?.message || `HTTP ${pubRes?.status}`}); waiting ${delayMs / 1000}s and retrying...`
          );
          await sleep(delayMs);
        }
        pubRes = await fetch(
          `https://graph.threads.net/v1.0/${encodeURIComponent(userId)}/threads_publish`,
          { method: "POST", body: pubParams }
        );
        pubData = await pubRes.json().catch(() => ({}));
        if (pubRes.ok && pubData.id) break;
        const transient = /resource does not exist|temporarily unavailable|try again/i.test(
          pubData.error?.message || ""
        );
        if (!transient) break;
      }
      if (!pubRes.ok || !pubData.id) {
        lastError = pubData.error?.message || `HTTP ${pubRes.status}`;
        if (i + 1 < imageAttempts.length) {
          console.warn(`⚠️  Threads publish failed (${lastError}); retrying next image...`);
          continue;
        }
        return { ok: false, error: lastError };
      }

      return { ok: true, id: pubData.id, imageUrl };
    } catch (err) {
      lastError = err.message;
      if (i + 1 < imageAttempts.length) {
        console.warn(`⚠️  Threads attempt error (${lastError}); retrying next image...`);
      }
    }
  }

  return { ok: false, error: lastError };
}

async function resolveBlueskyDid(handle) {
  try {
    const res = await fetch(
      `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return typeof data?.did === "string" && data.did.startsWith("did:") ? data.did : null;
  } catch {
    return null;
  }
}

async function buildBlueskyFacets(text) {
  const facets = [];
  const utf8ByteOffset = (charIdx) => Buffer.byteLength(text.slice(0, charIdx), "utf8");

  // Clickable URLs
  for (const m of text.matchAll(/https?:\/\/[^\s)]+/g)) {
    const start = m.index;
    const end = start + m[0].length;
    facets.push({
      index: { byteStart: utf8ByteOffset(start), byteEnd: utf8ByteOffset(end) },
      features: [{ $type: "app.bsky.richtext.facet#link", uri: m[0] }],
    });
  }

  // Clickable #hashtags
  for (const m of text.matchAll(/(^|\s)(#[A-Za-z][A-Za-z0-9_]{1,40})/g)) {
    const start = m.index + m[1].length;
    const tagText = m[2];
    const end = start + tagText.length;
    facets.push({
      index: { byteStart: utf8ByteOffset(start), byteEnd: utf8ByteOffset(end) },
      features: [{ $type: "app.bsky.richtext.facet#tag", tag: tagText.slice(1) }],
    });
  }

  // Clickable @mentions (strictly real domain-style Bluesky handles resolved to live DIDs)
  for (const m of text.matchAll(/(^|\s)(@([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+))/gi)) {
    const start = m.index + m[1].length;
    const mentionText = m[2];
    const handle = m[3].toLowerCase();
    const did = await resolveBlueskyDid(handle);
    if (!did) continue;
    const end = start + mentionText.length;
    facets.push({
      index: { byteStart: utf8ByteOffset(start), byteEnd: utf8ByteOffset(end) },
      features: [{ $type: "app.bsky.richtext.facet#mention", did }],
    });
  }

  return facets;
}

function clampBlueskyGraphemes(text, maxGraphemes = 298) {
  const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
  const graphemes = Array.from(segmenter.segment(text), (s) => s.segment);
  if (graphemes.length <= maxGraphemes) return text;
  return graphemes.slice(0, maxGraphemes - 1).join("").trimEnd() + "…";
}

async function uploadBlueskyBlob(accessJwt, imageAttempts = []) {
  for (const imageUrl of imageAttempts) {
    try {
      const imgRes = await fetch(imageUrl, {
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; BrandBite-SocialBot/1.0)",
          Accept: "image/jpeg, image/png;q=0.9, */*;q=0.1",
        },
      });
      if (!imgRes.ok) continue;
      const rawCt = (imgRes.headers.get("content-type") || "").toLowerCase();
      const mime = rawCt.includes("image/png")
        ? "image/png"
        : rawCt.includes("image/jpeg") || rawCt.includes("image/jpg")
        ? "image/jpeg"
        : null;
      if (!mime) continue;

      const bytes = new Uint8Array(await imgRes.arrayBuffer());
      if (bytes.byteLength < 1000 || bytes.byteLength > BSKY_MAX_BLOB_BYTES) {
        console.warn(
          `⚠️  Bluesky skipping image (${bytes.byteLength} bytes, limit ${BSKY_MAX_BLOB_BYTES}); trying next...`
        );
        continue;
      }

      const upRes = await fetch(`${BSKY_SERVICE}/xrpc/com.atproto.repo.uploadBlob`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessJwt}`,
          "Content-Type": mime,
        },
        body: bytes,
      });
      const upData = await upRes.json().catch(() => ({}));
      if (upRes.ok && upData?.blob) {
        return { blob: upData.blob, imageUrl };
      }
    } catch {
      // Try next candidate
    }
  }
  return { blob: null, imageUrl: null };
}

/**
 * Publish directly to Bluesky via ATProto with clickable URL/hashtag facets
 * and an external link card (with photo thumbnail) or native image embed.
 */
export async function publishToBlueskyDirect({
  identifier,
  appPassword,
  text,
  imageAttempts = [],
  linkUrl = null,
  linkTitle = "BrandBite",
  linkDescription = "Live fast-food drops, limited-time menus, and snack news.",
  imageAlt = "BrandBite food news photo",
}) {
  const sessionRes = await fetch(`${BSKY_SERVICE}/xrpc/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password: appPassword }),
  });
  const session = await sessionRes.json().catch(() => ({}));
  if (!sessionRes.ok || !session.accessJwt || !session.did) {
    return {
      ok: false,
      error: session.message || `Bluesky login failed (HTTP ${sessionRes.status})`,
    };
  }

  const finalText = clampBlueskyGraphemes(text, 298);
  const facets = await buildBlueskyFacets(finalText);
  const { blob, imageUrl } = await uploadBlueskyBlob(session.accessJwt, imageAttempts);

  let embed = undefined;
  const resolvedLink = linkUrl || (finalText.match(/https?:\/\/[^\s)]+/)?.[0] ?? null);
  if (resolvedLink) {
    embed = {
      $type: "app.bsky.embed.external",
      external: {
        uri: resolvedLink,
        title: String(linkTitle || "BrandBite").slice(0, 120),
        description: String(linkDescription || "").slice(0, 240),
        ...(blob ? { thumb: blob } : {}),
      },
    };
  } else if (blob) {
    embed = {
      $type: "app.bsky.embed.images",
      images: [{ alt: String(imageAlt || "BrandBite").slice(0, 300), image: blob }],
    };
  }

  const record = {
    $type: "app.bsky.feed.post",
    text: finalText,
    createdAt: new Date().toISOString(),
    langs: ["en"],
    ...(facets.length > 0 ? { facets } : {}),
    ...(embed ? { embed } : {}),
  };

  const postRes = await fetch(`${BSKY_SERVICE}/xrpc/com.atproto.repo.createRecord`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.accessJwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repo: session.did,
      collection: "app.bsky.feed.post",
      record,
    }),
  });
  const postData = await postRes.json().catch(() => ({}));
  if (!postRes.ok || !postData.uri) {
    return {
      ok: false,
      error: postData.message || `Bluesky post failed (HTTP ${postRes.status})`,
    };
  }

  return { ok: true, id: postData.uri, imageUrl };
}

/**
 * Extract the Bluesky record key (rkey) from an AT URI, bsky.app post URL, or bare rkey.
 */
export function parseBlueskyRkey(uriOrRkey = "") {
  const raw = String(uriOrRkey || "").trim();
  if (!raw) return null;
  const atMatch = raw.match(/\/app\.bsky\.feed\.post\/([a-z0-9]+)$/i);
  if (atMatch?.[1]) return atMatch[1];
  const webMatch = raw.match(/bsky\.app\/profile\/[^/]+\/post\/([a-z0-9]+)/i);
  if (webMatch?.[1]) return webMatch[1];
  if (/^[a-z0-9]{8,24}$/i.test(raw)) return raw;
  return null;
}

/**
 * Delete a Bluesky post directly via ATProto com.atproto.repo.deleteRecord.
 */
export async function deleteBlueskyPostDirect({
  identifier,
  appPassword,
  uriOrRkey,
}) {
  const rkey = parseBlueskyRkey(uriOrRkey);
  if (!rkey) {
    return { ok: false, error: `Invalid Bluesky post URI/URL/rkey: ${uriOrRkey}` };
  }

  const sessionRes = await fetch(`${BSKY_SERVICE}/xrpc/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password: appPassword }),
  });
  const session = await sessionRes.json().catch(() => ({}));
  if (!sessionRes.ok || !session.accessJwt || !session.did) {
    return {
      ok: false,
      error: session.message || `Bluesky login failed (HTTP ${sessionRes.status})`,
    };
  }

  const delRes = await fetch(`${BSKY_SERVICE}/xrpc/com.atproto.repo.deleteRecord`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.accessJwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      repo: session.did,
      collection: "app.bsky.feed.post",
      rkey,
    }),
  });
  const delData = await delRes.json().catch(() => ({}));
  if (!delRes.ok) {
    return {
      ok: false,
      error: delData.message || `Bluesky delete failed (HTTP ${delRes.status})`,
    };
  }

  return { ok: true, id: `at://${session.did}/app.bsky.feed.post/${rkey}`, rkey };
}

/**
 * Attempt to delete a Threads post directly via Meta Threads API (requires threads_delete scope).
 */
export async function deleteThreadsPostDirect({ accessToken, postId }) {
  const cleanId = String(postId || "").trim();
  if (!cleanId) {
    return { ok: false, error: "Missing Threads post ID" };
  }
  try {
    const res = await fetch(
      `https://graph.threads.net/v1.0/${encodeURIComponent(cleanId)}?access_token=${encodeURIComponent(
        accessToken
      )}`,
      { method: "DELETE" }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error || data.success === false) {
      return {
        ok: false,
        error: data.error?.message || `HTTP ${res.status}`,
      };
    }
    return { ok: true, id: cleanId };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
