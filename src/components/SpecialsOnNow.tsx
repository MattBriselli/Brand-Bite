"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Flame,
  CheckCircle2,
  Bookmark,
  MessageSquare,
  ExternalLink,
  ArrowRight,
  Clock,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Star,
  TrendingUp,
} from "lucide-react";
import { WEEKLY_SPECIALS, type RotationCadence, type WeeklySpecial } from "@/data/weekly-specials";
import { formatUpdatedFreshnessLabel } from "@/lib/timeliness";
import { ArticleComments } from "@/components/ArticleComments";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandCardBanner } from "@/components/BrandCardBanner";
import { CopyableTitle } from "@/components/CopyableTitle";
import { FlavorStarRater } from "@/components/FlavorStarRater";
import { FlavorDropAlertInline } from "@/components/FlavorDropAlertInline";
import { showCopyToast } from "@/components/CopyToastHost";
import {
  DietaryMatchBadges,
  DietaryPreferencesPicker,
} from "@/components/DietaryFilterBar";
import { FilteredEndPrompt } from "@/components/FilteredEndPrompt";
import { usePersonalization } from "@/lib/personalization";
import {
  getMatchingUserDietaryPrefs,
  getTextDietaryTags,
  useDietaryPreferences,
} from "@/lib/dietary-preferences";
import {
  fetchCommunityRatings,
  makeFlavorKey,
  makeRatingKey,
  toggleWatchFlavor,
  useRatings,
  useWatchlist,
  type CommunityRatingAggregate,
} from "@/lib/taste-profile";
import { fetchCommentCounts } from "@/lib/upvotes";
import { useCardSwipe } from "@/lib/useCardSwipe";
import { isTopmostDialog, lockBodyScroll } from "@/lib/modal-layer";
import {
  AUTH_CHANGED_EVENT,
  type GoogleUserSession,
  readGoogleSession,
} from "@/lib/google-auth";

const REACTIONS_API_URL = "https://api.eatbrandbite.com/reactions";
const VOTES_STORAGE_KEY = "brandbite:special-votes";
const CLIENT_ID_STORAGE_KEY = "brandbite:client-id";

interface ReactionCount {
  tried: number;
  want: number;
}

interface UserVotes {
  [itemId: string]: {
    tried?: boolean;
    want?: boolean;
  };
}

function getOrCreateClientId(): string {
  try {
    let cid = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!cid) {
      cid = `bb-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, cid);
    }
    return cid;
  } catch {
    return "bb-anon";
  }
}

export interface SpecialBrandDispatch {
  title: string;
  url: string;
}

interface SpecialsOnNowProps {
  compact?: boolean;
  latestByBrand?: Record<string, SpecialBrandDispatch>;
  lastSyncedAt?: string;
}

const SPECIALS_CADENCE_STORAGE_KEY = "brandbite:specials-cadence";
const SPECIALS_SORT_STORAGE_KEY = "brandbite:specials-sort";

export function SpecialsOnNow({
  compact = false,
  latestByBrand,
  lastSyncedAt,
}: SpecialsOnNowProps) {
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const [onlyMyDietary, setOnlyMyDietary] = useState(false);
  const [cadenceFilter, setCadenceFilter] = useState<"All" | RotationCadence>("All");
  const [sortBy, setSortBy] = useState<"for-you" | "trending" | "expiring">("trending");
  const [hasCustomSort, setHasCustomSort] = useState(false);
  const [cadenceHydrated, setCadenceHydrated] = useState(false);

  const applyUserSort = (next: "for-you" | "trending" | "expiring") => {
    setSortBy(next);
    setHasCustomSort(true);
  };

  useEffect(() => {
    try {
      if (!compact) {
        const saved = localStorage.getItem(SPECIALS_CADENCE_STORAGE_KEY);
        if (
          saved === "All" ||
          saved === "Weekly Drop" ||
          saved === "Monthly Drop" ||
          saved === "Seasonal"
        ) {
          setCadenceFilter(saved);
        }
      }
      const rawSort = localStorage.getItem(SPECIALS_SORT_STORAGE_KEY);
      if (rawSort) {
        const parsed = JSON.parse(rawSort) as Partial<{
          sortBy: "for-you" | "trending" | "expiring";
          hasCustomSort: boolean;
        }>;
        if (
          parsed.hasCustomSort &&
          (parsed.sortBy === "for-you" ||
            parsed.sortBy === "trending" ||
            parsed.sortBy === "expiring")
        ) {
          setSortBy(parsed.sortBy);
          setHasCustomSort(true);
        }
      }
    } catch {
      // Ignore storage errors
    }
    setCadenceHydrated(true);
  }, [compact]);

  useEffect(() => {
    if (!cadenceHydrated) return;
    try {
      if (!compact) {
        localStorage.setItem(SPECIALS_CADENCE_STORAGE_KEY, cadenceFilter);
      }
      localStorage.setItem(
        SPECIALS_SORT_STORAGE_KEY,
        JSON.stringify({ sortBy, hasCustomSort })
      );
    } catch {
      // Ignore storage errors
    }
  }, [compact, cadenceHydrated, cadenceFilter, sortBy, hasCustomSort]);
  const [counts, setCounts] = useState<Record<string, ReactionCount>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [userVotes, setUserVotes] = useState<UserVotes>({});
  const [googleUser, setGoogleUser] = useState<GoogleUserSession | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [openCommentId, setOpenCommentId] = useState<string | null>(null);
  const [renderedModalSpecial, setRenderedModalSpecial] = useState<WeeklySpecial | null>(null);
  const [modalSpecialsSnapshot, setModalSpecialsSnapshot] = useState<WeeklySpecial[] | null>(
    null
  );
  const [modalVisible, setModalVisible] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const modalScrollRef = useRef<HTMLDivElement | null>(null);
  const latestVisibleSpecialsRef = useRef<WeeklySpecial[]>([]);

  const [nowMs, setNowMs] = useState<number>(() => {
    const parsed = lastSyncedAt ? Date.parse(lastSyncedAt) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  });

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  // Auto-hide expired dated specials AND unverified Weekly Drops (>14 days stale) so nothing stale ever shows
  const activeSpecials = useMemo(() => {
    const WEEKLY_RENDER_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
    return WEEKLY_SPECIALS.filter((s) => {
      if (s.expiresAt) {
        const exp = Date.parse(s.expiresAt);
        if (Number.isFinite(exp) && nowMs > 0 && exp < nowMs) return false;
      }
      if (s.cadence === "Weekly Drop" && s.verifiedAt && nowMs > 0) {
        const ver = Date.parse(s.verifiedAt);
        if (Number.isFinite(ver) && nowMs - ver > WEEKLY_RENDER_MAX_AGE_MS) return false;
      }
      return true;
    });
  }, [nowMs]);

  // Precomputed fresh (< 7 day) live dispatch per rotating brand (passed from server or HomeFeed)
  const latestFreshByBrand = useMemo(() => {
    const map = new Map<string, SpecialBrandDispatch>();
    if (latestByBrand) {
      for (const [slug, item] of Object.entries(latestByBrand)) {
        map.set(slug, item);
      }
    }
    return map;
  }, [latestByBrand]);

  const { followedBrands, hydrated: personalizationHydrated } = usePersonalization();
  const { ratings } = useRatings();
  const { watchlist, watchlistList } = useWatchlist();
  const [communityRatings, setCommunityRatings] = useState<
    Record<string, CommunityRatingAggregate>
  >({});
  const followedSet = useMemo(() => new Set(followedBrands), [followedBrands]);

  useEffect(() => {
    if (!cadenceHydrated || !personalizationHydrated) return;
    if (followedBrands.length === 0) {
      if (sortBy === "for-you") setSortBy("trending");
      return;
    }
    if (!hasCustomSort && followedBrands.length > 0 && sortBy !== "for-you") {
      setSortBy("for-you");
    }
  }, [
    cadenceHydrated,
    personalizationHydrated,
    followedBrands.length,
    hasCustomSort,
    sortBy,
  ]);

  useEffect(() => {
    let active = true;
    const ids = activeSpecials.map((s) => s.id);
    if (ids.length === 0) return;
    fetchCommunityRatings(ids).then(({ aggregates }) => {
      if (active && aggregates) {
        setCommunityRatings(aggregates);
      }
    });
    return () => {
      active = false;
    };
  }, [activeSpecials]);

  const getSpecialDietaryTags = (s: WeeklySpecial) =>
    getTextDietaryTags(`${s.headline} ${s.summary} ${(s.flavors || []).join(" ")}`);

  const dietarySpecialMatchCount = useMemo(() => {
    if (!dietaryHydrated || dietaryPrefs.length === 0) return 0;
    return activeSpecials.filter(
      (s) => getMatchingUserDietaryPrefs(getSpecialDietaryTags(s), dietaryPrefs).length > 0
    ).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpecials, dietaryHydrated, dietaryPrefs]);

  const visibleSpecials = useMemo(() => {
    const reactionScore = (s: WeeklySpecial) => {
      const c = counts[s.id];
      return (c?.tried || 0) * 1.4 + (c?.want || 0);
    };
    const ordered = [...activeSpecials].sort((a, b) => {
      if (sortBy === "for-you" && followedSet.size > 0) {
        const aFol = followedSet.has(a.brandSlug.toLowerCase()) ? 1 : 0;
        const bFol = followedSet.has(b.brandSlug.toLowerCase()) ? 1 : 0;
        if (bFol !== aFol) return bFol - aFol;
        const diff = reactionScore(b) - reactionScore(a);
        if (Math.abs(diff) > 0.01) return diff;
        return 0;
      }
      if (sortBy === "expiring") {
        const aExp = a.expiresAt ? Date.parse(a.expiresAt) : Number.MAX_SAFE_INTEGER;
        const bExp = b.expiresAt ? Date.parse(b.expiresAt) : Number.MAX_SAFE_INTEGER;
        if (aExp !== bExp) return aExp - bExp;
        return 0;
      }
      // Trending: live community reactions first, keeping curated order on tie
      const diff = reactionScore(b) - reactionScore(a);
      if (Math.abs(diff) > 0.01) return diff;
      return 0;
    });
    let base = compact ? ordered.slice(0, 4) : ordered;
    if (!compact && cadenceFilter !== "All") {
      base = base.filter((s) => s.cadence === cadenceFilter);
    }
    if (!compact && onlyMyDietary && dietaryPrefs.length > 0) {
      base = base.filter(
        (s) => getMatchingUserDietaryPrefs(getSpecialDietaryTags(s), dietaryPrefs).length > 0
      );
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact, cadenceFilter, onlyMyDietary, dietaryPrefs, activeSpecials, followedSet, sortBy, counts]);

  latestVisibleSpecialsRef.current = visibleSpecials;

  const modalSpecials =
    modalSpecialsSnapshot && modalSpecialsSnapshot.length > 0
      ? modalSpecialsSnapshot
      : visibleSpecials;

  const activeModalIdx = renderedModalSpecial
    ? modalSpecials.findIndex((s) => s.id === renderedModalSpecial.id)
    : -1;
  const modalHasPrev = activeModalIdx > 0;
  const modalHasNext =
    activeModalIdx >= 0 && activeModalIdx < modalSpecials.length - 1;
  const {
    swipeHandlers: specialSwipeHandlers,
    dragOffsetX: specialDragOffsetX,
    dragOffsetY: specialDragOffsetY,
    isDragging: specialIsDragging,
    swipeDirection: specialSwipeDir,
    swipeProgress: specialSwipeProgress,
    swipeReady: specialSwipeReady,
    isPullingToDismiss: specialPullingDismiss,
    dismissProgress: specialDismissProgress,
    dismissReady: specialDismissReady,
  } = useCardSwipe({
    hasPrev: modalHasPrev,
    hasNext: modalHasNext,
    onPrev: modalHasPrev
      ? () => setOpenCommentId(modalSpecials[activeModalIdx - 1].id)
      : undefined,
    onNext: modalHasNext
      ? () => setOpenCommentId(modalSpecials[activeModalIdx + 1].id)
      : undefined,
    onDismiss: () => setOpenCommentId(null),
    scrollRef: modalScrollRef,
  });

  // Smoothly animate floating special card modal in & out, lock scroll, and handle Escape + ArrowLeft/ArrowRight
  // Keyed on openCommentId (NOT visibleSpecials) so Follow/Unfollow never resets scroll mid-read
  useEffect(() => {
    const active = openCommentId
      ? WEEKLY_SPECIALS.find((s) => s.id === openCommentId) || null
      : null;

    if (active) {
      let activePool = modalSpecialsSnapshot;
      if (!activePool || !activePool.some((s) => s.id === active.id)) {
        const currentVisible = latestVisibleSpecialsRef.current;
        activePool = currentVisible.some((s) => s.id === active.id)
          ? currentVisible
          : [active, ...currentVisible];
        setModalSpecialsSnapshot(activePool);
      }

      setRenderedModalSpecial(active);
      if (modalScrollRef.current) {
        modalScrollRef.current.scrollTop = 0;
      }
      // Keep the underlying page gently scrolled to the active special card only if it is offscreen
      const underlyingCard = cardRefs.current[active.id];
      if (underlyingCard) {
        const rect = underlyingCard.getBoundingClientRect();
        if (rect.top < 72 || rect.bottom > window.innerHeight - 16) {
          underlyingCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }
      // Preload adjacent Prev/Next special photos for instant switching
      const poolForNav = activePool;
      const idx = poolForNav.findIndex((s) => s.id === active.id);
      if (idx >= 0) {
        const neighbors = [poolForNav[idx - 1]?.image, poolForNav[idx + 1]?.image];
        for (const src of neighbors) {
          if (typeof src === "string" && (src.startsWith("http") || src.startsWith("/"))) {
            const img = new window.Image();
            img.src = src;
          }
        }
      }
      const raf = window.requestAnimationFrame(() => setModalVisible(true));
      const releaseScrollLock = lockBodyScroll();
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.defaultPrevented) return;
        if (!isTopmostDialog(modalRootRef.current)) {
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          setOpenCommentId(null);
          return;
        }
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const navIdx = poolForNav.findIndex((s) => s.id === openCommentId);
        if (navIdx < 0) return;
        if (e.key === "ArrowLeft" && navIdx > 0) {
          e.preventDefault();
          setOpenCommentId(poolForNav[navIdx - 1].id);
        } else if (e.key === "ArrowRight" && navIdx < poolForNav.length - 1) {
          e.preventDefault();
          setOpenCommentId(poolForNav[navIdx + 1].id);
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => {
        window.cancelAnimationFrame(raf);
        releaseScrollLock();
        window.removeEventListener("keydown", onKeyDown);
      };
    }

    setModalVisible(false);
    const timer = window.setTimeout(() => {
      setRenderedModalSpecial(null);
      setModalSpecialsSnapshot(null);
    }, 200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCommentId]);

  // Restore user's local vote toggles, auth session, & refresh real clock for expiration guard
  useEffect(() => {
    setNowMs(Date.now());
    setGoogleUser(readGoogleSession());
    setAuthHydrated(true);
    try {
      const raw = localStorage.getItem(VOTES_STORAGE_KEY);
      if (raw) {
        setUserVotes(JSON.parse(raw) as UserVotes);
      }
    } catch {
      // Ignore storage errors
    }

    const onAuthChanged = () => {
      setGoogleUser(readGoogleSession());
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, []);

  // Fetch live reaction counts AND user's active votes from Cloudflare D1
  useEffect(() => {
    if (!authHydrated) return;
    const ids = WEEKLY_SPECIALS.map((s) => s.id).join(",");
    const clientId = getOrCreateClientId();
    let active = true;
    const headers: Record<string, string> = { Accept: "application/json" };
    if (googleUser?.idToken) {
      headers.Authorization = `Bearer ${googleUser.idToken}`;
    }
    fetch(
      `${REACTIONS_API_URL}?ids=${encodeURIComponent(ids)}&clientId=${encodeURIComponent(clientId)}`,
      { headers, cache: "no-store" }
    )
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data?.ok) return;
        if (data.counts) {
          setCounts(data.counts);
        }
        if (data.userVotes && typeof data.userVotes === "object") {
          const serverVotes = data.userVotes as UserVotes;
          setUserVotes(serverVotes);
          try {
            localStorage.setItem(VOTES_STORAGE_KEY, JSON.stringify(serverVotes));
          } catch {
            // Ignore storage errors
          }
        }
      })
      .catch(() => {
        // Silent fallback
      });
    fetchCommentCounts("special-").then((cMap) => {
      if (active) setCommentCounts(cMap);
    });
    const onCommentChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ articleSlug?: string; delta?: number }>).detail;
      if (!detail?.articleSlug || !detail.delta) return;
      const slugKey = detail.articleSlug.toLowerCase();
      if (!slugKey.startsWith("special-")) return;
      setCommentCounts((prev) => ({
        ...prev,
        [slugKey]: Math.max(0, (prev[slugKey] || 0) + Number(detail.delta || 0)),
      }));
    };
    window.addEventListener("brandbite:comment-changed", onCommentChanged);
    return () => {
      active = false;
      window.removeEventListener("brandbite:comment-changed", onCommentChanged);
    };
  }, [authHydrated, googleUser?.idToken]);

  const toggleReaction = async (itemId: string, reactionType: "tried" | "want") => {
    const currentlyActive = Boolean(userVotes[itemId]?.[reactionType]);
    const action = currentlyActive ? "remove" : "add";

    // Also mirror "Want to Try" into the user's cross-device Flavor Watchlist
    if (reactionType === "want") {
      const targetSpecial = WEEKLY_SPECIALS.find((s) => s.id === itemId);
      if (targetSpecial) {
        const watchKey = makeRatingKey("specials", targetSpecial.id);
        const alreadyWatched = Boolean(watchlist[watchKey]);
        if ((action === "add" && !alreadyWatched) || (action === "remove" && alreadyWatched)) {
          const res = toggleWatchFlavor({
            catalogId: "specials",
            flavorSlug: targetSpecial.id,
            name: `${targetSpecial.brand}: ${targetSpecial.headline}`,
            brand: targetSpecial.brand,
            brandSlug: targetSpecial.brandSlug,
            status: "new-drop",
            windowLabel: targetSpecial.windowLabel,
            tags: targetSpecial.flavors || [],
          });
          if (res.watching) {
            showCopyToast(`Saved ${targetSpecial.brand} special to your Watchlist!`);
          }
        }
      }
    }

    // Optimistic UI update
    const nextVotes: UserVotes = {
      ...userVotes,
      [itemId]: {
        ...(userVotes[itemId] || {}),
        [reactionType]: !currentlyActive,
      },
    };
    setUserVotes(nextVotes);
    try {
      localStorage.setItem(VOTES_STORAGE_KEY, JSON.stringify(nextVotes));
    } catch {
      // Ignore storage errors
    }

    setCounts((prev) => {
      const cur = prev[itemId] || { tried: 0, want: 0 };
      const delta = action === "add" ? 1 : -1;
      return {
        ...prev,
        [itemId]: {
          ...cur,
          [reactionType]: Math.max(0, cur[reactionType] + delta),
        },
      };
    });

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (googleUser?.idToken) {
        headers.Authorization = `Bearer ${googleUser.idToken}`;
      }
      const res = await fetch(REACTIONS_API_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({
          itemId,
          reactionType,
          action,
          clientId: getOrCreateClientId(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && data.counts) {
        setCounts((prev) => ({
          ...prev,
          [itemId]: data.counts,
        }));
      }
    } catch {
      // Keep optimistic state if offline
    }
  };

  return (
    <section
      id="specials-on-now"
      aria-labelledby="specials-on-now-heading"
      className={
        compact
          ? "scroll-mt-24 rounded-3xl border theme-band p-4 sm:p-6 shadow-xs space-y-4"
          : "scroll-mt-24 space-y-4"
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent-brand)] flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            Glanceable Menu Radar
          </p>
          <CopyableTitle
            as={compact ? "h2" : "h1"}
            id="specials-on-now-heading"
            anchor={compact ? "specials-on-now" : undefined}
            href={compact ? undefined : "/specials"}
            className={
              compact
                ? "text-xl sm:text-2xl font-black text-[var(--text-primary)] mt-0.5"
                : "hero-headline font-black text-[var(--text-primary)] mt-1"
            }
          >
            Specials On Now
          </CopyableTitle>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
            Weekly cookie drops, rotating bagel schmears &amp; seasonal scoops — tap what you&apos;ve tried or want to hunt down.
          </p>
        </div>

        {compact ? (
          <Link
            href="/specials"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            All {activeSpecials.length} Rotating Specials
            <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
          </Link>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex flex-wrap rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
              role="group"
              aria-label="Sort rotating specials"
            >
              {cadenceHydrated && followedSet.size > 0 && (
                <button
                  type="button"
                  aria-pressed={sortBy === "for-you"}
                  onClick={() => applyUserSort("for-you")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    sortBy === "for-you"
                      ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Star
                    className={`w-3 h-3 ${sortBy === "for-you" ? "fill-current" : ""}`}
                    aria-hidden="true"
                  />
                  For You
                </button>
              )}
              <button
                type="button"
                aria-pressed={sortBy === "trending"}
                onClick={() => applyUserSort("trending")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  sortBy === "trending"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <TrendingUp className="w-3 h-3" aria-hidden="true" />
                Trending
              </button>
              <button
                type="button"
                aria-pressed={sortBy === "expiring"}
                onClick={() => applyUserSort("expiring")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  sortBy === "expiring"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Clock className="w-3 h-3" aria-hidden="true" />
                Ending Soon
              </button>
            </div>

            <div
              className="inline-flex flex-wrap rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
              role="group"
              aria-label="Filter rotating specials by cadence"
            >
              {(["All", "Weekly Drop", "Monthly Drop", "Seasonal"] as const).map((opt) => {
                const active = cadenceFilter === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCadenceFilter(opt)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            <DietaryPreferencesPicker
              variant="inline"
              filterActive={onlyMyDietary}
              onFilterActiveChange={setOnlyMyDietary}
              matchCount={dietarySpecialMatchCount}
            />
          </div>
        )}
      </div>

      {!compact && watchlistList.length > 0 && (
        <FlavorDropAlertInline watchedItems={watchlistList} />
      )}

      {visibleSpecials.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-2.5">
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            No rotating specials match your active filter right now.
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Reset filters to see all {activeSpecials.length} live rotating drops, or browse our Menu Trackers for oat-milk, vegan &amp; gluten-free picks.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setCadenceFilter("All");
                setOnlyMyDietary(false);
              }}
              className="inline-flex items-center rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer"
            >
              Show All Specials ({activeSpecials.length})
            </button>
            <Link
              href="/trackers"
              className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors"
            >
              Browse Menu Trackers →
            </Link>
          </div>
        </div>
      ) : (
      <div
        className={
          compact
            ? "flex items-start sm:items-stretch sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 pb-1 sm:pb-0"
            : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        }
      >
        {visibleSpecials.map((special) => {
          const itemCounts = counts[special.id] || { tried: 0, want: 0 };
          const triedActive = Boolean(userVotes[special.id]?.tried);
          const wantActive = Boolean(userVotes[special.id]?.want);
          const isCommentsOpen = openCommentId === special.id;
          const specialCommentCount = commentCounts[`special-${special.id}`.toLowerCase()] || 0;
          const ratedCount = Object.values(ratings).filter(
            (r) => r.itemId === special.id.toLowerCase()
          ).length;

          return (
            <article
              key={special.id}
              data-special-card={special.id}
              ref={(el) => {
                cardRefs.current[special.id] = el;
              }}
              onClick={(e) => {
                const target = e.target as HTMLElement | null;
                if (
                  target?.closest(
                    'a, button, input, textarea, [data-stop-card-toggle="true"]'
                  )
                ) {
                  return;
                }
                if (typeof window !== "undefined" && window.getSelection()?.toString()) {
                  return;
                }
                setOpenCommentId(isCommentsOpen ? null : special.id);
              }}
              className={`${
                compact
                  ? "w-[82vw] max-w-[300px] sm:w-auto sm:max-w-none shrink-0 snap-start"
                  : ""
              } rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)]/60 bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3.5 shadow-xs scroll-mt-24 transition-colors cursor-pointer`}
            >
              <div className="space-y-2.5">
                {special.image && !brokenImages.has(special.id) ? (
                  <div
                    className={`-mx-4 -mt-4 mb-1 overflow-hidden rounded-t-2xl bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] ${
                      compact ? "h-28" : "h-36"
                    }`}
                  >
                    <img
                      src={special.image}
                      alt={`${special.brand} — ${special.headline}`}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenImages((prev) => {
                          const next = new Set(prev);
                          next.add(special.id);
                          return next;
                        })
                      }
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                    />
                  </div>
                ) : (
                  <div className="-mx-4 -mt-4 mb-1 overflow-hidden rounded-t-2xl border-b border-[var(--border-subtle)]">
                    <BrandCardBanner
                      brandSlug={special.brandSlug}
                      brandName={special.brand}
                      category={special.cadence}
                      compact
                    />
                  </div>
                )}

                <div className="flex items-center gap-3 text-[11px] font-bold">
                  <Link
                    href={`/brands/${special.brandSlug}`}
                    aria-label={`${special.brand} brand page`}
                    className="shrink-0 group"
                  >
                    <BrandLogo
                      slug={special.brandSlug}
                      name={special.brand}
                      accentColor={special.accentColor}
                      size="xl"
                      className="shadow-sm ring-1 ring-black/5 group-hover:scale-105 transition-transform"
                    />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/brands/${special.brandSlug}`}
                        className="inline-block max-w-full truncate rounded-md px-2 py-0.5 text-white hover:opacity-90 transition-opacity"
                        style={{ backgroundColor: special.accentColor }}
                      >
                        {special.brand}
                      </Link>
                      {followedSet.has(special.brandSlug.toLowerCase()) && (
                        <span className="rounded-md bg-[var(--accent-brand)]/12 px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-brand)] whitespace-nowrap">
                          ★ Following
                        </span>
                      )}
                      {dietaryHydrated && dietaryPrefs.length > 0 && (
                        <DietaryMatchBadges
                          tags={getSpecialDietaryTags(special)}
                          userPrefs={dietaryPrefs}
                          onlyWhenUserMatches
                          maxBadges={2}
                        />
                      )}
                    </div>
                    <p className="text-[var(--text-secondary)] leading-tight">
                      {special.windowLabel}
                    </p>
                  </div>
                </div>

                <CopyableTitle
                  as="h3"
                  id={special.id}
                  href={`/specials#${special.id}`}
                  className="text-base font-extrabold text-[var(--text-primary)] leading-snug scroll-mt-24"
                >
                  {special.headline}
                </CopyableTitle>

                {special.goneByLabel && (
                  <p className="inline-flex items-start gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--text-primary)] leading-snug">
                    <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{special.goneByLabel}</span>
                  </p>
                )}

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {special.summary}
                </p>

                {special.flavors && special.flavors.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {special.flavors.map((flavor) => (
                      <span
                        key={flavor}
                        className="rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)]"
                      >
                        {flavor}
                      </span>
                    ))}
                  </div>
                )}

                {special.promoCode && (
                  <p className="text-[11px] font-bold text-[var(--text-primary)]">
                    Code:{" "}
                    <code className="rounded border border-[var(--accent-brand)]/40 bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[var(--accent-brand)]">
                      {special.promoCode}
                    </code>
                  </p>
                )}

                {latestFreshByBrand.get(special.brandSlug) && (
                  <a
                    href={latestFreshByBrand.get(special.brandSlug)!.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-brand)] transition-colors line-clamp-2"
                  >
                    <span className="font-extrabold text-[var(--accent-brand)]">Latest: </span>
                    {latestFreshByBrand.get(special.brandSlug)!.title}
                  </a>
                )}

                <p className="text-[10px] font-semibold text-[var(--text-secondary)]">
                  {formatUpdatedFreshnessLabel(special.verifiedAt, nowMs || Date.now(), lastSyncedAt)}
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={triedActive}
                    onClick={() => toggleReaction(special.id, "tried")}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      triedActive
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/30"
                        : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>I Tried It</span>
                    {itemCounts.tried > 0 && (
                      <span className="opacity-85">({itemCounts.tried})</span>
                    )}
                  </button>

                  <button
                    type="button"
                    aria-pressed={wantActive}
                    onClick={() => toggleReaction(special.id, "want")}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      wantActive
                        ? "border-red-600 bg-red-600 text-white shadow-xs ring-2 ring-red-500/30"
                        : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <Bookmark
                      className="w-3.5 h-3.5 shrink-0"
                      fill={wantActive ? "currentColor" : "none"}
                      aria-hidden="true"
                    />
                    <span>Want to Try</span>
                    {itemCounts.want > 0 && (
                      <span className="opacity-85">({itemCounts.want})</span>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      aria-expanded={isCommentsOpen}
                      onClick={() =>
                        setOpenCommentId(isCommentsOpen ? null : special.id)
                      }
                      className="inline-flex items-center gap-1 font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          ratedCount > 0 ? "fill-amber-400 text-amber-400" : ""
                        }`}
                        aria-hidden="true"
                      />
                      {ratedCount > 0 ? `${ratedCount} rated` : "Rate"}
                    </button>
                    <button
                      type="button"
                      aria-expanded={isCommentsOpen}
                      onClick={() =>
                        setOpenCommentId(isCommentsOpen ? null : special.id)
                      }
                      className="inline-flex items-center gap-1 font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      {specialCommentCount > 0 ? specialCommentCount : "Discuss"}
                    </button>
                  </div>

                  <a
                    href={special.menuUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    {special.linkKind === "menu" ? "Live Menu" : "Visit Site"}
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {(cadenceFilter !== "All" || onlyMyDietary) && (
        <FilteredEndPrompt
          shownCount={visibleSpecials.length}
          totalCount={activeSpecials.length}
          itemNoun="rotating specials"
          onReset={() => {
            setCadenceFilter("All");
            setOnlyMyDietary(false);
          }}
        />
      )}

      {/* Smooth Floating Special Card Modal over blurred page background */}
      {renderedModalSpecial && typeof document !== "undefined" && (() => {
        const special = renderedModalSpecial;
        const itemCounts = counts[special.id] || { tried: 0, want: 0 };
        const triedActive = Boolean(userVotes[special.id]?.tried);
        const wantActive = Boolean(userVotes[special.id]?.want);
        const freshDispatch = latestFreshByBrand.get(special.brandSlug);

        return createPortal(
          <div
            ref={modalRootRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`special-modal-${special.id}`}
            className={`fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-6 transition-opacity duration-200 ease-out ${
              modalVisible ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpenCommentId(null);
            }}
          >
            {specialSwipeDir && (
              <div
                aria-hidden="true"
                style={{ opacity: Math.min(1, 0.3 + specialSwipeProgress * 0.7) }}
                className={`pointer-events-none fixed top-1/2 -translate-y-1/2 z-[70] flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wide shadow-lg border transition-all duration-150 ${
                  specialSwipeDir === "prev" ? "left-3" : "right-3"
                } ${
                  specialSwipeReady && (specialSwipeDir === "prev" ? modalHasPrev : modalHasNext)
                    ? "bg-[var(--accent-brand)] text-white border-[var(--accent-brand)] scale-105"
                    : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-strong)] scale-95"
                }`}
              >
                {specialSwipeDir === "prev" ? (
                  <>
                    <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>{modalHasPrev ? "Prev" : "First"}</span>
                  </>
                ) : (
                  <>
                    <span>{modalHasNext ? "Next" : "Last"}</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  </>
                )}
              </div>
            )}

            {specialPullingDismiss && (
              <div
                aria-hidden="true"
                style={{ opacity: Math.min(1, 0.3 + specialDismissProgress * 0.7) }}
                className={`pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wide shadow-lg border transition-all duration-150 ${
                  specialDismissReady
                    ? "bg-[var(--accent-brand)] text-white border-[var(--accent-brand)] scale-105"
                    : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-strong)] scale-95"
                }`}
              >
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                <span>Close</span>
              </div>
            )}

            <div
              className="w-full flex items-end sm:items-center justify-center md:gap-4 lg:gap-6"
              onClick={(e) => {
                if (e.target === e.currentTarget) setOpenCommentId(null);
              }}
            >
              {/* Desktop Left Floating Prev Button (generous 80x176px hit zone) */}
              {modalSpecials.length >= 2 && (
                <button
                  type="button"
                  disabled={!modalHasPrev}
                  onClick={() =>
                    modalHasPrev && setOpenCommentId(modalSpecials[activeModalIdx - 1].id)
                  }
                  aria-label="Previous special"
                  title="Previous special (←)"
                  className={`group hidden md:flex items-center justify-center w-20 h-44 -mx-3 shrink-0 rounded-2xl focus:outline-none transition-all duration-200 ${
                    modalHasPrev
                      ? "cursor-pointer"
                      : "opacity-25 cursor-default pointer-events-none"
                  } ${modalVisible ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-2"}`}
                >
                  <span
                    className={`flex items-center justify-center w-12 h-12 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl transition-all duration-150 ${
                      modalHasPrev
                        ? "text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] group-hover:border-[var(--accent-brand)]/60 group-hover:scale-110 group-active:scale-95"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <ChevronLeft className="w-6 h-6" aria-hidden="true" />
                  </span>
                </button>
              )}

            <div
              {...specialSwipeHandlers}
              style={
                specialDragOffsetX !== 0
                  ? {
                      transform: `translateX(${specialDragOffsetX}px) rotate(${(specialDragOffsetX * 0.018).toFixed(2)}deg)`,
                      opacity: Math.max(0.88, 1 - specialSwipeProgress * 0.11),
                    }
                  : specialDragOffsetY > 0
                  ? {
                      transform: `translateY(${specialDragOffsetY}px) scale(${(1 - specialDismissProgress * 0.03).toFixed(3)})`,
                      opacity: Math.max(0.82, 1 - specialDismissProgress * 0.16),
                    }
                  : undefined
              }
              className={`relative flex flex-col w-full sm:max-w-xl max-h-[88dvh] sm:max-h-[84dvh] overflow-hidden rounded-t-3xl sm:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_24px_70px_-15px_rgba(0,0,0,0.45)] ${
                specialIsDragging
                  ? "transition-none"
                  : "transition-all duration-200 ease-out"
              } ${
                modalVisible
                  ? "opacity-100 scale-100 translate-y-0"
                  : "opacity-0 scale-95 translate-y-3"
              }`}
            >
              {/* Fixed header + mobile bottom-sheet grab handle */}
              <div className="shrink-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
                  <span className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
                </div>
                <div className="flex items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-6 pt-2 pb-3 sm:py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogo
                    slug={special.brandSlug}
                    name={special.brand}
                    accentColor={special.accentColor}
                    size="lg"
                    className="shadow-sm"
                  />
                  <div className="min-w-0">
                    <span
                      className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                      style={{ backgroundColor: special.accentColor }}
                    >
                      {special.brand}
                    </span>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                      {special.cadence} • {special.windowLabel}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(() => {
                    const idx = modalSpecials.findIndex((s) => s.id === special.id);
                    const hasPrev = idx > 0;
                    const hasNext = idx >= 0 && idx < modalSpecials.length - 1;
                    if (idx < 0 || modalSpecials.length < 2) return null;
                    return (
                      <>
                        <div className="inline-flex md:hidden items-center h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-0.5">
                          <button
                            type="button"
                            disabled={!hasPrev}
                            onClick={() => hasPrev && setOpenCommentId(modalSpecials[idx - 1].id)}
                            aria-label="Previous special"
                            title="Previous special (←)"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <span className="px-1 text-[11px] font-bold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                            {idx + 1} / {modalSpecials.length}
                          </span>
                          <button
                            type="button"
                            disabled={!hasNext}
                            onClick={() => hasNext && setOpenCommentId(modalSpecials[idx + 1].id)}
                            aria-label="Next special"
                            title="Next special (→)"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                        <span className="hidden md:inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                          {idx + 1} / {modalSpecials.length}
                        </span>
                      </>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setOpenCommentId(null)}
                    aria-label="Close special card"
                    className="inline-flex items-center justify-center w-9 h-9 sm:w-auto sm:h-auto sm:p-2 shrink-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                </div>
              </div>

              {/* Scrollable Body */}
              <div
                ref={modalScrollRef}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y no-scrollbar sm:[scrollbar-width:thin] p-4 sm:p-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] space-y-4"
              >
                {special.image && !brokenImages.has(special.id) && (
                  <div className="w-full max-h-64 sm:max-h-72 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                    <img
                      key={special.id}
                      src={special.image}
                      alt={`${special.brand} — ${special.headline}`}
                      onError={() =>
                        setBrokenImages((prev) => new Set(prev).add(special.id))
                      }
                      className="w-full h-full max-h-64 sm:max-h-72 object-cover"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <h2
                    id={`special-modal-${special.id}`}
                    className="text-xl font-black text-[var(--text-primary)] leading-snug"
                  >
                    {special.headline}
                  </h2>

                  {special.goneByLabel && (
                    <p className="inline-flex items-start gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-extrabold text-[var(--text-primary)] leading-snug">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{special.goneByLabel}</span>
                    </p>
                  )}

                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {special.summary}
                  </p>

                  {special.flavors && special.flavors.length > 0 ? (
                    <div className="space-y-2 pt-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                        Rate Individual Flavors (Saves to My Ratings)
                      </p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {special.flavors.map((flavor) => {
                          const fKey = makeFlavorKey(flavor);
                          const aggKey = makeRatingKey(special.id, fKey);
                          return (
                            <FlavorStarRater
                              key={flavor}
                              compact
                              itemId={special.id}
                              flavorKey={fKey}
                              label={flavor}
                              brand={special.brand}
                              brandSlug={special.brandSlug}
                              category={special.cadence}
                              community={communityRatings[aggKey] || null}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="pt-1.5">
                      <FlavorStarRater
                        compact
                        itemId={special.id}
                        flavorKey="overall"
                        label={special.headline}
                        brand={special.brand}
                        brandSlug={special.brandSlug}
                        category={special.cadence}
                        community={
                          communityRatings[makeRatingKey(special.id, "overall")] || null
                        }
                      />
                    </div>
                  )}

                  {special.promoCode && (
                    <div className="pt-1">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--accent-brand)]/60 bg-[var(--bg-muted-card)] px-3 py-1 text-xs font-bold text-[var(--accent-brand)]">
                        Promo Code:
                        <code className="font-mono font-extrabold text-[var(--text-primary)]">
                          {special.promoCode}
                        </code>
                      </span>
                    </div>
                  )}

                  {freshDispatch && (
                    <a
                      href={freshDispatch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent-brand)] transition-colors"
                    >
                      <span className="text-[10px] uppercase tracking-wider text-[var(--accent-brand)] block">
                        Latest Coverage
                      </span>
                      {freshDispatch.title}
                    </a>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    aria-pressed={triedActive}
                    onClick={() => toggleReaction(special.id, "tried")}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      triedActive
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                        : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>I Tried It</span>
                    {itemCounts.tried > 0 && <span>({itemCounts.tried})</span>}
                  </button>

                  <button
                    type="button"
                    aria-pressed={wantActive}
                    onClick={() => toggleReaction(special.id, "want")}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      wantActive
                        ? "border-red-600 bg-red-600 text-white shadow-xs"
                        : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <Bookmark
                      className="w-3.5 h-3.5 shrink-0"
                      fill={wantActive ? "currentColor" : "none"}
                      aria-hidden="true"
                    />
                    <span>Want to Try</span>
                    {itemCounts.want > 0 && <span>({itemCounts.want})</span>}
                  </button>

                  <a
                    href={special.menuUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] hover:opacity-90 px-3.5 py-2 text-xs font-bold transition-opacity ml-auto"
                  >
                    {special.linkKind === "menu" ? "Live Menu" : "Visit Site"}
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                {/* Embedded Discussion */}
                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  <ArticleComments articleSlug={`special-${special.id}`} compact />
                </div>
              </div>

              {/* Soft bottom scroll fade anchored cleanly to the card shell */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[var(--bg-surface)] via-[var(--bg-surface)]/75 to-transparent"
              />
            </div>

              {/* Desktop Right Floating Next Button (generous 80x176px hit zone) */}
              {modalSpecials.length >= 2 && (
                <button
                  type="button"
                  disabled={!modalHasNext}
                  onClick={() =>
                    modalHasNext && setOpenCommentId(modalSpecials[activeModalIdx + 1].id)
                  }
                  aria-label="Next special"
                  title="Next special (→)"
                  className={`group hidden md:flex items-center justify-center w-20 h-44 -mx-3 shrink-0 rounded-2xl focus:outline-none transition-all duration-200 ${
                    modalHasNext
                      ? "cursor-pointer"
                      : "opacity-25 cursor-default pointer-events-none"
                  } ${modalVisible ? "opacity-100 translate-x-0" : "opacity-0 translate-x-2"}`}
                >
                  <span
                    className={`flex items-center justify-center w-12 h-12 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl transition-all duration-150 ${
                      modalHasNext
                        ? "text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] group-hover:border-[var(--accent-brand)]/60 group-hover:scale-110 group-active:scale-95"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <ChevronRight className="w-6 h-6" aria-hidden="true" />
                  </span>
                </button>
              )}
            </div>
          </div>,
          document.body
        );
      })()}
    </section>
  );
}
