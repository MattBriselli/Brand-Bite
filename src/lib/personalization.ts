"use client";

import { useEffect, useState } from "react";
import { BRANDS, type Article, type BrandInfo } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import {
  AUTH_CHANGED_EVENT,
  clearGoogleSession,
  readGoogleSession,
  type GoogleUserSession,
} from "@/lib/google-auth";

const API_BASE = "https://api.eatbrandbite.com";
const LOCAL_FOLLOWED_KEY = "brandbite:followed-brands-v1";
const LOCAL_ALERTS_SEEN_KEY = "brandbite:alerts-seen-at-v1";
const LOCAL_FOLLOWED_AT_KEY = "brandbite:followed-at-v1";

export const MAX_FOLLOWED_BRANDS = 250;
export const PREFS_CHANGED_EVENT = "brandbite:prefs-changed";
export const OPEN_ACCOUNT_DRAWER_EVENT = "brandbite:open-account-drawer";

export interface PersonalizationState {
  followedBrands: string[];
  brandFollowedAt: Record<string, string>;
  lastAlertsSeenAt: string | null;
  syncedWithAccount: boolean;
  hydrated: boolean;
}

export interface BrandAlertItem {
  id: string;
  title: string;
  brand: string;
  brandSlug: string;
  href: string;
  isExternal: boolean;
  type: string;
  publishedAt: string;
  publishedFormatted: string;
  image: string | null;
  sourceName: string;
  isOriginal: boolean;
  isUnread: boolean;
}

const ALERT_STOP_WORDS = new Set([
  "a", "an", "and", "at", "back", "brand", "brings", "chain", "collab", "day",
  "deal", "deals", "debuts", "dec", "december", "drop", "drops", "fast", "food",
  "for", "free", "from", "gets", "here", "holiday", "in", "inspired", "into",
  "is", "it", "launch", "launches", "limited", "menu", "national", "new", "now",
  "of", "offer", "offers", "on", "or", "out", "promo", "restaurant", "returns",
  "rolls", "season", "seasonal", "special", "the", "this", "through", "time",
  "to", "today", "with", "year", "2025", "2026",
]);

function normalizeSlug(slug: string): string {
  return String(slug || "").trim().toLowerCase();
}

export function readLocalFollowedBrands(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_FOLLOWED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      const slug = normalizeSlug(String(item || ""));
      if (slug && !seen.has(slug)) {
        seen.add(slug);
        out.push(slug);
        if (out.length >= MAX_FOLLOWED_BRANDS) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

function writeLocalFollowedBrands(slugs: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const clean = slugs.slice(0, MAX_FOLLOWED_BRANDS);
    localStorage.setItem(LOCAL_FOLLOWED_KEY, JSON.stringify(clean));
    if (document.documentElement.dataset.auth !== "in") {
      if (clean.length > 0) {
        document.documentElement.dataset.auth = "saved";
      } else {
        delete document.documentElement.dataset.auth;
      }
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function readLocalBrandFollowedAt(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_FOLLOWED_AT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const slug = normalizeSlug(k);
      const ms = typeof v === "string" ? Date.parse(v) : NaN;
      if (slug && Number.isFinite(ms)) {
        out[slug] = new Date(ms).toISOString();
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalBrandFollowedAt(map: Record<string, string>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_FOLLOWED_AT_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function readLocalAlertsSeenAt(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LOCAL_ALERTS_SEEN_KEY);
    if (!raw) return null;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  } catch {
    return null;
  }
}

function writeLocalAlertsSeenAt(iso: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (iso) localStorage.setItem(LOCAL_ALERTS_SEEN_KEY, iso);
    else localStorage.removeItem(LOCAL_ALERTS_SEEN_KEY);
  } catch {
    // Ignore
  }
}

// Shared module-level store so Header, Follow buttons, Drawer, and Feed never duplicate API calls
let storeState: PersonalizationState = {
  followedBrands: [],
  brandFollowedAt: {},
  lastAlertsSeenAt: null,
  syncedWithAccount: false,
  hydrated: false,
};

let lastSyncedPseudoId: string | null = null;
let syncInFlight: Promise<void> | null = null;
let listenersInitialized = false;

function emitPrefsChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PREFS_CHANGED_EVENT, { detail: storeState }));
}

function setStoreState(patch: Partial<PersonalizationState>): void {
  storeState = { ...storeState, ...patch };
  emitPrefsChanged();
}

export type AccountDrawerTab = "alerts" | "brands" | "ratings" | "hub";

export function openAccountDrawer(tab: AccountDrawerTab = "alerts"): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_ACCOUNT_DRAWER_EVENT, { detail: { tab } }));
}

async function syncPreferencesForSession(session: GoogleUserSession | null): Promise<void> {
  if (!session) {
    // Signed out: if transitioning away from an account, clear account-backed follows
    // cleanly so shared devices don't retain the previous account's follows.
    if (lastSyncedPseudoId !== null) {
      lastSyncedPseudoId = null;
      writeLocalFollowedBrands([]);
      writeLocalBrandFollowedAt({});
      setStoreState({
        followedBrands: [],
        brandFollowedAt: {},
        lastAlertsSeenAt: readLocalAlertsSeenAt(),
        syncedWithAccount: false,
        hydrated: true,
      });
    } else {
      setStoreState({
        followedBrands: readLocalFollowedBrands(),
        brandFollowedAt: readLocalBrandFollowedAt(),
        lastAlertsSeenAt: readLocalAlertsSeenAt(),
        syncedWithAccount: false,
        hydrated: true,
      });
    }
    return;
  }

  if (lastSyncedPseudoId === session.pseudoId && storeState.syncedWithAccount) {
    return;
  }
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    try {
      const localGuestBrands = readLocalFollowedBrands();

      // If the reader followed brands while logged out, seamlessly merge them into D1 on sign-in
      if (localGuestBrands.length > 0 && lastSyncedPseudoId !== session.pseudoId) {
        const mergeRes = await fetch(`${API_BASE}/me/brands`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.idToken}`,
          },
          body: JSON.stringify({ action: "merge", brandSlugs: localGuestBrands }),
        });
        if (mergeRes.status === 401) {
          clearGoogleSession();
          return;
        }
      }

      const res = await fetch(`${API_BASE}/me/preferences`, {
        method: "GET",
        headers: { Authorization: `Bearer ${session.idToken}` },
      });
      if (res.status === 401) {
        clearGoogleSession();
        return;
      }
      if (!res.ok) return;

      const data = await res.json();
      if (!data?.ok) return;

      const serverBrands = Array.isArray(data.followedBrands)
        ? data.followedBrands.map((s: string) => normalizeSlug(s)).filter(Boolean)
        : [];
      const localSeen = readLocalAlertsSeenAt();
      const serverSeen = typeof data.lastAlertsSeenAt === "string" ? data.lastAlertsSeenAt : null;

      // Pick the newer alert watermark so neither device regresses read state.
      // For brand-new accounts with no watermark yet, initialize to NOW (0 unread).
      let bestSeen = serverSeen || localSeen;
      if (serverSeen && localSeen) {
        bestSeen = Date.parse(serverSeen) >= Date.parse(localSeen) ? serverSeen : localSeen;
      }
      if (!bestSeen && serverBrands.length > 0) {
        bestSeen = new Date().toISOString();
      }

      const followedAtMap = readLocalBrandFollowedAt();
      const nowIso = new Date().toISOString();
      for (const slug of serverBrands) {
        if (!followedAtMap[slug]) {
          followedAtMap[slug] = bestSeen || nowIso;
        }
      }

      lastSyncedPseudoId = session.pseudoId;
      writeLocalFollowedBrands(serverBrands);
      writeLocalBrandFollowedAt(followedAtMap);
      if (bestSeen) writeLocalAlertsSeenAt(bestSeen);

      setStoreState({
        followedBrands: serverBrands,
        brandFollowedAt: followedAtMap,
        lastAlertsSeenAt: bestSeen,
        syncedWithAccount: true,
        hydrated: true,
      });
    } catch {
      // Keep local snapshot if offline
      setStoreState({
        followedBrands: readLocalFollowedBrands(),
        brandFollowedAt: readLocalBrandFollowedAt(),
        lastAlertsSeenAt: readLocalAlertsSeenAt(),
        hydrated: true,
      });
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

function ensurePersonalizationListeners(): void {
  if (typeof window === "undefined" || listenersInitialized) return;
  listenersInitialized = true;

  // Immediate synchronous hydration from localStorage
  storeState = {
    followedBrands: readLocalFollowedBrands(),
    brandFollowedAt: readLocalBrandFollowedAt(),
    lastAlertsSeenAt: readLocalAlertsSeenAt(),
    syncedWithAccount: false,
    hydrated: true,
  };

  const currentSession = readGoogleSession();
  if (currentSession) {
    void syncPreferencesForSession(currentSession);
  }

  window.addEventListener(AUTH_CHANGED_EVENT, (e: Event) => {
    const custom = e as CustomEvent<GoogleUserSession | null>;
    void syncPreferencesForSession(custom.detail ?? readGoogleSession());
  });

  window.addEventListener("storage", (e) => {
    if (
      e.key === LOCAL_FOLLOWED_KEY ||
      e.key === LOCAL_FOLLOWED_AT_KEY ||
      e.key === LOCAL_ALERTS_SEEN_KEY
    ) {
      setStoreState({
        followedBrands: readLocalFollowedBrands(),
        brandFollowedAt: readLocalBrandFollowedAt(),
        lastAlertsSeenAt: readLocalAlertsSeenAt(),
        hydrated: true,
      });
    }
  });
}

export function getPersonalizationSnapshot(): PersonalizationState {
  if (typeof window !== "undefined") {
    ensurePersonalizationListeners();
  }
  return storeState;
}

export async function toggleFollowBrand(
  brandSlug: string
): Promise<{ following: boolean; capped?: boolean; signedIn: boolean }> {
  ensurePersonalizationListeners();
  const slug = normalizeSlug(brandSlug);
  if (!slug) return { following: false, signedIn: false };

  const current = storeState.followedBrands;
  const isFollowing = current.includes(slug);
  const nextFollowing = !isFollowing;

  if (nextFollowing && current.length >= MAX_FOLLOWED_BRANDS) {
    return { following: false, capped: true, signedIn: Boolean(readGoogleSession()) };
  }

  const nowIso = new Date().toISOString();
  const optimistic = nextFollowing
    ? [slug, ...current.filter((s) => s !== slug)]
    : current.filter((s) => s !== slug);

  const nextFollowedAt = { ...storeState.brandFollowedAt };
  if (nextFollowing) {
    // Record follow start time so existing historical articles never flood as unread notifications;
    // notifications build progressively only as new articles roll in from now on.
    nextFollowedAt[slug] = nowIso;
  } else {
    delete nextFollowedAt[slug];
  }

  // Start new followers cleanly at 0 unread notifications (watermark = NOW).
  const hadNoSeenAt = !storeState.lastAlertsSeenAt;
  let seenAt = storeState.lastAlertsSeenAt;
  if (nextFollowing && !seenAt) {
    seenAt = nowIso;
    writeLocalAlertsSeenAt(seenAt);
  }

  writeLocalFollowedBrands(optimistic);
  writeLocalBrandFollowedAt(nextFollowedAt);
  setStoreState({
    followedBrands: optimistic,
    brandFollowedAt: nextFollowedAt,
    lastAlertsSeenAt: seenAt,
  });

  const session = readGoogleSession();
  if (!session) {
    return { following: nextFollowing, signedIn: false };
  }

  try {
    const res = await fetch(`${API_BASE}/me/brands`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.idToken}`,
      },
      body: JSON.stringify({
        action: nextFollowing ? "follow" : "unfollow",
        brandSlug: slug,
      }),
    });
    if (res.status === 401) {
      clearGoogleSession();
      return { following: nextFollowing, signedIn: false };
    }
    const data = await res.json().catch(() => null);
    if (data?.ok && Array.isArray(data.followedBrands)) {
      writeLocalFollowedBrands(data.followedBrands);
      setStoreState({ followedBrands: data.followedBrands, syncedWithAccount: true });
      if (nextFollowing && hadNoSeenAt) {
        void markAlertsSeen();
      }
      return { following: Boolean(data.following), signedIn: true };
    }
    if (data?.capped) {
      writeLocalFollowedBrands(current);
      setStoreState({ followedBrands: current });
      return { following: false, capped: true, signedIn: true };
    }
  } catch {
    // Keep optimistic update locally if offline
  }

  return { following: nextFollowing, signedIn: true };
}

export async function markAlertsSeen(): Promise<void> {
  ensurePersonalizationListeners();
  const nowIso = new Date().toISOString();
  writeLocalAlertsSeenAt(nowIso);
  setStoreState({ lastAlertsSeenAt: nowIso });

  const session = readGoogleSession();
  if (!session) return;

  try {
    await fetch(`${API_BASE}/me/alerts-seen`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.idToken}`,
      },
      body: JSON.stringify({ seenAt: nowIso }),
    });
  } catch {
    // Ignore offline error
  }
}

export async function clearAllPersonalization(): Promise<void> {
  ensurePersonalizationListeners();
  writeLocalFollowedBrands([]);
  writeLocalBrandFollowedAt({});
  writeLocalAlertsSeenAt(null);
  setStoreState({ followedBrands: [], brandFollowedAt: {}, lastAlertsSeenAt: null });

  const session = readGoogleSession();
  if (!session) return;

  try {
    await fetch(`${API_BASE}/me/preferences`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.idToken}` },
    });
  } catch {
    // Ignore offline error
  }
}

export function usePersonalization(): PersonalizationState {
  const [state, setState] = useState<PersonalizationState>(() => ({
    followedBrands: [],
    brandFollowedAt: {},
    lastAlertsSeenAt: null,
    syncedWithAccount: false,
    hydrated: false,
  }));

  useEffect(() => {
    ensurePersonalizationListeners();
    setState(storeState);

    const onUpdate = () => {
      setState({ ...storeState });
    };
    window.addEventListener(PREFS_CHANGED_EVENT, onUpdate);
    return () => {
      window.removeEventListener(PREFS_CHANGED_EVENT, onUpdate);
    };
  }, []);

  return state;
}

/**
 * Matches a feed item or article against a set of followed brand slugs,
 * including primary brandSlug, crossoverBrandSlugs, and tags (e.g. following Oreo
 * catches Wendy's x Oreo drops!).
 */
export function matchesFollowedBrand(
  item: {
    brandSlug?: string | null;
    crossoverBrandSlugs?: string[] | null;
    tags?: string[] | null;
  },
  followedSet: Set<string>
): boolean {
  if (followedSet.size === 0) return false;
  if (item.brandSlug && followedSet.has(item.brandSlug.toLowerCase())) {
    return true;
  }
  if (Array.isArray(item.crossoverBrandSlugs)) {
    for (const slug of item.crossoverBrandSlugs) {
      if (slug && followedSet.has(slug.toLowerCase())) return true;
    }
  }
  if (Array.isArray(item.tags)) {
    for (const tag of item.tags) {
      if (tag && followedSet.has(tag.toLowerCase())) return true;
    }
  }
  return false;
}

function alertTopicTokens(title: string, brandSlug: string): Set<string> {
  const brandParts = new Set(brandSlug.toLowerCase().split("-"));
  const tokens = new Set<string>();
  for (const raw of title.toLowerCase().split(/[^a-z0-9]+/)) {
    if (!raw || raw.length < 3) continue;
    if (ALERT_STOP_WORDS.has(raw) || brandParts.has(raw)) continue;
    tokens.add(raw.endsWith("s") && raw.length >= 5 ? raw.slice(0, -1) : raw);
  }
  return tokens;
}

/**
 * Builds deduplicated in-site alerts from followed brands over the last 14 days
 * so 5 outlets covering the same brand drop only appear ONCE in the reader's bell drawer.
 */
export function computeFollowedAlerts(
  liveItems: LiveFeedItem[],
  articles: Article[],
  followedBrands: string[],
  lastAlertsSeenAt: string | null,
  brandFollowedAt: Record<string, string> = {},
  referenceNowMs = Date.now()
): BrandAlertItem[] {
  if (followedBrands.length === 0) return [];
  const followedSet = new Set(followedBrands.map(normalizeSlug));
  const cutoffMs = referenceNowMs - 14 * 24 * 60 * 60 * 1000;
  const seenMs = lastAlertsSeenAt ? Date.parse(lastAlertsSeenAt) : NaN;
  // Start with 0 unread notifications when no watermark exists yet;
  // only articles published AFTER the reader followed & last checked count as unread.
  const effectiveSeenMs = Number.isFinite(seenMs) ? seenMs : referenceNowMs;

  const getMatchedBrandFollowStartMs = (slugs: Array<string | null | undefined>): number => {
    let earliest = Infinity;
    for (const raw of slugs) {
      const slug = raw ? normalizeSlug(raw) : "";
      if (!slug || !followedSet.has(slug)) continue;
      const ts = brandFollowedAt[slug] ? Date.parse(brandFollowedAt[slug]) : NaN;
      if (Number.isFinite(ts) && ts < earliest) {
        earliest = ts;
      }
    }
    return Number.isFinite(earliest) ? earliest : 0;
  };

  const combined: Array<
    Omit<BrandAlertItem, "isUnread"> & { ts: number; brandStartMs: number }
  > = [];

  for (const art of articles) {
    if (
      !matchesFollowedBrand(
        {
          brandSlug: art.brandSlug,
          crossoverBrandSlugs: art.crossoverBrandSlugs,
          tags: art.tags,
        },
        followedSet
      )
    ) {
      continue;
    }
    const iso = `${art.publishedAt}T12:00:00.000Z`;
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    combined.push({
      id: art.id,
      title: art.title,
      brand: art.brand,
      brandSlug: art.brandSlug,
      href: `/reviews/${art.slug}`,
      isExternal: false,
      type: art.type,
      publishedAt: iso,
      publishedFormatted: art.publishedDateFormatted,
      image: art.image || null,
      sourceName: "BrandBite Original",
      isOriginal: true,
      ts,
      brandStartMs: getMatchedBrandFollowStartMs([
        art.brandSlug,
        ...(art.crossoverBrandSlugs || []),
        ...(art.tags || []),
      ]),
    });
  }

  for (const item of liveItems) {
    if (
      !matchesFollowedBrand(
        {
          brandSlug: item.brandSlug,
          crossoverBrandSlugs: item.crossoverBrandSlugs,
          tags: item.tags,
        },
        followedSet
      )
    ) {
      continue;
    }
    const ts = Date.parse(item.publishedAt);
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    combined.push({
      id: item.id,
      title: item.title,
      brand: item.brand,
      brandSlug: item.brandSlug,
      href: item.url,
      isExternal: true,
      type: item.type,
      publishedAt: item.publishedAt,
      publishedFormatted: item.publishedFormatted,
      image: item.image || null,
      sourceName: item.sourceName,
      isOriginal: false,
      ts,
      brandStartMs: getMatchedBrandFollowStartMs([
        item.brandSlug,
        ...(item.crossoverBrandSlugs || []),
        ...(item.tags || []),
      ]),
    });
  }

  // Originals win tie-breaks over wire dispatches for the same topic
  combined.sort((a, b) => {
    if (b.ts !== a.ts) return b.ts - a.ts;
    return Number(b.isOriginal) - Number(a.isOriginal);
  });

  // Deduplicate multi-outlet coverage of the same drop within 7 days
  const kept: Array<BrandAlertItem & { _tokens: Set<string>; _ts: number }> = [];
  for (const cand of combined) {
    const tokens = alertTopicTokens(cand.title, cand.brandSlug);
    const isDupe = kept.some((existing) => {
      if (existing.brandSlug !== cand.brandSlug) return false;
      if (Math.abs(existing._ts - cand.ts) > 7 * 24 * 60 * 60 * 1000) return false;
      let shared = 0;
      for (const t of tokens) {
        if (existing._tokens.has(t)) shared++;
      }
      if (shared >= 2) return true;
      const union = new Set([...tokens, ...existing._tokens]).size;
      return shared >= 1 && union > 0 && shared / union >= 0.35;
    });
    if (isDupe) continue;
    const unreadCutoff = Math.max(effectiveSeenMs, cand.brandStartMs);
    kept.push({
      id: cand.id,
      title: cand.title,
      brand: cand.brand,
      brandSlug: cand.brandSlug,
      href: cand.href,
      isExternal: cand.isExternal,
      type: cand.type,
      publishedAt: cand.publishedAt,
      publishedFormatted: cand.publishedFormatted,
      image: cand.image,
      sourceName: cand.sourceName,
      isOriginal: cand.isOriginal,
      isUnread: cand.ts > unreadCutoff,
      _tokens: tokens,
      _ts: cand.ts,
    });
    if (kept.length >= 20) break;
  }

  return kept.map(({ _tokens: _t, _ts: _time, ...alert }) => alert);
}

const POPULAR_BRAND_ORDER: string[] = [
  "ben-and-jerrys",
  "costco",
  "mcdonalds",
  "aldi",
  "trader-joes",
  "dunkin",
  "taco-bell",
  "starbucks",
  "crumbl",
  "chick-fil-a",
  "wendys",
  "dominos",
  "burger-king",
  "chipotle",
  "reeses",
  "popeyes",
  "krispy-kreme",
  "dutch-bros",
  "jenis-ice-cream",
  "salt-and-straw",
  "van-leeuwen",
  "oreo",
  "doritos",
  "dairy-queen",
  "shake-shack",
  "culvers",
  "in-n-out",
  "raising-canes",
  "wingstop",
  "wawa",
  "bucees",
  "sheetz",
  "chilis",
  "ihop",
  "sweetgreen",
  "cava",
  "mountain-dew",
  "dr-pepper",
];

const POPULAR_RANK = new Map(POPULAR_BRAND_ORDER.map((slug, idx) => [slug, idx]));

/**
 * Recommend unfollowed brands tailored to the segments a reader already follows
 * (e.g., following Ben & Jerry's surfaces Jeni's, Salt & Straw, Crumbl, Dairy Queen;
 * following Taco Bell surfaces Chipotle, McDonald's, Wendy's, Chick-fil-A).
 */
export function getSuggestedBrands(
  followedBrands: string[],
  limit = 6
): BrandInfo[] {
  const followedSet = new Set(followedBrands.map(normalizeSlug).filter(Boolean));
  const brandBySlug = new Map(BRANDS.map((b) => [b.slug.toLowerCase(), b]));

  const segmentWeight = new Map<string, number>();
  for (const slug of followedSet) {
    const info = brandBySlug.get(slug);
    if (!info) continue;
    segmentWeight.set(info.segment, (segmentWeight.get(info.segment) || 0) + 1);
  }

  const scored = BRANDS.filter((b) => !followedSet.has(b.slug.toLowerCase())).map(
    (b) => {
      const segScore = segmentWeight.get(b.segment) || 0;
      const popIdx = POPULAR_RANK.get(b.slug.toLowerCase());
      const popScore = popIdx !== undefined ? 40 - popIdx : 0;
      // Strongly prefer peer brands in the reader's followed segments, tie-breaking by popularity
      const score = segScore * 50 + popScore;
      return { brand: b, score };
    }
  );

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.brand.name.localeCompare(b.brand.name);
  });

  return scored.slice(0, limit).map((entry) => entry.brand);
}

