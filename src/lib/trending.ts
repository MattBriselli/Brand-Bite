"use client";

import { readGoogleSession } from "@/lib/google-auth";
import {
  isAutomatedBrowser,
  isNonProductionHost,
  isOwnerAnalyticsSession,
} from "@/lib/telemetry";
import {
  isStaleForPromotion,
  type PromotableItemLike,
} from "@/lib/timeliness";

const API_BASE = (
  process.env.NEXT_PUBLIC_SIGHTINGS_API_URL || "https://api.eatbrandbite.com/sightings"
).replace(/\/sightings\/?$/, "");

const CLIENT_ID_STORAGE_KEY = "brandbite:client-id";
const PV_VISITOR_KEY = "brandbite:pv-vid";
const recordedClicksThisSession = new Set<string>();
let lastCardViewKey = "";
let lastCardViewAt = 0;

function getPersistentVisitorId(): string {
  if (typeof window === "undefined") return "";
  const makeId = () =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  try {
    let vid = localStorage.getItem(PV_VISITOR_KEY);
    if (!vid) {
      vid = makeId();
      localStorage.setItem(PV_VISITOR_KEY, vid);
    }
    return vid;
  } catch {
    try {
      let sid = sessionStorage.getItem(PV_VISITOR_KEY);
      if (!sid) {
        sid = makeId();
        sessionStorage.setItem(PV_VISITOR_KEY, sid);
      }
      return sid;
    } catch {
      return "";
    }
  }
}

export function recordCardView(params: {
  itemId: string;
  cardTitle: string;
  brandSlug?: string;
  brandName?: string;
  cardType?: string;
  idToken?: string | null;
}): void {
  if (isNonProductionHost() || isAutomatedBrowser() || !params.itemId) return;
  const itemId = params.itemId.trim().toLowerCase().slice(0, 120);
  if (!itemId) return;

  // Guard against React StrictMode / immediate duplicate mounts within 1.5s
  const now = Date.now();
  if (itemId === lastCardViewKey && now - lastCardViewAt < 1500) return;
  lastCardViewKey = itemId;
  lastCardViewAt = now;

  const session = readGoogleSession();
  const idToken = params.idToken || session?.idToken || "";
  const authState = isOwnerAnalyticsSession()
    ? "owner"
    : idToken || session
      ? "logged_in"
      : "logged_out";

  const payload = JSON.stringify({
    itemId,
    cardTitle: (params.cardTitle || itemId).trim().slice(0, 200),
    brandSlug: (params.brandSlug || "industry-wire").trim().toLowerCase().slice(0, 64),
    brandName: (params.brandName || params.brandSlug || "BrandBite").trim().slice(0, 80),
    cardType: (params.cardType || "live").trim().toLowerCase().slice(0, 32),
    authState,
    sessionId: getPersistentVisitorId(),
    ...(idToken.startsWith("bb1.") ? { idToken } : {}),
  });

  fetch(`${API_BASE}/telemetry/card-view`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // Non-blocking telemetry
  });
}

function getClientId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

export function recordCardClick(itemId: string, brandSlug: string): void {
  if (
    typeof window === "undefined" ||
    !itemId ||
    isNonProductionHost() ||
    isAutomatedBrowser() ||
    isOwnerAnalyticsSession()
  )
    return;
  const normalizedId = itemId.toLowerCase();
  if (recordedClicksThisSession.has(normalizedId)) return;
  recordedClicksThisSession.add(normalizedId);

  const payload = JSON.stringify({
    itemId: normalizedId,
    brandSlug: (brandSlug || "industry-wire").toLowerCase(),
    clientId: getClientId(),
  });
  const endpoint = `${API_BASE}/clicks`;

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "text/plain" });
      if (navigator.sendBeacon(endpoint, blob)) return;
    }
  } catch {
    // Fall through to fetch
  }

  fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // Non-blocking telemetry
  });
}

export async function fetchTrendingSignals(
  hours = 72
): Promise<{
  clicks: Record<string, number>;
  upvotes: Record<string, number>;
  comments: Record<string, number>;
}> {
  try {
    const res = await fetch(`${API_BASE}/trending?hours=${hours}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return { clicks: {}, upvotes: {}, comments: {} };
    const data = await res.json();
    if (!data?.ok) return { clicks: {}, upvotes: {}, comments: {} };
    return {
      clicks: (data.clicks as Record<string, number>) || {},
      upvotes: (data.upvotes as Record<string, number>) || {},
      comments: (data.comments as Record<string, number>) || {},
    };
  } catch {
    return { clicks: {}, upvotes: {}, comments: {} };
  }
}

export async function fetchTrendingClicks(
  hours = 72
): Promise<Record<string, number>> {
  const { clicks } = await fetchTrendingSignals(hours);
  return clicks;
}

export interface TrendingCandidate extends PromotableItemLike {
  id: string;
  title?: string;
  brandSlug: string;
  sourceId: string;
  publishedAt: string;
  type: string;
  kind: "editorial" | "wire" | "sighting";
  image?: string | null;
  editorialArticle?: PromotableItemLike["editorialArticle"] & { slug: string };
}

export interface TrendingMetrics {
  score: number;
  clicks: number;
  upvotes: number;
  comments: number;
  distinctSources48h: number;
  reasonLabel: string;
  isStale?: boolean;
}

function toSlugKey(item: TrendingCandidate): string {
  if (item.editorialArticle?.slug) {
    return item.editorialArticle.slug.toLowerCase();
  }
  const clean = item.id
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
  return clean || "brandbite-dispatch";
}

export function computeTrendingMetricsMap<T extends TrendingCandidate>(
  items: T[],
  clickCounts: Record<string, number>,
  referenceNowMs: number,
  upvoteCounts: Record<string, number> = {},
  commentCounts: Record<string, number> = {}
): Map<string, TrendingMetrics> {
  const now = referenceNowMs || Date.now();
  const window48hCutoff = now - 48 * 60 * 60 * 1000;

  // Count distinct outlets covering each brand within the last 48 hours
  const brandSources48h = new Map<string, Set<string>>();
  for (const item of items) {
    if (!item.brandSlug || item.brandSlug === "industry-wire") continue;
    const ts = Date.parse(item.publishedAt);
    if (!Number.isFinite(ts) || ts < window48hCutoff) continue;
    let set = brandSources48h.get(item.brandSlug);
    if (!set) {
      set = new Set<string>();
      brandSources48h.set(item.brandSlug, set);
    }
    set.add(item.sourceId);
  }

  const metricsMap = new Map<string, TrendingMetrics>();
  for (const item of items) {
    const ts = Date.parse(item.publishedAt);
    const ageHours = Number.isFinite(ts)
      ? Math.max(0, (now - ts) / (1000 * 60 * 60))
      : 999;

    const distinctSources48h =
      item.brandSlug && item.brandSlug !== "industry-wire"
        ? brandSources48h.get(item.brandSlug)?.size || 0
        : 0;
    const clicks = clickCounts[item.id.toLowerCase()] || 0;
    const upvotes = upvoteCounts[item.id.toLowerCase()] || 0;
    const comments = commentCounts[toSlugKey(item)] || 0;

    // Cross-source buzz (scoped to items published within 48h & capped) + reader engagement + recency decay
    const buzzPoints =
      ageHours <= 48 && distinctSources48h >= 2
        ? Math.min(24, (distinctSources48h - 1) * 6)
        : 0;
    const commentPoints = comments * 18;
    const upvotePoints = upvotes * 14;
    const clickPoints = clicks * 6;
    const recencyPoints =
      ageHours < 6
        ? 10
        : ageHours < 24
        ? 6
        : ageHours < 48
        ? 3
        : ageHours < 72
        ? 1
        : ageHours > 168
        ? -10
        : 0;
    // Gently favor BrandBite Originals with smooth daily decay:
    // Day 0: +14, Day 1: +12, Day 2: +10, Day 3: +8, Day 4: +6, Day 5: +4, Day 6: +2, Day 7+: 0
    const ageDays = Math.floor(ageHours / 24);
    const typePoints =
      item.kind === "editorial"
        ? Math.max(0, 14 - ageDays * 2)
        : item.type === "Deal" || item.type === "Limited-Time Offer"
        ? 2
        : 0;
    // Favor photo-backed stories strongly so Trending & Trending Now lead with crisp cover photography
    const photoPoints = item.image ? 14 : 0;
    // Anti-"ambulance chasing" guardrail: keep recalls, food-poisoning scares, lawsuits,
    // store-closure doom, and outrage rage-bait from hijacking the Trending Now spotlight
    const isAmbulanceChasing =
      item.kind !== "editorial" &&
      /\b(?:e\.?\s*coli|salmonella|listeria|norovirus|food\s+poisoning|contaminat(?:ed|ion)|recall(?:ed|s)?\b|health\s+(?:code\s+)?violation|boycott|layoffs?|bankrupt(?:cy)?|chapter\s+11|store\s+closures?|shutting\s+down|lawsuit|sued|scandal|backlash|outraged|furious|never\s+order|disgusting|why\s+[a-z0-9'’\s]+\s+is\s+(?:dying|failing))\b/i.test(
        item.title || ""
      );
    const qualityGuardPoints = isAmbulanceChasing ? -32 : 0;
    // Freshness Is King: never promote expired deals or passed single-day events (>24h past)
    const stale = isStaleForPromotion(item, now);
    const freshnessGuardPoints = stale ? -120 : 0;

    const score =
      buzzPoints +
      commentPoints +
      upvotePoints +
      clickPoints +
      recencyPoints +
      typePoints +
      photoPoints +
      qualityGuardPoints +
      freshnessGuardPoints;

    let reasonLabel = "Notable drop";
    if (stale) {
      reasonLabel = "Archive";
    } else if (item.kind === "editorial" && (upvotes >= 1 || comments >= 1 || clicks >= 2)) {
      reasonLabel = "Trending Original";
    } else if (upvotes >= 3 || comments >= 2) {
      reasonLabel = "Community favorite";
    } else if (upvotes >= 1 || comments >= 1) {
      reasonLabel = "Reader buzz";
    } else if (clicks >= 4) {
      reasonLabel = "Hot right now";
    } else if (ageHours <= 48 && distinctSources48h >= 3) {
      reasonLabel = "Major buzz";
    } else if (ageHours <= 48 && distinctSources48h >= 2) {
      reasonLabel = "Trending across feeds";
    } else if (clicks >= 1) {
      reasonLabel = "Picking up steam";
    } else if (item.kind === "editorial") {
      reasonLabel = "BrandBite Original";
    } else if (ageHours < 24) {
      reasonLabel = "Fresh today";
    }

    metricsMap.set(item.id, {
      score,
      clicks,
      upvotes,
      comments,
      distinctSources48h,
      reasonLabel,
      isStale: stale,
    });
  }

  return metricsMap;
}

export function pickTopTrendingItems<T extends TrendingCandidate>(
  items: T[],
  metricsMap: Map<string, TrendingMetrics>,
  limit = 4,
  brokenImageIds?: Set<string>
): { item: T; metrics: TrendingMetrics }[] {
  const hasPhoto = (item: T) =>
    Boolean(item.image) && !(brokenImageIds && brokenImageIds.has(item.id));

  const ranked = [...items]
    .map((item) => ({
      item,
      metrics: metricsMap.get(item.id) || {
        score: 0,
        clicks: 0,
        upvotes: 0,
        comments: 0,
        distinctSources48h: 0,
        reasonLabel: "Notable drop",
      },
    }))
    .filter((entry) => !entry.metrics.isStale)
    .sort((a, b) => {
      if (b.metrics.score !== a.metrics.score) {
        return b.metrics.score - a.metrics.score;
      }
      return b.item.publishedAt.localeCompare(a.item.publishedAt);
    });

  // Pass 1: pick distinct-brand trending items that have a valid cover photo
  // Pass 2: only fall back to image-less items if fewer than `limit` photo-backed stories exist
  const photoRanked = ranked.filter((entry) => hasPhoto(entry.item));
  const noPhotoRanked = ranked.filter((entry) => !hasPhoto(entry.item));

  const picked: { item: T; metrics: TrendingMetrics }[] = [];
  const seenBrands = new Set<string>();

  for (const pool of [photoRanked, noPhotoRanked]) {
    for (const entry of pool) {
      if (picked.length >= limit) break;
      const slug = entry.item.brandSlug;
      if (slug === "industry-wire" && ranked.length > limit * 2) continue;
      if (slug && seenBrands.has(slug)) continue;
      if (slug) seenBrands.add(slug);
      picked.push(entry);
    }
  }

  return picked;
}

/**
 * Sorts items by trending score while applying a diminishing repeat-brand penalty
 * so one heavily covered brand (e.g. Costco with 15 articles) cannot monopolize
 * the top of the Trending feed. Each brand's #1 trending story keeps its full score,
 * while its 2nd, 3rd, ... stories are naturally interleaved behind other brands.
 */
export function sortTrendingWithBrandDiversity<T extends TrendingCandidate>(
  items: T[],
  metricsMap: Map<string, TrendingMetrics>
): T[] {
  const byRawScore = [...items].sort((a, b) => {
    const scoreA = metricsMap.get(a.id)?.score ?? 0;
    const scoreB = metricsMap.get(b.id)?.score ?? 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.publishedAt.localeCompare(a.publishedAt);
  });

  const seenBrandCount = new Map<string, number>();
  const diversified = byRawScore.map((item) => {
    const rawScore = metricsMap.get(item.id)?.score ?? 0;
    const slug = item.brandSlug;
    let brandRank = 0;
    if (slug && slug !== "industry-wire") {
      brandRank = seenBrandCount.get(slug) || 0;
      seenBrandCount.set(slug, brandRank + 1);
    }
    const effectiveScore = rawScore - brandRank * 22;
    return { item, effectiveScore, rawScore };
  });

  diversified.sort((a, b) => {
    if (b.effectiveScore !== a.effectiveScore) {
      return b.effectiveScore - a.effectiveScore;
    }
    if (b.rawScore !== a.rawScore) {
      return b.rawScore - a.rawScore;
    }
    return b.item.publishedAt.localeCompare(a.item.publishedAt);
  });

  return diversified.map((d) => d.item);
}
