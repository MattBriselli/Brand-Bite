"use client";

import { useEffect, useState } from "react";
import {
  AUTH_CHANGED_EVENT,
  clearGoogleSession,
  readGoogleSession,
  type GoogleUserSession,
} from "@/lib/google-auth";
import {
  getEndingSoonInfo,
  isStaleForPromotion,
  type PromotableItemLike,
} from "@/lib/timeliness";
import {
  detectDietaryHeadsUp,
  getMatchingUserDietaryPrefs,
  getTextDietaryTags,
  type DietaryFilterId,
} from "@/lib/dietary-preferences";

const API_BASE = "https://api.eatbrandbite.com";
const RATINGS_STORAGE_KEY = "brandbite:item-ratings-v1";
const TASTE_SIGNALS_STORAGE_KEY = "brandbite:taste-signals-v1";
const HUB_LAYOUT_STORAGE_KEY = "brandbite:hub-layout-v1";
const WATCHLIST_STORAGE_KEY = "brandbite:flavor-watchlist-v1";
const VISIT_STATE_STORAGE_KEY = "brandbite:visit-state-v1";
const DROP_ALERT_EMAIL_KEY = "brandbite:drop-alert-email-saved";
const CLIENT_ID_STORAGE_KEY = "brandbite:client-id";

export const RATINGS_CHANGED_EVENT = "brandbite:ratings-changed";
export const TASTE_CHANGED_EVENT = "brandbite:taste-changed";
export const HUB_LAYOUT_CHANGED_EVENT = "brandbite:hub-layout-changed";
export const WATCHLIST_CHANGED_EVENT = "brandbite:watchlist-changed";
export const DROP_ALERT_EMAIL_CHANGED_EVENT = "brandbite:drop-alert-email-changed";

export interface UserFlavorRating {
  key: string; // `${itemId}::${flavorKey}`
  itemId: string;
  flavorKey: string; // "overall" or normalized flavor slug
  label: string; // e.g. "Biscoff Lava Cookie" or article title
  brand: string;
  brandSlug: string;
  rating: number; // 1..5
  note?: string;
  category?: string;
  updatedAt: string;
}

export interface CommunityRatingAggregate {
  avg: number;
  count: number;
}

export interface CollaborativeRec {
  itemId: string;
  brandSlug?: string;
  score: number; // similarity-weighted predicted rating / boost
  similarRaters: number;
}

export interface TasteSignalsState {
  brandAffinity: Record<string, number>;
  categoryAffinity: Record<string, number>;
  tagAffinity: Record<string, number>;
  recentViewedIds: string[];
  totalInteractions: number;
  updatedAt: string | null;
}

export interface HubLayoutPrefs {
  showRecommended: boolean;
  showSpecials: boolean;
  showPolls: boolean;
  showTrending: boolean;
}

export const DEFAULT_HUB_LAYOUT: HubLayoutPrefs = {
  showRecommended: true,
  showSpecials: true,
  showPolls: true,
  showTrending: true,
};

const FLAVOR_TAG_PATTERNS: { tag: string; re: RegExp }[] = [
  { tag: "chocolate", re: /\b(?:chocolate|fudge|brownie|cocoa|mocha|oreo|nutella)\b/i },
  { tag: "peanut-butter", re: /\b(?:peanut\s*butter|reese'?s|nutter\s*butter)\b/i },
  { tag: "cookie", re: /\b(?:cookie|crumbl|insomnia|dough|biscoff|shortbread|snickerdoodle)\b/i },
  { tag: "ice-cream", re: /\b(?:ice\s*cream|pint|gelato|sorbet|custard|sundae|mcflurry|blizzard|frosty|milkshake|shake)\b/i },
  { tag: "dairy-free", re: /\b(?:oat\s*milk|dairy[- ]free|plant[- ]based|non[- ]dairy|vegan|almond\s*milk)\b/i },
  { tag: "coffee", re: /\b(?:coffee|latte|espresso|cold\s*brew|cold\s*foam|matcha|chai|frappuccino|macchiato)\b/i },
  { tag: "spicy", re: /\b(?:spicy|hot\s*honey|jalape[nñ]o|habanero|buffalo|flamin|nashville|ghost\s*pepper|sriracha|takis)\b/i },
  { tag: "chicken", re: /\b(?:chicken|nugget|tender|wing|crispy\s*chicken|popeyes|chick-fil-a|raising\s*cane)\b/i },
  { tag: "burger", re: /\b(?:burger|whopper|big\s*mac|cheeseburger|smashburger|patty\s*melt|slider)\b/i },
  { tag: "pizza", re: /\b(?:pizza|pepperoni|stuffed\s*crust|calzone|breadsticks|domino|little\s*caesars)\b/i },
  { tag: "taco", re: /\b(?:taco|burrito|quesadilla|nacho|chalupa|crunchwrap|chipotle|guac)\b/i },
  { tag: "breakfast", re: /\b(?:breakfast|bagel|schmear|donut|doughnut|pancake|waffle|croissant|muffin|egg|bacon|sausage)\b/i },
  { tag: "grocery", re: /\b(?:costco|aldi|trader\s*joe|target|walmart|sam'?s\s*club|grocery|aisle|pouch|cereal|chips|snack)\b/i },
  { tag: "seasonal", re: /\b(?:holiday|christmas|peppermint|gingerbread|eggnog|pumpkin|winter|cinnamon|caramel|maple)\b/i },
  { tag: "deal", re: /\b(?:deal|free|bogo|%\s*off|promo|code|discount|value\s*meal|\$\d)\b/i },
];

export function extractFlavorTags(text = ""): string[] {
  const tags: string[] = [];
  for (const { tag, re } of FLAVOR_TAG_PATTERNS) {
    if (re.test(text)) tags.push(tag);
  }
  return tags;
}

export function makeFlavorKey(flavorLabel = "overall"): string {
  const clean = String(flavorLabel || "overall")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return clean || "overall";
}

export function makeRatingKey(itemId: string, flavorKey = "overall"): string {
  return `${String(itemId || "").trim().toLowerCase()}::${makeFlavorKey(flavorKey)}`;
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

// ---------------------------------------------------------------------------
// 1. Local & D1-Synced Flavor / Drop Ratings
// ---------------------------------------------------------------------------

export function readLocalRatings(): Record<string, UserFlavorRating> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, UserFlavorRating>;
  } catch {
    return {};
  }
}

function writeLocalRatings(map: Record<string, UserFlavorRating>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(RATINGS_CHANGED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveFlavorRating(params: {
  itemId: string;
  flavorKey?: string;
  label: string;
  brand: string;
  brandSlug: string;
  rating: number;
  note?: string;
  category?: string;
}): Promise<UserFlavorRating> {
  const clamped = Math.max(1, Math.min(5, Math.round(params.rating)));
  const normItemId = String(params.itemId || "").trim().toLowerCase();
  const normFlavorKey = makeFlavorKey(params.flavorKey || "overall");
  const key = makeRatingKey(normItemId, normFlavorKey);
  const cleanNote = params.note ? params.note.trim().slice(0, 200) : undefined;

  const entry: UserFlavorRating = {
    key,
    itemId: normItemId,
    flavorKey: normFlavorKey,
    label: params.label.trim().slice(0, 140),
    brand: params.brand.trim().slice(0, 80),
    brandSlug: params.brandSlug.trim().toLowerCase().slice(0, 64),
    rating: clamped,
    ...(cleanNote ? { note: cleanNote } : {}),
    ...(params.category ? { category: params.category } : {}),
    updatedAt: new Date().toISOString(),
  };

  const current = readLocalRatings();
  current[key] = entry;
  writeLocalRatings(current);

  // Feed high/low ratings straight into the local taste profile
  const delta = clamped >= 4 ? (clamped === 5 ? 6 : 3.5) : clamped <= 2 ? -3 : 1;
  recordTasteSignal({
    itemId: normItemId,
    brandSlug: entry.brandSlug,
    category: entry.category,
    text: `${entry.brand} ${entry.label}`,
    weight: delta,
  });

  // Best-effort sync to Cloudflare D1 so community averages, collaborative recs & cross-device ratings learn
  if (typeof window !== "undefined") {
    const session = readGoogleSession();
    fetch(`${API_BASE}/ratings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(session?.idToken ? { Authorization: `Bearer ${session.idToken}` } : {}),
      },
      body: JSON.stringify({
        itemId: normItemId,
        flavorKey: normFlavorKey,
        brandSlug: entry.brandSlug,
        label: entry.label,
        brand: entry.brand,
        category: entry.category || "",
        rating: clamped,
        note: cleanNote || "",
        clientId: getClientId(),
        ...(session?.idToken ? { idToken: session.idToken } : {}),
      }),
      keepalive: true,
    }).catch(() => {
      // Local rating is already saved
    });
  }

  return entry;
}

export function removeFlavorRating(key: string): void {
  const current = readLocalRatings();
  const target = current[key];
  if (!target) return;
  delete current[key];
  writeLocalRatings(current);

  if (typeof window !== "undefined") {
    const session = readGoogleSession();
    fetch(`${API_BASE}/ratings`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        ...(session?.idToken ? { Authorization: `Bearer ${session.idToken}` } : {}),
      },
      body: JSON.stringify({
        itemId: target.itemId,
        flavorKey: target.flavorKey,
        clientId: getClientId(),
        ...(session?.idToken ? { idToken: session.idToken } : {}),
      }),
      keepalive: true,
    }).catch(() => {
      // Ignore network errors
    });
  }
}

export async function fetchCommunityRatings(itemIds: string[]): Promise<{
  aggregates: Record<string, CommunityRatingAggregate>;
  recommendations: CollaborativeRec[];
}> {
  if (typeof window === "undefined") {
    return { aggregates: {}, recommendations: [] };
  }
  try {
    const params = new URLSearchParams();
    if (itemIds.length > 0) {
      params.set("itemIds", itemIds.slice(0, 60).join(","));
    }
    const clientId = getClientId();
    if (clientId) params.set("clientId", clientId);
    const session = readGoogleSession();
    const res = await fetch(`${API_BASE}/ratings?${params.toString()}`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(session?.idToken ? { Authorization: `Bearer ${session.idToken}` } : {}),
      },
    });
    if (!res.ok) return { aggregates: {}, recommendations: [] };
    const data = await res.json();
    if (!data?.ok) return { aggregates: {}, recommendations: [] };
    return {
      aggregates: (data.aggregates as Record<string, CommunityRatingAggregate>) || {},
      recommendations: Array.isArray(data.recommendations)
        ? (data.recommendations as CollaborativeRec[])
        : [],
    };
  } catch {
    return { aggregates: {}, recommendations: [] };
  }
}

let ratingsSyncedPseudoId: string | null = null;
let ratingsSyncInFlight: Promise<void> | null = null;
let ratingsAuthListenerBound = false;

async function syncRatingsForSession(session: GoogleUserSession | null): Promise<void> {
  if (typeof window === "undefined") return;

  if (!session) {
    if (ratingsSyncedPseudoId !== null) {
      ratingsSyncedPseudoId = null;
      writeLocalRatings({});
    }
    return;
  }

  if (ratingsSyncedPseudoId === session.pseudoId) return;
  if (ratingsSyncInFlight) return ratingsSyncInFlight;

  ratingsSyncInFlight = (async () => {
    try {
      const localItems = Object.values(readLocalRatings());
      const res =
        localItems.length > 0
          ? await fetch(`${API_BASE}/me/ratings`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.idToken}`,
              },
              body: JSON.stringify({ action: "merge", items: localItems }),
            })
          : await fetch(`${API_BASE}/me/ratings`, {
              method: "GET",
              headers: {
                Accept: "application/json",
                Authorization: `Bearer ${session.idToken}`,
              },
            });

      if (res.status === 401) {
        clearGoogleSession();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.ok || !Array.isArray(data.items)) return;

      const mergedMap: Record<string, UserFlavorRating> = {};
      const existingKeys = new Set(Object.keys(readLocalRatings()));
      for (const item of data.items as UserFlavorRating[]) {
        if (item && item.key && item.itemId) {
          mergedMap[item.key] = item;
          // Hydrate local taste signals for ratings synced from another device
          if (!existingKeys.has(item.key)) {
            const delta =
              item.rating >= 4 ? (item.rating === 5 ? 5 : 3) : item.rating <= 2 ? -2.5 : 1;
            recordTasteSignal({
              itemId: item.itemId,
              brandSlug: item.brandSlug,
              category: item.category,
              text: `${item.brand} ${item.label}`,
              weight: delta,
            });
          }
        }
      }

      ratingsSyncedPseudoId = session.pseudoId;
      writeLocalRatings(mergedMap);
    } catch {
      // Keep local ratings intact offline
    } finally {
      ratingsSyncInFlight = null;
    }
  })();

  return ratingsSyncInFlight;
}

function ensureRatingsAuthListener(): void {
  if (typeof window === "undefined" || ratingsAuthListenerBound) return;
  ratingsAuthListenerBound = true;
  window.addEventListener(AUTH_CHANGED_EVENT, (e: Event) => {
    const detail = (e as CustomEvent<GoogleUserSession | null>).detail;
    void syncRatingsForSession(detail ?? readGoogleSession());
  });
}

export function useRatings(): {
  ratings: Record<string, UserFlavorRating>;
  ratingsList: UserFlavorRating[];
  hydrated: boolean;
} {
  const [ratings, setRatings] = useState<Record<string, UserFlavorRating>>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    ensureRatingsAuthListener();
    const sync = () => {
      setRatings(readLocalRatings());
      setHydrated(true);
    };
    sync();
    void syncRatingsForSession(readGoogleSession());
    const onStorage = (e: StorageEvent) => {
      if (e.key === RATINGS_STORAGE_KEY) sync();
    };
    window.addEventListener(RATINGS_CHANGED_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(RATINGS_CHANGED_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const ratingsList = Object.values(ratings).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  return { ratings, ratingsList, hydrated };
}

// ---------------------------------------------------------------------------
// 2. Anonymous Viewing-Habit Taste Profile (Casual Visitor Engine)
// ---------------------------------------------------------------------------

const EMPTY_TASTE: TasteSignalsState = {
  brandAffinity: {},
  categoryAffinity: {},
  tagAffinity: {},
  recentViewedIds: [],
  totalInteractions: 0,
  updatedAt: null,
};

export function readTasteSignals(): TasteSignalsState {
  if (typeof window === "undefined") return EMPTY_TASTE;
  try {
    const raw = localStorage.getItem(TASTE_SIGNALS_STORAGE_KEY);
    if (!raw) return EMPTY_TASTE;
    const parsed = JSON.parse(raw) as Partial<TasteSignalsState>;
    return {
      brandAffinity:
        parsed.brandAffinity && typeof parsed.brandAffinity === "object"
          ? parsed.brandAffinity
          : {},
      categoryAffinity:
        parsed.categoryAffinity && typeof parsed.categoryAffinity === "object"
          ? parsed.categoryAffinity
          : {},
      tagAffinity:
        parsed.tagAffinity && typeof parsed.tagAffinity === "object"
          ? parsed.tagAffinity
          : {},
      recentViewedIds: Array.isArray(parsed.recentViewedIds)
        ? parsed.recentViewedIds.slice(0, 60)
        : [],
      totalInteractions: Number(parsed.totalInteractions) || 0,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    };
  } catch {
    return EMPTY_TASTE;
  }
}

export function recordTasteSignal(params: {
  itemId?: string;
  brandSlug?: string;
  category?: string;
  text?: string;
  weight?: number;
}): void {
  if (typeof window === "undefined") return;
  const weight = Number.isFinite(params.weight) ? Number(params.weight) : 1.5;
  const state = readTasteSignals();

  const bump = (map: Record<string, number>, key: string | undefined, delta: number) => {
    if (!key || key === "industry-wire") return;
    const k = key.trim().toLowerCase();
    if (!k) return;
    const next = Math.max(-12, Math.min(40, (map[k] || 0) + delta));
    map[k] = Math.round(next * 10) / 10;
  };

  bump(state.brandAffinity, params.brandSlug, weight * 1.4);
  bump(state.categoryAffinity, params.category, weight);

  const tags = extractFlavorTags(params.text || "");
  for (const tag of tags) {
    bump(state.tagAffinity, tag, weight * 0.9);
  }

  if (params.itemId) {
    const id = params.itemId.trim().toLowerCase();
    state.recentViewedIds = [id, ...state.recentViewedIds.filter((x) => x !== id)].slice(0, 50);
  }
  state.totalInteractions += 1;
  state.updatedAt = new Date().toISOString();

  try {
    localStorage.setItem(TASTE_SIGNALS_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(TASTE_CHANGED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function useTasteSignals(): { signals: TasteSignalsState; hydrated: boolean } {
  const [signals, setSignals] = useState<TasteSignalsState>(EMPTY_TASTE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const sync = () => {
      setSignals(readTasteSignals());
      setHydrated(true);
    };
    sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === TASTE_SIGNALS_STORAGE_KEY) sync();
    };
    window.addEventListener(TASTE_CHANGED_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(TASTE_CHANGED_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return { signals, hydrated };
}

export interface RecommendableItem {
  id: string;
  title: string;
  brand: string;
  brandSlug: string;
  category: string;
  type: string;
  kind: "editorial" | "wire" | "sighting";
  publishedAt: string;
  image?: string | null;
  excerpt?: string;
  isCrossover?: boolean;
  crossoverBrandSlugs?: string[];
  subtitle?: string | null;
  ltoEndDate?: string | null;
  quickFacts?: PromotableItemLike["quickFacts"];
  editorialArticle?: PromotableItemLike["editorialArticle"];
}

/**
 * Hybrid recommendation engine (Freshness Is King):
 * - Works on Visit #1 for casual visitors via anonymous viewing habits + flavor-tag similarity
 * - Incorporates the reader's 1–5 star ratings + followed brands
 * - Seamlessly blends D1 collaborative similarity boosts when community ratings exist
 * - Strictly excludes expired deals and passed single-day events (>24h past event day)
 */
export function pickRecommendedItems<T extends RecommendableItem>(params: {
  items: T[];
  signals: TasteSignalsState;
  ratings: Record<string, UserFlavorRating>;
  followedSlugs: Set<string>;
  collaborativeRecs?: CollaborativeRec[];
  dietaryPrefs?: DietaryFilterId[];
  brokenImageIds?: Set<string>;
  nowMs?: number;
  limit?: number;
}): { item: T; reason: string; score: number }[] {
  const {
    items,
    signals,
    ratings,
    followedSlugs,
    collaborativeRecs = [],
    dietaryPrefs = [],
    brokenImageIds,
    nowMs = Date.now(),
    limit = 4,
  } = params;

  const collabByItem = new Map<string, CollaborativeRec>();
  const collabByBrand = new Map<string, CollaborativeRec>();
  for (const rec of collaborativeRecs) {
    if (rec.itemId) collabByItem.set(rec.itemId.toLowerCase(), rec);
    if (rec.brandSlug) {
      const prev = collabByBrand.get(rec.brandSlug.toLowerCase());
      if (!prev || rec.score > prev.score) {
        collabByBrand.set(rec.brandSlug.toLowerCase(), rec);
      }
    }
  }

  const viewedSet = new Set(signals.recentViewedIds.slice(0, 30));
  const ratedItemIds = new Set(Object.values(ratings).map((r) => r.itemId));

  // Derive top positive flavor tags and liked brands from ratings + viewing signals
  const topTags = Object.entries(signals.tagAffinity)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k);

  const scored: { item: T; score: number; reason: string; alreadySeen: boolean }[] = [];

  for (const item of items) {
    if (item.kind === "sighting") continue;
    // Freshness Is King: never recommend expired deals or passed single-day events (>24h past)
    if (isStaleForPromotion(item, nowMs)) continue;

    const idLower = item.id.toLowerCase();
    const slug = (item.brandSlug || "").toLowerCase();
    const cat = (item.category || "").toLowerCase();
    const hasPhoto = Boolean(item.image) && !(brokenImageIds && brokenImageIds.has(item.id));
    const alreadySeen = viewedSet.has(idLower) || ratedItemIds.has(idLower);

    const ts = Date.parse(item.publishedAt);
    const ageHours = Number.isFinite(ts)
      ? Math.max(0, (nowMs - ts) / (1000 * 60 * 60))
      : 999;
    if (ageHours > 240) continue; // Keep recommendations fresh (within ~10 days)

    let score = 0;
    let reason = "Popular right now";

    // 1. Collaborative similarity boost from D1 community raters
    const collabItem = collabByItem.get(idLower);
    const collabBrand = slug ? collabByBrand.get(slug) : undefined;
    if (collabItem && collabItem.score > 0) {
      score += 55 + Math.min(40, collabItem.score * 10);
      reason = "Loved by similar tasters";
    } else if (collabBrand && collabBrand.score > 0) {
      score += 32 + Math.min(24, collabBrand.score * 6);
      reason = "Matches similar tasters";
    }

    // 2. Followed brand match
    const isFollowed =
      followedSlugs.has(slug) ||
      Boolean(item.crossoverBrandSlugs?.some((s) => followedSlugs.has(s.toLowerCase())));
    if (isFollowed) {
      score += 46;
      if (reason === "Popular right now") reason = `Because you follow ${item.brand}`;
    }

    // 3. Viewing-habit & rating brand affinity
    const brandAff = signals.brandAffinity[slug] || 0;
    if (brandAff > 0) {
      score += Math.min(38, brandAff * 4.5);
      if (reason === "Popular right now") reason = `More from ${item.brand}`;
    } else if (brandAff < 0) {
      score += brandAff * 5; // Respect 1–2★ dislikes
    }

    // 4. Category affinity
    const catAff = signals.categoryAffinity[cat] || 0;
    if (catAff > 0) {
      score += Math.min(24, catAff * 2.5);
      if (reason === "Popular right now") reason = `Matches your ${item.category} picks`;
    }

    // 5. Flavor-tag similarity
    const itemText = `${item.title} ${item.subtitle || ""} ${item.excerpt || ""}`;
    const itemTags = extractFlavorTags(itemText);
    let tagMatchPoints = 0;
    let bestTag = "";
    for (const tag of itemTags) {
      const aff = signals.tagAffinity[tag] || 0;
      if (aff > 0) {
        tagMatchPoints += Math.min(10, aff * 1.4);
        if (!bestTag && topTags.includes(tag)) bestTag = tag;
      }
    }
    score += Math.min(30, tagMatchPoints);
    if (bestTag && reason === "Popular right now") {
      const TAG_LABELS: Record<string, string> = {
        chocolate: "chocolate",
        "peanut-butter": "peanut butter",
        cookie: "cookies",
        "ice-cream": "ice cream",
        "dairy-free": "dairy-free picks",
        coffee: "coffee",
        spicy: "spicy drops",
        chicken: "chicken",
        burger: "burgers",
        pizza: "pizza",
        taco: "tacos",
        breakfast: "breakfast",
        grocery: "grocery finds",
        seasonal: "seasonal drops",
        deal: "deals",
      };
      const niceTag = TAG_LABELS[bestTag] || bestTag.replace(/-/g, " ");
      reason = `Because you browse ${niceTag}`;
    }

    // 6. Dietary preference awareness (works locally for logged-out & signed-in readers)
    if (dietaryPrefs.length > 0) {
      const dietTags = getTextDietaryTags(itemText);
      const matchedDiet = getMatchingUserDietaryPrefs(dietTags, dietaryPrefs);
      if (matchedDiet.length > 0) {
        score += 28;
        if (reason === "Popular right now") {
          reason = "Matches your dietary picks";
        }
      } else if (detectDietaryHeadsUp(itemText, dietaryPrefs)) {
        score -= 45;
      }
    }

    // 7. Smooth 48h half-life freshness decay + Ending-Soon (<48h) urgency boost
    if (item.kind === "editorial") score += 26;
    if (hasPhoto) score += 22;
    if (item.isCrossover) score += 10;
    if (item.type === "Deal") score += 8;

    score += 32 * Math.pow(0.5, ageHours / 48);

    const endingSoon = getEndingSoonInfo(item, nowMs);
    if (endingSoon.isEndingSoon) {
      score += 18;
      if (reason === "Popular right now" && endingSoon.label) {
        reason = endingSoon.label;
      }
    }

    if (score > 10) {
      scored.push({ item, score, reason, alreadySeen });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.item.publishedAt.localeCompare(a.item.publishedAt);
  });

  // Hard-suppress already-opened/rated cards in primary passes + enforce brand (max 1) & category (max 2) diversity
  const picked: { item: T; reason: string; score: number }[] = [];
  const pickedIds = new Set<string>();
  const seenBrands = new Set<string>();
  const categoryCounts = new Map<string, number>();

  const hasValidPhoto = (entry: (typeof scored)[number]) =>
    Boolean(entry.item.image) && !(brokenImageIds && brokenImageIds.has(entry.item.id));

  const unreadPhoto = scored.filter((s) => !s.alreadySeen && hasValidPhoto(s));
  const unreadFallback = scored.filter((s) => !s.alreadySeen && !hasValidPhoto(s));
  const seenPhoto = scored.filter((s) => s.alreadySeen && hasValidPhoto(s));
  const seenFallback = scored.filter((s) => s.alreadySeen && !hasValidPhoto(s));

  const fillFrom = (
    pool: typeof scored,
    enforceCategoryCap: boolean
  ) => {
    for (const entry of pool) {
      if (picked.length >= limit) break;
      if (pickedIds.has(entry.item.id)) continue;
      const slug = entry.item.brandSlug;
      if (slug && slug !== "industry-wire" && seenBrands.has(slug)) continue;
      const catKey = (entry.item.category || "").toLowerCase();
      if (enforceCategoryCap && catKey && (categoryCounts.get(catKey) || 0) >= 2) {
        continue;
      }
      pickedIds.add(entry.item.id);
      if (slug) seenBrands.add(slug);
      if (catKey) categoryCounts.set(catKey, (categoryCounts.get(catKey) || 0) + 1);
      picked.push({ item: entry.item, reason: entry.reason, score: entry.score });
    }
  };

  // Pass 1: Unread photo-backed cards with strict brand (1) + category (2) diversity
  fillFrom(unreadPhoto, true);
  // Pass 2: Relax category cap on unread photo-backed cards before using logo-only or seen cards
  if (picked.length < limit) fillFrom(unreadPhoto, false);
  if (picked.length < limit) fillFrom(unreadFallback, true);
  if (picked.length < limit) fillFrom(unreadFallback, false);
  // Final safety fallback only if fewer than `limit` unread items exist
  if (picked.length < limit) fillFrom(seenPhoto, false);
  if (picked.length < limit) fillFrom(seenFallback, false);

  return picked;
}

// ---------------------------------------------------------------------------
// 3. Power-User Personal Brand Hub Layout Preferences
// ---------------------------------------------------------------------------

export function readHubLayout(): HubLayoutPrefs {
  if (typeof window === "undefined") return DEFAULT_HUB_LAYOUT;
  try {
    const raw = localStorage.getItem(HUB_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_HUB_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<HubLayoutPrefs>;
    return {
      showRecommended:
        typeof parsed.showRecommended === "boolean"
          ? parsed.showRecommended
          : DEFAULT_HUB_LAYOUT.showRecommended,
      showSpecials:
        typeof parsed.showSpecials === "boolean"
          ? parsed.showSpecials
          : DEFAULT_HUB_LAYOUT.showSpecials,
      showPolls:
        typeof parsed.showPolls === "boolean"
          ? parsed.showPolls
          : DEFAULT_HUB_LAYOUT.showPolls,
      showTrending:
        typeof parsed.showTrending === "boolean"
          ? parsed.showTrending
          : DEFAULT_HUB_LAYOUT.showTrending,
    };
  } catch {
    return DEFAULT_HUB_LAYOUT;
  }
}

let hubLayoutSyncedPseudoId: string | null = null;
let hubLayoutSyncInFlight: Promise<void> | null = null;
let hubLayoutAuthListenerBound = false;

function pushHubLayoutToServer(layout: HubLayoutPrefs): void {
  if (typeof window === "undefined") return;
  const session = readGoogleSession();
  if (!session?.idToken) return;
  fetch(`${API_BASE}/me/hub-layout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.idToken}`,
    },
    body: JSON.stringify({ layout }),
    keepalive: true,
  }).catch(() => {
    // Keep local layout intact offline
  });
}

async function syncHubLayoutForSession(session: GoogleUserSession | null): Promise<void> {
  if (typeof window === "undefined") return;
  if (!session) {
    hubLayoutSyncedPseudoId = null;
    return;
  }
  if (hubLayoutSyncedPseudoId === session.pseudoId) return;
  if (hubLayoutSyncInFlight) return hubLayoutSyncInFlight;

  hubLayoutSyncInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/me/hub-layout`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${session.idToken}`,
        },
      });
      if (res.status === 401) {
        clearGoogleSession();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.ok) return;

      hubLayoutSyncedPseudoId = session.pseudoId;
      if (data.layout && typeof data.layout === "object") {
        const synced: HubLayoutPrefs = {
          showRecommended: data.layout.showRecommended !== false,
          showSpecials: data.layout.showSpecials !== false,
          showPolls: data.layout.showPolls !== false,
          showTrending: data.layout.showTrending !== false,
        };
        localStorage.setItem(HUB_LAYOUT_STORAGE_KEY, JSON.stringify(synced));
        window.dispatchEvent(new CustomEvent(HUB_LAYOUT_CHANGED_EVENT));
      } else {
        // Seed server with local custom layout if the guest customized before signing in
        const localRaw = localStorage.getItem(HUB_LAYOUT_STORAGE_KEY);
        if (localRaw) {
          pushHubLayoutToServer(readHubLayout());
        }
      }
    } catch {
      // Ignore offline errors
    } finally {
      hubLayoutSyncInFlight = null;
    }
  })();

  return hubLayoutSyncInFlight;
}

function ensureHubLayoutAuthListener(): void {
  if (typeof window === "undefined" || hubLayoutAuthListenerBound) return;
  hubLayoutAuthListenerBound = true;
  window.addEventListener(AUTH_CHANGED_EVENT, (e: Event) => {
    const detail = (e as CustomEvent<GoogleUserSession | null>).detail;
    void syncHubLayoutForSession(detail ?? readGoogleSession());
  });
}

export function updateHubLayout(patch: Partial<HubLayoutPrefs>): HubLayoutPrefs {
  const next: HubLayoutPrefs = { ...readHubLayout(), ...patch };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(HUB_LAYOUT_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(HUB_LAYOUT_CHANGED_EVENT));
    } catch {
      // Ignore storage errors
    }
    pushHubLayoutToServer(next);
  }
  return next;
}

export function resetHubLayout(): HubLayoutPrefs {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(HUB_LAYOUT_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(HUB_LAYOUT_CHANGED_EVENT));
    } catch {
      // Ignore
    }
    pushHubLayoutToServer(DEFAULT_HUB_LAYOUT);
  }
  return DEFAULT_HUB_LAYOUT;
}

export function useHubLayout(): { layout: HubLayoutPrefs; hydrated: boolean } {
  const [layout, setLayout] = useState<HubLayoutPrefs>(DEFAULT_HUB_LAYOUT);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    ensureHubLayoutAuthListener();
    const sync = () => {
      setLayout(readHubLayout());
      setHydrated(true);
    };
    sync();
    void syncHubLayoutForSession(readGoogleSession());
    const onStorage = (e: StorageEvent) => {
      if (e.key === HUB_LAYOUT_STORAGE_KEY) sync();
    };
    window.addEventListener(HUB_LAYOUT_CHANGED_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(HUB_LAYOUT_CHANGED_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return { layout, hydrated };
}

// ---------------------------------------------------------------------------
// 4. Flavor Watchlist (Notify Me / Want to Try) & Drop Alert Email State
// ---------------------------------------------------------------------------

export interface WatchedFlavorItem {
  key: string; // `${catalogId}::${flavorSlug}`
  catalogId: string;
  flavorSlug: string;
  name: string;
  brand: string;
  brandSlug: string;
  statusAtSave: "new-drop" | "upcoming" | "permanent" | "rotating" | "archived";
  windowLabel?: string;
  addedAt: string;
}

export function readWatchlist(): Record<string, WatchedFlavorItem> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, WatchedFlavorItem>;
  } catch {
    return {};
  }
}

function writeWatchlist(map: Record<string, WatchedFlavorItem>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(WATCHLIST_CHANGED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

let watchlistSyncedPseudoId: string | null = null;
let watchlistSyncInFlight: Promise<void> | null = null;
let watchlistAuthListenerBound = false;

function indexWatchlistArray(items: WatchedFlavorItem[]): Record<string, WatchedFlavorItem> {
  const map: Record<string, WatchedFlavorItem> = {};
  for (const item of items) {
    if (item && item.key && item.catalogId && item.flavorSlug) {
      map[item.key] = item;
    }
  }
  return map;
}

async function syncWatchlistForSession(session: GoogleUserSession | null): Promise<void> {
  if (typeof window === "undefined") return;

  if (!session) {
    if (watchlistSyncedPseudoId !== null) {
      watchlistSyncedPseudoId = null;
      writeWatchlist({});
    }
    return;
  }

  if (watchlistSyncedPseudoId === session.pseudoId) {
    return;
  }
  if (watchlistSyncInFlight) return watchlistSyncInFlight;

  watchlistSyncInFlight = (async () => {
    try {
      const localItems = Object.values(readWatchlist());
      const res =
        localItems.length > 0
          ? await fetch(`${API_BASE}/me/watchlist`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.idToken}`,
              },
              body: JSON.stringify({ action: "merge", items: localItems }),
            })
          : await fetch(`${API_BASE}/me/watchlist`, {
              method: "GET",
              headers: {
                Accept: "application/json",
                Authorization: `Bearer ${session.idToken}`,
              },
            });

      if (res.status === 401) {
        clearGoogleSession();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.ok || !Array.isArray(data.items)) return;

      watchlistSyncedPseudoId = session.pseudoId;
      writeWatchlist(indexWatchlistArray(data.items as WatchedFlavorItem[]));
    } catch {
      // Keep local watchlist intact when offline or before Worker deploy
    } finally {
      watchlistSyncInFlight = null;
    }
  })();

  return watchlistSyncInFlight;
}

function ensureWatchlistAuthListener(): void {
  if (typeof window === "undefined" || watchlistAuthListenerBound) return;
  watchlistAuthListenerBound = true;
  window.addEventListener(AUTH_CHANGED_EVENT, (e: Event) => {
    const detail = (e as CustomEvent<GoogleUserSession | null>).detail;
    void syncWatchlistForSession(detail ?? readGoogleSession());
  });
}

export function toggleWatchFlavor(params: {
  catalogId: string;
  flavorSlug: string;
  name: string;
  brand: string;
  brandSlug: string;
  status: "new-drop" | "upcoming" | "permanent" | "rotating" | "archived";
  windowLabel?: string;
  tags?: string[];
}): { watching: boolean; item?: WatchedFlavorItem } {
  const key = makeRatingKey(params.catalogId, params.flavorSlug);
  const current = readWatchlist();
  const session = typeof window !== "undefined" ? readGoogleSession() : null;

  if (current[key]) {
    const removed = current[key];
    delete current[key];
    writeWatchlist(current);
    if (session?.idToken) {
      fetch(`${API_BASE}/me/watchlist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.idToken}`,
        },
        body: JSON.stringify({
          action: "remove",
          catalogId: removed.catalogId,
          flavorSlug: removed.flavorSlug,
        }),
        keepalive: true,
      }).catch(() => {
        // Optimistic local removal already applied
      });
    }
    return { watching: false };
  }

  const entry: WatchedFlavorItem = {
    key,
    catalogId: params.catalogId,
    flavorSlug: params.flavorSlug,
    name: params.name.trim().slice(0, 140),
    brand: params.brand.trim().slice(0, 80),
    brandSlug: params.brandSlug.trim().toLowerCase().slice(0, 64),
    statusAtSave: params.status,
    ...(params.windowLabel ? { windowLabel: params.windowLabel } : {}),
    addedAt: new Date().toISOString(),
  };

  current[key] = entry;
  writeWatchlist(current);

  if (session?.idToken) {
    fetch(`${API_BASE}/me/watchlist`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.idToken}`,
      },
      body: JSON.stringify({ action: "add", item: entry }),
      keepalive: true,
    }).catch(() => {
      // Optimistic local save already applied
    });
  }

  // Feed watched flavors straight into local taste affinity (+4)
  recordTasteSignal({
    itemId: params.catalogId,
    brandSlug: entry.brandSlug,
    text: `${entry.brand} ${entry.name} ${(params.tags || []).join(" ")}`,
    weight: 4,
  });

  return { watching: true, item: entry };
}

export function removeWatchFlavor(key: string): void {
  const current = readWatchlist();
  const target = current[key];
  if (!target) return;
  delete current[key];
  writeWatchlist(current);

  if (typeof window !== "undefined") {
    const session = readGoogleSession();
    if (session?.idToken) {
      fetch(`${API_BASE}/me/watchlist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.idToken}`,
        },
        body: JSON.stringify({
          action: "remove",
          catalogId: target.catalogId,
          flavorSlug: target.flavorSlug,
        }),
        keepalive: true,
      }).catch(() => {
        // Ignore offline errors
      });
    }
  }
}

export function useWatchlist(): {
  watchlist: Record<string, WatchedFlavorItem>;
  watchlistList: WatchedFlavorItem[];
  hydrated: boolean;
} {
  const [watchlist, setWatchlist] = useState<Record<string, WatchedFlavorItem>>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    ensureWatchlistAuthListener();
    const sync = () => {
      setWatchlist(readWatchlist());
      setHydrated(true);
    };
    sync();
    void syncWatchlistForSession(readGoogleSession());
    const onStorage = (e: StorageEvent) => {
      if (e.key === WATCHLIST_STORAGE_KEY) sync();
    };
    window.addEventListener(WATCHLIST_CHANGED_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(WATCHLIST_CHANGED_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const watchlistList = Object.values(watchlist).sort((a, b) =>
    b.addedAt.localeCompare(a.addedAt)
  );
  return { watchlist, watchlistList, hydrated };
}

export function markDropAlertEmailSaved(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DROP_ALERT_EMAIL_KEY, "1");
    window.dispatchEvent(new CustomEvent(DROP_ALERT_EMAIL_CHANGED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function useDropAlertEmailSaved(): { saved: boolean; hydrated: boolean } {
  const [saved, setSaved] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const sync = () => {
      try {
        setSaved(localStorage.getItem(DROP_ALERT_EMAIL_KEY) === "1");
      } catch {
        setSaved(false);
      }
      setHydrated(true);
    };
    sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === DROP_ALERT_EMAIL_KEY) sync();
    };
    window.addEventListener(DROP_ALERT_EMAIL_CHANGED_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(DROP_ALERT_EMAIL_CHANGED_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return { saved, hydrated };
}

// ---------------------------------------------------------------------------
// 5. Returning Visit Pulse ("Since Your Last Visit")
// ---------------------------------------------------------------------------

export interface VisitPulseState {
  visitCount: number;
  lastVisitAt: string | null;
  previousVisitAt: string | null;
  hydrated: boolean;
}

const SESSION_GAP_MS = 30 * 60 * 1000; // 30 minutes separates distinct visits

export function useVisitPulse(): VisitPulseState {
  const [state, setState] = useState<VisitPulseState>({
    visitCount: 1,
    lastVisitAt: null,
    previousVisitAt: null,
    hydrated: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    try {
      const raw = localStorage.getItem(VISIT_STATE_STORAGE_KEY);
      if (!raw) {
        const initial = {
          visitCount: 1,
          lastVisitAt: nowIso,
          previousVisitAt: null as string | null,
        };
        localStorage.setItem(VISIT_STATE_STORAGE_KEY, JSON.stringify(initial));
        setState({ ...initial, hydrated: true });
        return;
      }

      const parsed = JSON.parse(raw) as Partial<{
        visitCount: number;
        lastVisitAt: string | null;
        previousVisitAt: string | null;
      }>;
      const prevCount = Math.max(1, Number(parsed.visitCount) || 1);
      const savedLast = typeof parsed.lastVisitAt === "string" ? parsed.lastVisitAt : null;
      const savedPrev =
        typeof parsed.previousVisitAt === "string" ? parsed.previousVisitAt : null;
      const savedLastMs = savedLast ? Date.parse(savedLast) : NaN;

      if (Number.isFinite(savedLastMs) && nowMs - savedLastMs >= SESSION_GAP_MS) {
        const next = {
          visitCount: prevCount + 1,
          lastVisitAt: nowIso,
          previousVisitAt: savedLast,
        };
        localStorage.setItem(VISIT_STATE_STORAGE_KEY, JSON.stringify(next));
        setState({ ...next, hydrated: true });
      } else {
        setState({
          visitCount: prevCount,
          lastVisitAt: savedLast || nowIso,
          previousVisitAt: savedPrev,
          hydrated: true,
        });
      }
    } catch {
      setState({
        visitCount: 1,
        lastVisitAt: nowIso,
        previousVisitAt: null,
        hydrated: true,
      });
    }
  }, []);

  return state;
}

// ---------------------------------------------------------------------------
// 6. Taste DNA Summary (Friendly Reader-Facing Flavor Profile)
// ---------------------------------------------------------------------------

const FRIENDLY_TASTE_DNA_LABELS: Record<string, string> = {
  chocolate: "Chocolate",
  "peanut-butter": "Peanut Butter",
  cookie: "Cookies",
  "ice-cream": "Ice Cream",
  "dairy-free": "Oat Milk & Dairy-Free",
  coffee: "Coffee & Lattes",
  spicy: "Spicy Drops",
  chicken: "Crispy Chicken",
  burger: "Burgers",
  pizza: "Pizza",
  taco: "Tacos & Tex-Mex",
  breakfast: "Bagels & Breakfast",
  grocery: "Grocery Finds",
  seasonal: "Seasonal Drops",
  deal: "Deals & Codes",
};

export interface TasteDnaSummary {
  topTags: string[];
  ratedCount: number;
  avgRating: number;
}

export function computeTasteDna(
  signals: TasteSignalsState,
  ratingsList: UserFlavorRating[]
): TasteDnaSummary {
  const topTags = Object.entries(signals.tagAffinity)
    .filter(([, score]) => score >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tag]) => FRIENDLY_TASTE_DNA_LABELS[tag] || tag.replace(/-/g, " "));

  const ratedCount = ratingsList.length;
  const avgRating =
    ratedCount > 0
      ? ratingsList.reduce((acc, r) => acc + r.rating, 0) / ratedCount
      : 0;

  return { topTags, ratedCount, avgRating };
}

export interface TasteProfileArchetype {
  emoji: string;
  title: string;
  tagline: string;
}

export interface TasteProfileSummary {
  unlocked: boolean;
  archetype: TasteProfileArchetype;
  topTags: string[];
  topBrands: string[];
  ratedCount: number;
  avgRating: number;
  watchedCount: number;
  followedCount: number;
  shareText: string;
}

export function computeTasteProfile(params: {
  signals: TasteSignalsState;
  ratingsList: UserFlavorRating[];
  watchlistList: WatchedFlavorItem[];
  followedBrandNames?: string[];
  followedBrandSlugs?: string[];
  handle?: string | null;
}): TasteProfileSummary {
  const {
    signals,
    ratingsList,
    watchlistList,
    followedBrandNames = [],
    followedBrandSlugs = [],
    handle,
  } = params;

  const dna = computeTasteDna(signals, ratingsList);
  const totalActions =
    ratingsList.length + watchlistList.length + followedBrandSlugs.length;
  const unlocked = totalActions >= 2;

  // Score brands from 4-5★ ratings, watchlist saves, follows, and viewing affinity
  const brandScore = new Map<string, { name: string; score: number }>();
  const addBrandScore = (slug: string, name: string, pts: number) => {
    const k = slug.trim().toLowerCase();
    if (!k || k === "industry-wire") return;
    const prev = brandScore.get(k);
    brandScore.set(k, {
      name: name || prev?.name || k,
      score: (prev?.score || 0) + pts,
    });
  };

  for (const r of ratingsList) {
    if (r.rating >= 4) {
      addBrandScore(r.brandSlug, r.brand, r.rating === 5 ? 6 : 4);
    }
  }
  for (const w of watchlistList) {
    addBrandScore(w.brandSlug, w.brand, 4);
  }
  followedBrandSlugs.forEach((slug, i) => {
    addBrandScore(slug, followedBrandNames[i] || slug, 5);
  });

  const topBrands = Array.from(brandScore.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((b) => b.name);

  // Pick a playful, earned Taste Archetype
  const slugSet = new Set([
    ...followedBrandSlugs.map((s) => s.toLowerCase()),
    ...ratingsList.map((r) => r.brandSlug.toLowerCase()),
    ...watchlistList.map((w) => w.brandSlug.toLowerCase()),
  ]);
  const tagAff = signals.tagAffinity || {};

  let archetype: TasteProfileArchetype = {
    emoji: "✨",
    title: "Flavor Explorer",
    tagline: "Always first in line for limited drops and seasonal collabs.",
  };

  if ((tagAff["dairy-free"] || 0) >= 3) {
    archetype = {
      emoji: "🌾",
      title: "Oat-Milk Connoisseur",
      tagline: "Tracking the best dairy-free pints, oat-milk lattes & plant-based drops.",
    };
  } else if (
    (tagAff["cookie"] || 0) >= 4 ||
    slugSet.has("crumbl") ||
    slugSet.has("insomnia-cookies") ||
    slugSet.has("levain-bakery")
  ) {
    archetype = {
      emoji: "🍪",
      title: "Pink-Box Chaser",
      tagline: "Lives for weekly cookie rotations, warm bakery drops & vault comebacks.",
    };
  } else if (
    (tagAff["ice-cream"] || 0) >= 4 ||
    slugSet.has("ben-and-jerrys") ||
    slugSet.has("salt-and-straw") ||
    slugSet.has("jenis-ice-cream")
  ) {
    archetype = {
      emoji: "🍨",
      title: "Pint Devotee",
      tagline: "Small-batch scoops, swirl-packed pints & seasonal freezer-aisle finds.",
    };
  } else if ((tagAff["breakfast"] || 0) >= 4 || slugSet.has("popup-bagels")) {
    archetype = {
      emoji: "🥯",
      title: "Schmear Hunter",
      tagline: "Early-morning bagel drops, rotating schmears & breakfast runs.",
    };
  } else if ((tagAff["spicy"] || 0) >= 4 || (tagAff["chicken"] || 0) >= 5) {
    archetype = {
      emoji: "🌶️",
      title: "Heat Seeker",
      tagline: "Chasing hot-honey glazes, crispy chicken drops & spicy menu launches.",
    };
  } else if (
    (tagAff["coffee"] || 0) >= 4 ||
    slugSet.has("starbucks") ||
    slugSet.has("dunkin") ||
    slugSet.has("dutch-bros")
  ) {
    archetype = {
      emoji: "☕",
      title: "Cold-Foam Regular",
      tagline: "First to test every seasonal latte, cold foam & drive-thru drink drop.",
    };
  } else if (
    (tagAff["grocery"] || 0) >= 4 ||
    slugSet.has("trader-joes") ||
    slugSet.has("costco") ||
    slugSet.has("aldi")
  ) {
    archetype = {
      emoji: "🛒",
      title: "Aisle Hunter",
      tagline: "Spotting Trader Joe's sleepers, Costco bakery hits & limited snack pouches.",
    };
  } else if ((tagAff["deal"] || 0) >= 4) {
    archetype = {
      emoji: "🏷️",
      title: "Deal Sniper",
      tagline: "Never pays full price — verified promo codes, BOGOs & app freebies first.",
    };
  }

  const headerLine = handle
    ? `${archetype.emoji} ${handle}'s BrandBite Taste Profile: ${archetype.title}`
    : `${archetype.emoji} My BrandBite Taste Profile: ${archetype.title}`;

  const parts = [headerLine];
  if (dna.topTags.length > 0) {
    parts.push(`Top tastes: ${dna.topTags.join(" · ")}`);
  }
  if (topBrands.length > 0) {
    parts.push(`Favorite brands: ${topBrands.join(", ")}`);
  }
  if (dna.ratedCount > 0) {
    parts.push(
      `${dna.avgRating.toFixed(1)}★ avg across ${dna.ratedCount} ${
        dna.ratedCount === 1 ? "tasting" : "tastings"
      }`
    );
  }
  const shareUrl = handle
    ? `https://eatbrandbite.com/taste?u=${slugifyTasteHandle(handle)}`
    : "https://eatbrandbite.com/taste";
  parts.push(`Compare our Taste Twin score at ${shareUrl}`);

  return {
    unlocked,
    archetype,
    topTags: dna.topTags,
    topBrands,
    ratedCount: dna.ratedCount,
    avgRating: dna.avgRating,
    watchedCount: watchlistList.length,
    followedCount: followedBrandSlugs.length,
    shareText: parts.join("\n"),
  };
}

// ---------------------------------------------------------------------------
// 7. Public Shareable Taste Profiles & Taste Twin Matching
// ---------------------------------------------------------------------------

export function slugifyTasteHandle(handle: string): string {
  return String(handle || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export interface PublicTasteProfile {
  handle: string;
  handleSlug: string;
  avatarSeed: string;
  memberSince?: string;
  followedBrands: string[];
  ratings: UserFlavorRating[];
  watchlist: WatchedFlavorItem[];
  stats: {
    followedCount: number;
    ratedCount: number;
    avgRating: number;
    watchedCount: number;
  };
}

export interface TasteTwinMatch {
  handle: string;
  handleSlug: string;
  avatarSeed: string;
  matchPct: number;
  sharedBrands: string[];
  sharedItems: string[];
  followedCount: number;
  ratedCount: number;
  watchedCount: number;
  topBrands: string[];
}

export function computeTasteTwinOverlap(params: {
  viewerBrands: string[];
  viewerRatings: UserFlavorRating[];
  viewerWatchlist: WatchedFlavorItem[];
  otherProfile: PublicTasteProfile;
}): { matchPct: number; sharedBrands: string[]; sharedItems: string[] } {
  const vBrands = new Set(params.viewerBrands.map((s) => s.toLowerCase()));
  const vLikes = new Set<string>();
  for (const r of params.viewerRatings) {
    if (r.rating >= 4) {
      vLikes.add(r.key.toLowerCase());
      if (r.brandSlug) vBrands.add(r.brandSlug.toLowerCase());
    }
  }
  for (const w of params.viewerWatchlist) {
    vLikes.add(w.key.toLowerCase());
    if (w.brandSlug) vBrands.add(w.brandSlug.toLowerCase());
  }

  const oBrands = new Set(params.otherProfile.followedBrands.map((s) => s.toLowerCase()));
  const oLikes = new Map<string, string>();
  for (const r of params.otherProfile.ratings) {
    if (r.rating >= 4) {
      oLikes.set(r.key.toLowerCase(), r.label);
      if (r.brandSlug) oBrands.add(r.brandSlug.toLowerCase());
    }
  }
  for (const w of params.otherProfile.watchlist) {
    oLikes.set(w.key.toLowerCase(), w.name);
    if (w.brandSlug) oBrands.add(w.brandSlug.toLowerCase());
  }

  const sharedBrands: string[] = [];
  for (const b of oBrands) {
    if (vBrands.has(b)) sharedBrands.push(b);
  }
  const sharedItems: string[] = [];
  for (const [k, label] of oLikes.entries()) {
    if (vLikes.has(k)) sharedItems.push(label);
  }

  if (sharedBrands.length === 0 && sharedItems.length === 0) {
    return { matchPct: 0, sharedBrands: [], sharedItems: [] };
  }

  const brandUnion = new Set([...vBrands, ...oBrands]).size || 1;
  const brandJaccard = sharedBrands.length / brandUnion;
  const raw =
    58 +
    Math.min(26, brandJaccard * 34 + sharedBrands.length * 5) +
    Math.min(15, sharedItems.length * 7);

  return {
    matchPct: Math.min(99, Math.round(raw)),
    sharedBrands: sharedBrands.slice(0, 5),
    sharedItems: sharedItems.slice(0, 4),
  };
}

export async function fetchPublicTasteProfile(
  handleSlug: string
): Promise<PublicTasteProfile | null> {
  if (typeof window === "undefined") return null;
  const clean = slugifyTasteHandle(handleSlug);
  if (!clean) return null;
  try {
    const res = await fetch(`${API_BASE}/profiles?u=${encodeURIComponent(clean)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok || !data.profile) return null;
    return data.profile as PublicTasteProfile;
  } catch {
    return null;
  }
}

export async function fetchTasteTwins(params: {
  followedBrands?: string[];
  ratingsList?: UserFlavorRating[];
  watchlistList?: WatchedFlavorItem[];
  mode?: "twins" | "directory";
}): Promise<{ twins: TasteTwinMatch[]; profiles: TasteTwinMatch[] }> {
  if (typeof window === "undefined") return { twins: [], profiles: [] };
  try {
    const query = new URLSearchParams();
    query.set("mode", params.mode || "twins");

    const brandSet = new Set<string>(
      (params.followedBrands || []).map((s) => s.toLowerCase())
    );
    const likeSet = new Set<string>();
    for (const r of params.ratingsList || []) {
      if (r.rating >= 4) {
        likeSet.add(r.key.toLowerCase());
        if (r.brandSlug) brandSet.add(r.brandSlug.toLowerCase());
      }
    }
    for (const w of params.watchlistList || []) {
      likeSet.add(w.key.toLowerCase());
      if (w.brandSlug) brandSet.add(w.brandSlug.toLowerCase());
    }

    if (brandSet.size > 0) {
      query.set("brands", Array.from(brandSet).slice(0, 30).join(","));
    }
    if (likeSet.size > 0) {
      query.set("likes", Array.from(likeSet).slice(0, 40).join(","));
    }

    const session = readGoogleSession();
    const res = await fetch(`${API_BASE}/profiles?${query.toString()}`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(session?.idToken ? { Authorization: `Bearer ${session.idToken}` } : {}),
      },
    });
    if (!res.ok) return { twins: [], profiles: [] };
    const data = await res.json();
    if (!data?.ok) return { twins: [], profiles: [] };
    return {
      twins: Array.isArray(data.twins) ? (data.twins as TasteTwinMatch[]) : [],
      profiles: Array.isArray(data.profiles) ? (data.profiles as TasteTwinMatch[]) : [],
    };
  } catch {
    return { twins: [], profiles: [] };
  }
}



