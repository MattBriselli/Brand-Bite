"use client";

import React, { useDeferredValue, useMemo, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SearchParamsSync } from "@/components/SearchParamsSync";
import {
  ARTICLES,
  ARTICLE_TYPES,
  BRANDS,
  CATEGORIES,
  Article,
  ArticleType,
} from "@/data/articles";
import { getArticleContentTier } from "@/lib/content-tier";
import { getActiveSeasonalTheme } from "@/config/seasonal-theme";
import { ComingSoonRadar } from "@/components/ComingSoonRadar";
import type {
  LiveFeedItem,
  LiveFeedPayload,
} from "@/data/live-feed-types";
import {
  Search,
  Star,
  Flame,
  Bell,
  X,
  ArrowRight,
  Sparkles,
  SlidersHorizontal,
  Building2,
  Radio,
  ExternalLink,
  Clock,
  Camera,
  ThumbsUp,
  MapPin,
  Send,
  UserCheck,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";
import {
  trackOutboundDispatch,
  trackBrandFilter,
  trackFeedSearch,
  trackFeedFilterSelect,
  trackSocialClick,
} from "@/lib/analytics";
import { recordSearchQuery, recordShareClick } from "@/lib/telemetry";
import { SOCIAL_PROFILES } from "@/data/socials";
import { SponsoredFeedCard } from "@/components/SponsoredFeedCard";
import { SpecialsOnNow } from "@/components/SpecialsOnNow";
import { MenuTrackersStrip } from "@/components/MenuTrackersStrip";
import { InlinePollsSection } from "@/components/InlinePollsSection";
import { CopyableTitle } from "@/components/CopyableTitle";
import { BrandCardBanner } from "@/components/BrandCardBanner";
import { CardArticleBody } from "@/components/CardArticleBody";
import { BrandLogo } from "@/components/BrandLogo";
import { showCopyToast } from "@/components/CopyToastHost";
import {
  ArticleActionModal,
  type ArticleModalItem,
} from "@/components/ArticleActionModal";
import { Rss, LayoutGrid, List, TrendingUp, ArrowUp, MessageSquare } from "lucide-react";
import {
  computeTrendingMetricsMap,
  fetchTrendingSignals,
  pickTopTrendingItems,
  recordCardClick,
  sortTrendingWithBrandDiversity,
} from "@/lib/trending";
import {
  AUTH_CHANGED_EVENT,
  type GoogleUserSession,
  clearGoogleSession,
  readGoogleSession,
  signInWithGoogleEmailOnly,
} from "@/lib/google-auth";
import {
  fetchCommentCounts,
  fetchUpvotes,
  toDiscussionSlug,
  toggleUpvote,
} from "@/lib/upvotes";
import {
  fetchSightings,
  openSightingModal,
  SIGHTING_CREATED_EVENT,
  type CommunitySighting,
} from "@/lib/sightings";
import {
  getSuggestedBrands,
  matchesFollowedBrand,
  openAccountDrawer,
  toggleFollowBrand,
  usePersonalization,
} from "@/lib/personalization";
import {
  getMatchingUserDietaryPrefs,
  getTextDietaryTags,
  useDietaryPreferences,
} from "@/lib/dietary-preferences";
import {
  DietaryMatchBadges,
  DietaryPreferencesPicker,
} from "@/components/DietaryFilterBar";
import { FilteredEndPrompt } from "@/components/FilteredEndPrompt";
import {
  computeTasteProfile,
  fetchCommunityRatings,
  pickRecommendedItems,
  recordTasteSignal,
  useHubLayout,
  useRatings,
  useTasteSignals,
  useVisitPulse,
  useWatchlist,
  type CollaborativeRec,
} from "@/lib/taste-profile";

const HOME_FOLLOW_STARTERS = [
  { slug: "ben-and-jerrys", name: "Ben & Jerry's" },
  { slug: "mcdonalds", name: "McDonald's" },
  { slug: "taco-bell", name: "Taco Bell" },
  { slug: "trader-joes", name: "Trader Joe's" },
  { slug: "starbucks", name: "Starbucks" },
  { slug: "crumbl", name: "Crumbl" },
  { slug: "dunkin", name: "Dunkin'" },
  { slug: "chick-fil-a", name: "Chick-fil-A" },
];

type FeedMode = "unified" | "wire" | "editorial";
type TimeRange = "all" | "week" | "day";
type FeedSortMode = "for-you" | "latest" | "trending" | "brand-asc";

interface UnifiedCardItem {
  kind: "editorial" | "wire" | "sighting";
  id: string;
  title: string;
  href: string;
  isExternal: boolean;
  type: ArticleType;
  brand: string;
  brandSlug: string;
  category: Article["category"];
  publishedAt: string;
  publishedFormatted: string;
  image: string | null;
  imageAlt: string;
  excerpt: string;
  sourceId: string;
  sourceName: string;
  sourceBadgeColor: string;
  isCrossover?: boolean;
  crossoverBrands?: string[];
  crossoverBrandSlugs?: string[];
  editorialArticle?: Article;
  wireItem?: LiveFeedItem;
  sightingItem?: CommunitySighting;
}

const HOME_FILTERS_STORAGE_KEY = "brandbite:home-filters";

function formatRelativeRecency(
  publishedAt: string,
  referenceNowMs: number,
  fallback: string
): { short: string; full: string; isRecent: boolean } {
  const ts = Date.parse(publishedAt);
  if (!Number.isFinite(ts) || !referenceNowMs) {
    return { short: fallback, full: fallback, isRecent: false };
  }
  const diffMs = Math.max(0, referenceNowMs - ts);
  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 60) {
    if (diffMins <= 1) {
      return { short: "Just now", full: "Just now", isRecent: true };
    }
    return { short: `${diffMins}m ago`, full: `${diffMins} min ago`, isRecent: true };
  }
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    return {
      short: `${diffHours}h ago`,
      full: `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`,
      isRecent: true,
    };
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return {
      short: `${diffDays}d ago`,
      full: `${diffDays} ${diffDays === 1 ? "day" : "days"} ago`,
      isRecent: false,
    };
  }
  return { short: fallback, full: fallback, isRecent: false };
}

interface HomeFeedProps {
  liveOnly?: boolean;
  initialFeed: LiveFeedPayload;
  initialType?: ArticleType;
  pageTitle?: string;
  pageSubtitle?: string;
}

export function HomeFeed({
  liveOnly = false,
  initialFeed,
  initialType,
  pageTitle,
  pageSubtitle,
}: HomeFeedProps) {
  const router = useRouter();
  const [urlSearch, setUrlSearch] = useState("");
  const searchParams = useMemo(() => new URLSearchParams(urlSearch), [urlSearch]);
  const [liveFeed, setLiveFeed] = useState<LiveFeedPayload>(initialFeed);

  // Lazy-load the full feed during browser idle time after first paint
  // so Firefox & mobile devices don't block initial hydration/scroll on parsing ~1 MB of JSON.
  useEffect(() => {
    if (liveFeed.items.length >= (liveFeed.totalItems || 0) && liveFeed.items.length > 60) {
      return;
    }
    let cancelled = false;
    const loadFullFeed = () => {
      if (cancelled) return;
      fetch("/live-feed.json")
        .then((res) => (res.ok ? res.json() : null))
        .then((full: LiveFeedPayload | null) => {
          if (!cancelled && full && Array.isArray(full.items) && full.items.length > 0) {
            setLiveFeed(full);
          }
        })
        .catch(() => {
          // Keep initialFeed slice if offline
        });
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: number | null = null;
    if (typeof win.requestIdleCallback === "function") {
      idleId = win.requestIdleCallback(loadFullFeed, { timeout: 1200 });
    } else {
      timerId = window.setTimeout(loadFullFeed, 450);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearingQueryParamsRef = useRef<string | null>(null);

  const clearFilterQueryParams = () => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    let changed = false;
    for (const param of ["type", "mode", "brand", "crossover", "following", "q"]) {
      if (url.searchParams.has(param)) {
        url.searchParams.delete(param);
        changed = true;
      }
    }
    if (changed) {
      const expected = new URLSearchParams(url.searchParams.toString());
      expected.delete("card");
      clearingQueryParamsRef.current = expected.toString();
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      router.replace(nextUrl, { scroll: false });
    }
  };

  const { followedBrands, hydrated: personalizationHydrated } = usePersonalization();
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const { signals: tasteSignals } = useTasteSignals();
  const { ratings: userRatings, ratingsList } = useRatings();
  const { watchlistList } = useWatchlist();
  const visitPulse = useVisitPulse();
  const { layout: hubLayout } = useHubLayout();
  const [collaborativeRecs, setCollaborativeRecs] = useState<CollaborativeRec[]>([]);
  const followedSet = useMemo(() => new Set(followedBrands), [followedBrands]);
  const [onlyFollowing, setOnlyFollowing] = useState<boolean>(false);
  const [onlyMyDietary, setOnlyMyDietary] = useState<boolean>(false);
  const [communitySightings, setCommunitySightings] = useState<CommunitySighting[]>([]);
  const [feedMode, setFeedMode] = useState<FeedMode>("unified");
  const [selectedSourceId, setSelectedSourceId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<"All" | ArticleType>(
    initialType || "All"
  );
  const [onlyCrossovers, setOnlyCrossovers] = useState<boolean>(false);
  const [timeRange, setTimeRange] = useState<TimeRange>("all");
  const [nowMs, setNowMs] = useState<number>(() => {
    const parsed = Date.parse(liveFeed.lastSyncedAt);
    return Number.isFinite(parsed) ? parsed : 0;
  });
  const defaultSortBy: FeedSortMode = "trending";
  const [selectedCategory, setSelectedCategory] = useState<string>("All Categories");
  const [selectedBrandSlug, setSelectedBrandSlug] = useState<string>("all");
  const [sortBy, setSortBy] = useState<FeedSortMode>(defaultSortBy);
  const [hasCustomSort, setHasCustomSort] = useState<boolean>(false);

  const applyUserSort = (nextSort: FeedSortMode) => {
    setSortBy(nextSort);
    setHasCustomSort(true);
  };

  const brandSegmentBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of BRANDS) map.set(b.slug.toLowerCase(), b.segment);
    return map;
  }, []);

  const followedSegments = useMemo(() => {
    const segs = new Set<string>();
    for (const slug of followedSet) {
      const seg = brandSegmentBySlug.get(slug);
      if (seg) segs.add(seg);
    }
    return segs;
  }, [followedSet, brandSegmentBySlug]);

  const suggestedBrands = useMemo(
    () => getSuggestedBrands(followedBrands, 5),
    [followedBrands]
  );
  const [viewDensity, setViewDensity] = useState<"card" | "concise">("card");
  const [trendingClicks, setTrendingClicks] = useState<Record<string, number>>({});
  const [trendingComments, setTrendingComments] = useState<Record<string, number>>({});
  const [allCommentCounts, setAllCommentCounts] = useState<Record<string, number>>({});
  const [upvoteCounts, setUpvoteCounts] = useState<Record<string, number>>({});
  const [userUpvotedIds, setUserUpvotedIds] = useState<Set<string>>(() => new Set());
  const [upvotingIds, setUpvotingIds] = useState<Set<string>>(() => new Set());
  const [googleUser, setGoogleUser] = useState<GoogleUserSession | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [activeModalItem, setActiveModalItem] = useState<ArticleModalItem | null>(null);
  const [modalSource, setModalSource] = useState<
    "feed" | "trending-strip" | "for-you-strip" | "alert"
  >("feed");
  const [modalNavSnapshot, setModalNavSnapshot] = useState<UnifiedCardItem[] | null>(
    null
  );
  const openedCardIdRef = useRef<string | null>(null);
  const pushedModalHistoryRef = useRef<boolean>(false);
  const closingViaHistoryRef = useRef<boolean>(false);
  const dismissedCardRef = useRef<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(24);
  const [selectedLetter, setSelectedLetter] = useState<string>("ACTIVE");
  const [showMoreFilters, setShowMoreFilters] = useState<boolean>(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [brokenImageIds, setBrokenImageIds] = useState<Set<string>>(() => new Set());
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const showBackToTopRef = useRef(false);
  const prevSearchParamsRef = useRef<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Desktop keyboard shortcut: "/" or Cmd/Ctrl+K focuses search; rAF-gated scroll listener powers floating Back-to-Top pill
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeModalItem) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTyping =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        Boolean(target?.isContentEditable);

      const isSlash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping;
      const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
      if (!isSlash && !isCmdK) return;

      e.preventDefault();
      const input = searchInputRef.current;
      if (input) {
        document.getElementById("feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
        input.focus({ preventScroll: true });
        input.select();
      }
    };

    let scrollRafId: number | null = null;
    const syncBackToTop = () => {
      scrollRafId = null;
      const shouldShow = window.scrollY > 700;
      if (shouldShow !== showBackToTopRef.current) {
        showBackToTopRef.current = shouldShow;
        setShowBackToTop(shouldShow);
      }
    };
    const onScroll = () => {
      if (scrollRafId !== null) return;
      scrollRafId = window.requestAnimationFrame(syncBackToTop);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    syncBackToTop();
    return () => {
      if (scrollRafId !== null) window.cancelAnimationFrame(scrollRafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [activeModalItem]);

  // Restore sticky feed filters & radio selections across reloads
  useEffect(() => {
    try {
      const raw = localStorage.getItem(HOME_FILTERS_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<{
          feedMode: FeedMode;
          homeFeedMode: FeedMode;
          liveFeedMode: FeedMode;
          selectedSourceId: string;
          searchQuery: string;
          selectedType: "All" | ArticleType;
          onlyFollowing: boolean;
          onlyCrossovers: boolean;
          timeRange: TimeRange;
          selectedCategory: string;
          selectedBrandSlug: string;
          homeSortBy: FeedSortMode;
          liveSortBy: FeedSortMode;
          viewDensity: "card" | "concise";
          homeViewDensity: "card" | "concise";
          liveViewDensity: "card" | "concise";
          selectedLetter: string;
        }>;

        const initialParams =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search)
            : searchParams;
        const hasTypeParam = Boolean(initialParams.get("type"));
        const hasBrandParam = Boolean(initialParams.get("brand"));
        const hasModeParam = Boolean(initialParams.get("mode"));
        const hasCrossoverParam = Boolean(initialParams.get("crossover"));
        const hasFollowingParam = Boolean(initialParams.get("following"));
        const hasQueryParam = Boolean(initialParams.get("q")?.trim());
        const hasDirectFilterParam =
          hasTypeParam ||
          hasBrandParam ||
          hasCrossoverParam ||
          hasFollowingParam ||
          hasQueryParam;

        const savedSurfaceMode = liveOnly
          ? saved.liveFeedMode ?? saved.feedMode
          : saved.homeFeedMode ?? saved.feedMode;
        if (
          !hasModeParam &&
          savedSurfaceMode &&
          (savedSurfaceMode === "unified" ||
            savedSurfaceMode === "wire" ||
            savedSurfaceMode === "editorial")
        ) {
          setFeedMode(savedSurfaceMode);
        }
        if (
          !initialType &&
          !hasDirectFilterParam &&
          typeof saved.selectedSourceId === "string" &&
          saved.selectedSourceId
        ) {
          setSelectedSourceId(saved.selectedSourceId);
        }
        if (!initialType && !hasDirectFilterParam && typeof saved.searchQuery === "string") {
          setSearchQuery(saved.searchQuery);
        }
        if (
          !initialType &&
          !hasDirectFilterParam &&
          saved.selectedType &&
          (saved.selectedType === "All" ||
            ARTICLE_TYPES.includes(saved.selectedType as ArticleType))
        ) {
          setSelectedType(saved.selectedType);
        }
        if (!initialType && !hasDirectFilterParam && typeof saved.onlyFollowing === "boolean") {
          setOnlyFollowing(saved.onlyFollowing);
        }
        if (!initialType && !hasDirectFilterParam && typeof saved.onlyCrossovers === "boolean") {
          setOnlyCrossovers(saved.onlyCrossovers);
        }
        if (
          !initialType &&
          !hasDirectFilterParam &&
          (saved.timeRange === "all" ||
            saved.timeRange === "week" ||
            saved.timeRange === "day")
        ) {
          setTimeRange(saved.timeRange);
        }
        if (
          !initialType &&
          !hasDirectFilterParam &&
          typeof saved.selectedCategory === "string" &&
          (saved.selectedCategory === "All Categories" ||
            CATEGORIES.includes(saved.selectedCategory as Article["category"]))
        ) {
          setSelectedCategory(saved.selectedCategory);
        }
        const savedSurfaceSort = liveOnly ? saved.liveSortBy : saved.homeSortBy;
        if (
          savedSurfaceSort === "for-you" ||
          savedSurfaceSort === "latest" ||
          savedSurfaceSort === "trending" ||
          savedSurfaceSort === "brand-asc"
        ) {
          setSortBy(savedSurfaceSort);
          setHasCustomSort(true);
        }
        const savedSurfaceDensity = liveOnly
          ? saved.liveViewDensity ?? saved.viewDensity
          : saved.homeViewDensity ?? saved.viewDensity;
        if (savedSurfaceDensity === "card" || savedSurfaceDensity === "concise") {
          setViewDensity(savedSurfaceDensity);
        }
        if (typeof saved.selectedLetter === "string" && saved.selectedLetter) {
          setSelectedLetter(saved.selectedLetter);
        }
      }
    } catch {
      // Ignore storage read/parse errors
    } finally {
      setFiltersHydrated(true);
      setNowMs(Date.now());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatically personalize Homepage feed ranking for followers who haven't pinned a different sort;
  // wait for personalizationHydrated so sticky "for-you" / "onlyFollowing" prefs are never wiped on reload!
  useEffect(() => {
    if (!filtersHydrated || !personalizationHydrated) return;
    if (followedBrands.length === 0) {
      if (sortBy === "for-you") {
        setSortBy(defaultSortBy);
      }
      if (onlyFollowing) {
        setOnlyFollowing(false);
      }
      return;
    }
    if (!hasCustomSort && followedBrands.length > 0 && sortBy !== "for-you") {
      setSortBy("for-you");
    }
  }, [
    filtersHydrated,
    personalizationHydrated,
    hasCustomSort,
    followedBrands.length,
    sortBy,
    onlyFollowing,
    defaultSortBy,
  ]);

  // Persist sticky feed filters & radio selections whenever they change
  useEffect(() => {
    if (!filtersHydrated) return;
    try {
      let prev: Record<string, unknown> = {};
      try {
        const rawPrev = localStorage.getItem(HOME_FILTERS_STORAGE_KEY);
        if (rawPrev) {
          const parsed = JSON.parse(rawPrev);
          if (parsed && typeof parsed === "object") prev = parsed;
        }
      } catch {
        // Ignore parse errors
      }

      const modeKey = liveOnly ? "liveFeedMode" : "homeFeedMode";
      const densityKey = liveOnly ? "liveViewDensity" : "homeViewDensity";
      const nextPayload: Record<string, unknown> = {
        ...prev,
        [modeKey]: feedMode,
        [densityKey]: viewDensity,
        ...(initialType
          ? {}
          : {
              selectedSourceId,
              searchQuery,
              selectedType,
              onlyFollowing,
              onlyCrossovers,
              timeRange,
              selectedCategory,
            }),
        selectedLetter,
      };
      delete nextPayload.feedMode;
      delete nextPayload.viewDensity;
      delete nextPayload.sortBy;
      delete nextPayload.selectedBrandSlug;

      const sortKey = liveOnly ? "liveSortBy" : "homeSortBy";
      if (hasCustomSort) {
        nextPayload[sortKey] = sortBy;
      } else {
        delete nextPayload[sortKey];
      }

      localStorage.setItem(HOME_FILTERS_STORAGE_KEY, JSON.stringify(nextPayload));
    } catch {
      // Ignore storage write errors
    }
  }, [
    filtersHydrated,
    liveOnly,
    feedMode,
    selectedSourceId,
    searchQuery,
    selectedType,
    onlyFollowing,
    onlyCrossovers,
    timeRange,
    selectedCategory,
    sortBy,
    hasCustomSort,
    viewDensity,
    selectedLetter,
  ]);

  useEffect(() => {
    setGoogleUser(readGoogleSession());
    setAuthHydrated(true);
    const onAuthChanged = (e: Event) => {
      const custom = e as CustomEvent<GoogleUserSession | null>;
      setGoogleUser(custom.detail ?? readGoogleSession());
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, []);

  useEffect(() => {
    if (!authHydrated) return;
    let active = true;
    fetchUpvotes(googleUser?.idToken).then(({ counts, userUpvoted }) => {
      if (!active) return;
      setUpvoteCounts(counts);
      setUserUpvotedIds(userUpvoted);
    });
    return () => {
      active = false;
    };
  }, [authHydrated, googleUser?.idToken]);

  useEffect(() => {
    if (ratingsList.length === 0) {
      setCollaborativeRecs([]);
      return;
    }
    let active = true;
    fetchCommunityRatings([]).then(({ recommendations }) => {
      if (active && recommendations.length > 0) {
        setCollaborativeRecs(recommendations);
      }
    });
    return () => {
      active = false;
    };
  }, [ratingsList.length]);

  useEffect(() => {
    let active = true;
    fetchSightings({ limit: 40 }).then((items) => {
      if (active) setCommunitySightings(items);
    });
    fetchTrendingSignals(72).then(({ clicks, upvotes, comments }) => {
      if (!active) return;
      setTrendingClicks(clicks);
      setTrendingComments(comments);
      setUpvoteCounts((prev) => ({ ...upvotes, ...prev }));
    });
    fetchCommentCounts().then((counts) => {
      if (active) setAllCommentCounts(counts);
    });

    const onCommentChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ articleSlug?: string; delta?: number }>).detail;
      if (!detail?.articleSlug) return;
      const slugKey = detail.articleSlug.toLowerCase();
      const delta = Number(detail.delta || 0);
      if (!delta) return;
      setTrendingComments((prev) => ({
        ...prev,
        [slugKey]: Math.max(0, (prev[slugKey] || 0) + delta),
      }));
      setAllCommentCounts((prev) => ({
        ...prev,
        [slugKey]: Math.max(0, (prev[slugKey] || 0) + delta),
      }));
    };
    window.addEventListener("brandbite:comment-changed", onCommentChanged);

    const onCreated = (event: Event) => {
      const custom = event as CustomEvent<CommunitySighting>;
      if (custom.detail) {
        setCommunitySightings((prev) =>
          prev.some((s) => s.id === custom.detail.id)
            ? prev
            : [custom.detail, ...prev]
        );
      }
    };

    window.addEventListener(SIGHTING_CREATED_EVENT, onCreated);

    const onHeaderFilter = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: "All" | ArticleType }>).detail;
      if (detail?.type) {
        setFeedMode("unified");
        setSelectedSourceId("all");
        setSelectedType(detail.type);
        setOnlyFollowing(false);
        setOnlyCrossovers(false);
        setOnlyMyDietary(false);
        setTimeRange("all");
        setSelectedCategory("All Categories");
        setSelectedBrandSlug("all");
        setSearchQuery("");
      }
    };
    window.addEventListener("brandbite:apply-filter", onHeaderFilter);

    return () => {
      active = false;
      window.removeEventListener(SIGHTING_CREATED_EVENT, onCreated);
      window.removeEventListener("brandbite:apply-filter", onHeaderFilter);
      window.removeEventListener("brandbite:comment-changed", onCommentChanged);
    };
  }, []);

  useEffect(() => {
    // Ignore ?card= modal sync updates so opening/swiping floating cards never resets active filters
    const filterParams = new URLSearchParams(searchParams.toString());
    filterParams.delete("card");
    const serialized = filterParams.toString();
    if (prevSearchParamsRef.current === serialized) return;
    if (
      clearingQueryParamsRef.current !== null &&
      serialized === clearingQueryParamsRef.current
    ) {
      clearingQueryParamsRef.current = null;
      prevSearchParamsRef.current = serialized;
      return;
    }
    clearingQueryParamsRef.current = null;
    const isSubsequentNav = prevSearchParamsRef.current !== null;
    prevSearchParamsRef.current = serialized;

    const typeParam = searchParams.get("type");
    const brandParam = searchParams.get("brand");
    const modeParam = searchParams.get("mode");
    const crossoverParam = searchParams.get("crossover");
    const followingParam = searchParams.get("following");
    const qParam = searchParams.get("q");
    const trimmedQ = qParam?.trim() || "";

    if (trimmedQ) {
      setSearchQuery(trimmedQ);
      if (!brandParam) setSelectedBrandSlug("all");
      if (!followingParam) setOnlyFollowing(false);
      if (!crossoverParam) setOnlyCrossovers(false);
      if (!typeParam) setSelectedType("All");
    }

    if (followingParam === "1" || followingParam === "true") {
      setFeedMode("unified");
      setOnlyFollowing(true);
      setSelectedBrandSlug("all");
      if (isSubsequentNav) {
        document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
      }
    } else if (followingParam === null && isSubsequentNav) {
      setOnlyFollowing(false);
    }

    if (crossoverParam === "1" || crossoverParam === "true") {
      setFeedMode("unified");
      setOnlyCrossovers(true);
      setSelectedSourceId("all");
      if (isSubsequentNav) {
        document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
      }
    } else if (crossoverParam === null && isSubsequentNav) {
      setOnlyCrossovers(false);
    }

    if (
      typeParam &&
      (typeParam === "Review" ||
        typeParam === "News" ||
        typeParam === "Limited-Time Offer" ||
        typeParam === "Deal")
    ) {
      setFeedMode("unified");
      setSelectedType(typeParam);
      setSelectedSourceId("all");
      if (isSubsequentNav) {
        document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
      }
    } else if (typeParam === null && isSubsequentNav) {
      setSelectedType("All");
    }

    if (brandParam) {
      setSelectedBrandSlug(brandParam);
      if (isSubsequentNav) {
        document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
      }
    } else if (isSubsequentNav) {
      setSelectedBrandSlug("all");
    }

    // If arriving from another page with #feed or a filter param, scroll smoothly to the feed
    // before stripping the lingering "#feed" hash from the address bar.
    const hasFeedHash = typeof window !== "undefined" && window.location.hash === "#feed";
    if (
      hasFeedHash ||
      trimmedQ ||
      (!isSubsequentNav &&
        (typeParam ||
          brandParam ||
          crossoverParam === "1" ||
          crossoverParam === "true" ||
          followingParam === "1" ||
          followingParam === "true"))
    ) {
      requestAnimationFrame(() => {
        document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
      });
    }
    if (hasFeedHash) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }

    if (modeParam === "wire" || modeParam === "editorial" || modeParam === "unified") {
      setFeedMode(modeParam);
    } else if (modeParam === null && isSubsequentNav) {
      setFeedMode("unified");
    }

    if (typeParam || brandParam || modeParam || crossoverParam || followingParam) {
      clearFilterQueryParams();
    }
  }, [searchParams]);

  const markImageBroken = (id: string) => {
    setBrokenImageIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  // Lead live wire dispatch (prefer newest item with a verified image)
  const leadWireDispatch = useMemo(() => {
    const items = liveFeed.items || [];
    return (
      items.find((item) => Boolean(item.image) && !brokenImageIds.has(item.id)) ||
      items[0] ||
      null
    );
  }, [liveFeed.items, brokenImageIds]);

  // Merge Editorial (currently empty — Coming Soon) + Live Wire
  const allUnifiedItems: UnifiedCardItem[] = useMemo(() => {
    const editorialMapped: UnifiedCardItem[] = ARTICLES.map((art) => {
      const tier = getArticleContentTier(art);
      return {
        kind: "editorial",
        id: art.id,
        title: art.title,
        href: `/reviews/${art.slug}`,
        isExternal: false,
        type: art.type,
        brand: art.brand,
        brandSlug: art.brandSlug,
        category: art.category,
        publishedAt: art.publishedTimestamp || `${art.publishedAt}T12:00:00.000Z`,
        publishedFormatted: art.publishedDateFormatted,
        image: art.image,
        imageAlt: art.imageAlt,
        excerpt: art.excerpt,
        sourceId: "brandbite-editorial",
        sourceName: tier.shortLabel,
        sourceBadgeColor: tier.badgeHex,
        isCrossover: art.isCrossover,
        crossoverBrands: art.crossoverBrands,
        crossoverBrandSlugs: art.crossoverBrandSlugs,
        editorialArticle: art,
      };
    });

    const sightingsMapped: UnifiedCardItem[] = communitySightings.map((s) => ({
      kind: "sighting",
      id: s.id,
      title: `${s.brandName}: ${s.itemName}`,
      href: `/#feed`,
      isExternal: false,
      type: s.articleType,
      brand: s.brandName,
      brandSlug: s.brandSlug,
      category: s.category,
      publishedAt: s.createdAt,
      publishedFormatted: s.publishedFormatted,
      image: null,
      imageAlt: `${s.brandName} — ${s.itemName}`,
      excerpt: s.notes,
      sourceId: "community-sightings",
      sourceName: "Reader Sighting",
      sourceBadgeColor: "#0f766e",
      sightingItem: s,
    }));

    const wireMapped: UnifiedCardItem[] = (liveFeed.items || []).map((item) => ({
      kind: "wire",
      id: item.id,
      title: item.title,
      href: item.url,
      isExternal: true,
      type: item.type,
      brand: item.brand,
      brandSlug: item.brandSlug,
      category: item.category,
      publishedAt: item.publishedAt,
      publishedFormatted: item.publishedFormatted,
      image: item.image,
      imageAlt: `${item.brand} — ${item.title}`,
      excerpt: item.excerpt,
      sourceId: item.sourceId,
      sourceName: item.sourceName,
      sourceBadgeColor: item.sourceBadgeColor,
      isCrossover: item.isCrossover,
      crossoverBrands: item.crossoverBrands,
      crossoverBrandSlugs: item.crossoverBrandSlugs,
      wireItem: item,
    }));

    if (feedMode === "editorial") return editorialMapped;
    if (feedMode === "wire") return wireMapped;
    return [...sightingsMapped, ...editorialMapped, ...wireMapped];
  }, [liveFeed.items, communitySightings, feedMode]);

  const timeRangeCounts = useMemo(() => {
    const dayCutoff = nowMs - 24 * 60 * 60 * 1000;
    const weekCutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
    let day = 0;
    let week = 0;
    for (const item of allUnifiedItems) {
      const ts = Date.parse(item.publishedAt);
      if (!Number.isFinite(ts)) continue;
      if (ts >= weekCutoff) week++;
      if (ts >= dayCutoff) day++;
    }
    return { all: allUnifiedItems.length, week, day };
  }, [allUnifiedItems, nowMs]);

  const trendingMetricsMap = useMemo(
    () =>
      computeTrendingMetricsMap(
        allUnifiedItems,
        trendingClicks,
        nowMs,
        upvoteCounts,
        trendingComments
      ),
    [allUnifiedItems, trendingClicks, nowMs, upvoteCounts, trendingComments]
  );

  const latestNavPoolsRef = useRef<{
    feed: UnifiedCardItem[];
    "trending-strip": UnifiedCardItem[];
    "for-you-strip": UnifiedCardItem[];
  }>({
    feed: [],
    "trending-strip": [],
    "for-you-strip": [],
  });

  const syncCardQueryParam = (
    cardId: string | null,
    mode: "push" | "replace" = "replace"
  ) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const prevCard = url.searchParams.get("card");
    if (cardId) {
      url.searchParams.set("card", cardId);
    } else {
      url.searchParams.delete("card");
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (mode === "push" && prevCard !== cardId) {
      window.history.pushState(window.history.state, "", nextUrl);
      pushedModalHistoryRef.current = true;
    } else {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  };

  const buildModalSnapshot = (
    item: UnifiedCardItem,
    source: "feed" | "trending-strip" | "for-you-strip" | "alert"
  ): UnifiedCardItem[] => {
    const pools = latestNavPoolsRef.current;
    if (source === "trending-strip" && pools["trending-strip"].length > 0) {
      return pools["trending-strip"].some((i) => i.id === item.id)
        ? pools["trending-strip"]
        : [item, ...pools["trending-strip"]];
    }
    if (source === "for-you-strip" && pools["for-you-strip"].length > 0) {
      return pools["for-you-strip"].some((i) => i.id === item.id)
        ? pools["for-you-strip"]
        : [item, ...pools["for-you-strip"]];
    }
    const feedPool = pools.feed;
    if (feedPool.some((i) => i.id === item.id)) {
      return feedPool;
    }
    return [item, ...feedPool];
  };

  const openArticleModal = (
    item: UnifiedCardItem,
    source: "feed" | "trending-strip" | "for-you-strip" | "alert" = "feed",
    options?: { skipHistoryPush?: boolean; preserveSnapshot?: boolean }
  ) => {
    const wasClosed = !activeModalItem;
    dismissedCardRef.current = null;
    restoredCardRef.current = item.id;
    recordCardClick(item.id, item.brandSlug);
    recordTasteSignal({
      itemId: item.id,
      brandSlug: item.brandSlug,
      category: item.category,
      text: `${item.brand} ${item.title} ${item.excerpt || ""}`,
    });
    if (wasClosed) {
      openedCardIdRef.current = item.id;
    }
    if (!options?.preserveSnapshot) {
      setModalNavSnapshot(buildModalSnapshot(item, source));
    }
    const shouldPush =
      wasClosed &&
      !options?.skipHistoryPush &&
      typeof window !== "undefined" &&
      !new URLSearchParams(window.location.search).get("card");
    syncCardQueryParam(item.id, shouldPush ? "push" : "replace");
    setModalSource(source);
    const recency = formatRelativeRecency(
      item.publishedAt,
      nowMs,
      item.publishedFormatted
    );
    setActiveModalItem({
      id: item.id,
      title: item.title,
      href: item.href,
      isExternal: item.isExternal,
      type: item.type,
      brand: item.brand,
      brandSlug: item.brandSlug,
      category: item.category,
      publishedAt: item.publishedAt,
      publishedFormatted: item.publishedFormatted,
      recencyLabel: recency.full,
      image: item.image && !brokenImageIds.has(item.id) ? item.image : null,
      imageAlt: item.imageAlt,
      excerpt: item.excerpt,
      sourceName: item.sourceName,
      sourceBadgeColor: item.sourceBadgeColor,
      editorialSlug: item.editorialArticle?.slug,
      editorialSubtitle: item.editorialArticle?.subtitle,
      editorialAuthor: item.editorialArticle?.author,
      editorialBody: item.editorialArticle?.body,
      dealCode: item.editorialArticle?.dealCode,
      isCrossover: item.isCrossover,
      crossoverBrands: item.crossoverBrands,
      crossoverBrandSlugs: item.crossoverBrandSlugs,
    });
  };

  const scrollCardIntoView = (
    cardId: string,
    block: ScrollLogicalPosition = "nearest",
    onlyIfOffscreen = false
  ) => {
    if (typeof document === "undefined") return;
    const escaped =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(cardId)
        : cardId.replace(/"/g, '\\"');
    const el = document.querySelector<HTMLElement>(`[data-card-id="${escaped}"]`);
    if (!el) return;
    if (onlyIfOffscreen) {
      const rect = el.getBoundingClientRect();
      const headerHeight = 72;
      const inView =
        rect.top >= headerHeight && rect.bottom <= window.innerHeight - 16;
      if (inView) return;
    }
    el.scrollIntoView({ behavior: "smooth", block });
  };

  const closeArticleModal = (fromPopState = false) => {
    const lastId = activeModalItem?.id || null;
    const lastSource = modalSource;
    const didStepToDifferentCard =
      Boolean(lastId) && lastId !== openedCardIdRef.current;

    dismissedCardRef.current = lastId;
    restoredCardRef.current = null;
    openedCardIdRef.current = null;
    setActiveModalItem(null);
    setModalNavSnapshot(null);
    setModalSource("feed");

    if (fromPopState) {
      pushedModalHistoryRef.current = false;
    } else if (pushedModalHistoryRef.current) {
      pushedModalHistoryRef.current = false;
      closingViaHistoryRef.current = true;
      window.history.back();
    } else {
      syncCardQueryParam(null, "replace");
    }

    if (lastId && lastSource === "feed") {
      window.requestAnimationFrame(() =>
        scrollCardIntoView(lastId, "center", !didStepToDifferentCard)
      );
    }
  };

  const openCardById = (
    cardId: string,
    source: "feed" | "trending-strip" | "for-you-strip" | "alert" = "alert",
    options?: { skipHistoryPush?: boolean }
  ) => {
    const inCurrent = allUnifiedItems.find(
      (i) => i.id === cardId && i.kind !== "sighting"
    );
    if (inCurrent) {
      openArticleModal(inCurrent, source, options);
      return true;
    }
    const art = ARTICLES.find((a) => a.id === cardId);
    if (art) {
      const modalTier = getArticleContentTier(art);
      openArticleModal(
        {
          kind: "editorial",
          id: art.id,
          title: art.title,
          href: `/reviews/${art.slug}`,
          isExternal: false,
          type: art.type,
          brand: art.brand,
          brandSlug: art.brandSlug,
          category: art.category,
          publishedAt: art.publishedTimestamp || `${art.publishedAt}T12:00:00.000Z`,
          publishedFormatted: art.publishedDateFormatted,
          image: art.image,
          imageAlt: art.imageAlt,
          excerpt: art.excerpt,
          sourceId: "brandbite-editorial",
          sourceName: modalTier.shortLabel,
          sourceBadgeColor: modalTier.badgeHex,
          isCrossover: art.isCrossover,
          crossoverBrands: art.crossoverBrands,
          crossoverBrandSlugs: art.crossoverBrandSlugs,
          editorialArticle: art,
        },
        source,
        options
      );
      return true;
    }
    const wire = (liveFeed.items || []).find((w) => w.id === cardId);
    if (wire) {
      openArticleModal(
        {
          kind: "wire",
          id: wire.id,
          title: wire.title,
          href: wire.url,
          isExternal: true,
          type: wire.type,
          brand: wire.brand,
          brandSlug: wire.brandSlug,
          category: wire.category,
          publishedAt: wire.publishedAt,
          publishedFormatted: wire.publishedFormatted,
          image: wire.image,
          imageAlt: `${wire.brand} — ${wire.title}`,
          excerpt: wire.excerpt,
          sourceId: wire.sourceId,
          sourceName: wire.sourceName,
          sourceBadgeColor: wire.sourceBadgeColor,
          isCrossover: wire.isCrossover,
          crossoverBrands: wire.crossoverBrands,
          crossoverBrandSlugs: wire.crossoverBrandSlugs,
          wireItem: wire,
        },
        source,
        options
      );
      return true;
    }
    return false;
  };

  // Restore floating card when navigating via /?card=<id> (from Drop Alerts or browser Back)
  // Reads window.location.search directly & checks dismissedCardRef so closed modals never ghost-reopen
  const restoredCardRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const liveCardParam = new URLSearchParams(window.location.search).get("card");
    if (
      !liveCardParam ||
      restoredCardRef.current === liveCardParam ||
      dismissedCardRef.current === liveCardParam
    ) {
      return;
    }
    if (openCardById(liveCardParam, "alert", { skipHistoryPush: true })) {
      restoredCardRef.current = liveCardParam;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, allUnifiedItems, liveFeed.items]);

  // Browser / mobile Back & Forward support: Back closes an open card modal smoothly back to the feed
  useEffect(() => {
    const onPopState = () => {
      if (closingViaHistoryRef.current) {
        closingViaHistoryRef.current = false;
        return;
      }
      const liveCardParam = new URLSearchParams(window.location.search).get("card");
      if (!liveCardParam) {
        if (activeModalItem) {
          closeArticleModal(true);
        }
      } else if (activeModalItem?.id !== liveCardParam) {
        dismissedCardRef.current = null;
        if (openCardById(liveCardParam, "alert", { skipHistoryPush: true })) {
          restoredCardRef.current = liveCardParam;
        }
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModalItem, modalSource, allUnifiedItems, liveFeed.items, nowMs, brokenImageIds]);

  // Instant in-page card open when clicking a Drop Alert while already on / or /live
  useEffect(() => {
    const onOpenCard = (event: Event) => {
      const detail = (event as CustomEvent<{ cardId?: string }>).detail;
      if (!detail?.cardId) return;
      dismissedCardRef.current = null;
      restoredCardRef.current = detail.cardId;
      openCardById(detail.cardId, "alert");
    };
    window.addEventListener("brandbite:open-card", onOpenCard);
    return () => window.removeEventListener("brandbite:open-card", onOpenCard);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModalItem, allUnifiedItems, liveFeed.items, nowMs, brokenImageIds]);

  const handleToggleUpvote = async (itemId: string, _fallbackItem?: UnifiedCardItem) => {
    void _fallbackItem;
    const normalizedId = itemId.toLowerCase();
    if (upvotingIds.has(normalizedId)) return;

    let activeSession = googleUser;
    if (!activeSession) {
      const res = await signInWithGoogleEmailOnly({
        actionLabel: "upvote posts",
      });
      if (!res.ok) return;
      activeSession = res.session;
      setGoogleUser(res.session);
    }

    setUpvotingIds((prev) => new Set(prev).add(normalizedId));
    try {
      const result = await toggleUpvote(normalizedId, activeSession.idToken);
      if (!result.ok) {
        if (result.status === 401) {
          clearGoogleSession();
          setGoogleUser(null);
        }
        return;
      }
      setUpvoteCounts((prev) => ({ ...prev, [normalizedId]: result.count }));
      setUserUpvotedIds((prev) => {
        const next = new Set(prev);
        if (result.upvoted) next.add(normalizedId);
        else next.delete(normalizedId);
        return next;
      });
    } finally {
      setUpvotingIds((prev) => {
        const next = new Set(prev);
        next.delete(normalizedId);
        return next;
      });
    }
  };

  const topTrendingItems = useMemo(
    () => pickTopTrendingItems(allUnifiedItems, trendingMetricsMap, 4, brokenImageIds),
    [allUnifiedItems, trendingMetricsMap, brokenImageIds]
  );

  const getFeedItemDietaryTags = (item: UnifiedCardItem) => {
    const text = [
      item.title,
      item.excerpt,
      ...(item.editorialArticle?.tags || item.wireItem?.tags || []),
      ...(item.editorialArticle?.body || []),
    ].join(" ");
    return getTextDietaryTags(text);
  };

  const dietaryMatchFeedCount = useMemo(() => {
    if (!dietaryHydrated || dietaryPrefs.length === 0) return 0;
    return allUnifiedItems.filter((item) => {
      if (selectedType !== "All" && item.type !== selectedType) return false;
      return getMatchingUserDietaryPrefs(getFeedItemDietaryTags(item), dietaryPrefs).length > 0;
    }).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allUnifiedItems, selectedType, dietaryHydrated, dietaryPrefs]);

  const filteredItems = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const cutoffMs =
      timeRange === "day"
        ? nowMs - 24 * 60 * 60 * 1000
        : timeRange === "week"
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : null;

    const list = allUnifiedItems.filter((item) => {
      if (cutoffMs !== null) {
        const ts = Date.parse(item.publishedAt);
        if (!Number.isFinite(ts) || ts < cutoffMs) return false;
      }
      if (selectedSourceId !== "all" && item.sourceId !== selectedSourceId) {
        return false;
      }
      if (onlyMyDietary && dietaryPrefs.length > 0) {
        if (getMatchingUserDietaryPrefs(getFeedItemDietaryTags(item), dietaryPrefs).length === 0) {
          return false;
        }
      }
      if (onlyFollowing) {
        const matched = matchesFollowedBrand(
          {
            brandSlug: item.brandSlug,
            crossoverBrandSlugs: item.crossoverBrandSlugs,
            tags: item.editorialArticle?.tags || item.wireItem?.tags,
          },
          followedSet
        );
        if (!matched) return false;
      }
      if (selectedType !== "All" && item.type !== selectedType) return false;
      if (onlyCrossovers && !item.isCrossover) return false;
      if (
        selectedCategory !== "All Categories" &&
        item.category !== selectedCategory
      ) {
        return false;
      }
      if (
        selectedBrandSlug !== "all" &&
        item.brandSlug !== selectedBrandSlug &&
        !(item.crossoverBrandSlugs?.includes(selectedBrandSlug) ?? false) &&
        !(item.editorialArticle?.tags?.includes(selectedBrandSlug) ?? false)
      ) {
        return false;
      }
      if (q) {
        const tags =
          item.editorialArticle?.tags || item.wireItem?.tags || [];
        const haystack = [
          item.title,
          item.brand,
          item.category,
          item.sourceName,
          item.excerpt,
          ...(item.editorialArticle?.body || []),
          ...(item.crossoverBrands || []),
          item.isCrossover ? "brand crossover collab" : "",
          ...tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const isSearchOrFiltered =
      Boolean(q) ||
      onlyFollowing ||
      selectedBrandSlug !== "all" ||
      selectedType !== "All" ||
      onlyCrossovers ||
      selectedCategory !== "All Categories" ||
      timeRange !== "all" ||
      selectedSourceId !== "all";

    const isFollowedCard = (item: UnifiedCardItem) =>
      followedSet.size > 0 &&
      matchesFollowedBrand(
        {
          brandSlug: item.brandSlug,
          crossoverBrandSlugs: item.crossoverBrandSlugs,
          tags: item.editorialArticle?.tags || item.wireItem?.tags,
        },
        followedSet
      );

    const scoreForYou = (item: UnifiedCardItem): number => {
      const ts = Date.parse(item.publishedAt);
      const ageHours = Number.isFinite(ts)
        ? Math.max(0, (nowMs - ts) / (60 * 60 * 1000))
        : 24 * 30;
      const followed = isFollowedCard(item);
      const seg = brandSegmentBySlug.get(item.brandSlug.toLowerCase());
      const sameSegment = Boolean(seg && followedSegments.has(seg));
      const hasPhoto = Boolean(item.image) && !brokenImageIds.has(item.id);
      const photoBoost = hasPhoto ? 240 : 0;
      const trendingBoost = Math.min(40, (trendingMetricsMap.get(item.id)?.score ?? 0) * 2);
      const freshnessBoost = Math.max(0, 120 - ageHours * 0.7);
      const originalBoost = item.kind === "editorial" ? 45 : 0;

      if (followed) {
        // Fresh photo-backed drops from followed brands bubble right to the top
        const tier = ageHours <= 72 ? 1200 : ageHours <= 24 * 14 ? 750 : 250;
        return tier + photoBoost + freshnessBoost + originalBoost + trendingBoost;
      }
      if (sameSegment && ageHours <= 96) {
        // Peer brands in the reader's favorite segments surface just underneath
        return 140 + photoBoost + freshnessBoost + originalBoost + trendingBoost;
      }
      return photoBoost + freshnessBoost + originalBoost + trendingBoost;
    };

    const sorted =
      sortBy === "for-you" && followedSet.size > 0
        ? [...list].sort((a, b) => {
            const diff = scoreForYou(b) - scoreForYou(a);
            if (Math.abs(diff) > 0.001) return diff;
            return b.publishedAt.localeCompare(a.publishedAt);
          })
        : sortBy === "trending" && selectedBrandSlug === "all"
        ? sortTrendingWithBrandDiversity(list, trendingMetricsMap)
        : [...list].sort((a, b) => {
            if (sortBy === "trending") {
              const scoreA = trendingMetricsMap.get(a.id)?.score ?? 0;
              const scoreB = trendingMetricsMap.get(b.id)?.score ?? 0;
              if (scoreB !== scoreA) return scoreB - scoreA;
            } else if (sortBy === "brand-asc") {
              const cmp = a.brand.localeCompare(b.brand);
              if (cmp !== 0) return cmp;
            }
            return b.publishedAt.localeCompare(a.publishedAt);
          });

    // Bias Originals to the top in strict editorial hierarchy:
    // Matty B Review > Matty B Original > BrandBite Original > Aggregated Wire
    if (isSearchOrFiltered) {
      const originals = sorted
        .filter((item) => item.kind === "editorial")
        .sort((a, b) => {
          const rA = a.editorialArticle ? getArticleContentTier(a.editorialArticle).rank : 2;
          const rB = b.editorialArticle ? getArticleContentTier(b.editorialArticle).rank : 2;
          return rB - rA;
        });
      if (originals.length > 0 && originals.length < sorted.length) {
        const wire = sorted.filter((item) => item.kind !== "editorial");
        return [...originals, ...wire];
      }
    }

    return sorted;
  }, [
    allUnifiedItems,
    timeRange,
    nowMs,
    selectedSourceId,
    onlyFollowing,
    followedSet,
    followedSegments,
    brandSegmentBySlug,
    selectedType,
    onlyCrossovers,
    onlyMyDietary,
    dietaryPrefs,
    selectedCategory,
    selectedBrandSlug,
    deferredSearchQuery,
    sortBy,
    trendingMetricsMap,
    brokenImageIds,
  ]);

  // Top 4 diverse recent drops/Originals from the reader's followed brands for the Homepage "For You" strip
  // Strongly prioritize items with real cover photos so the strip always looks rich and editorial
  const forYouSpotlightItems = useMemo(() => {
    if (followedSet.size === 0) return [];
    const hasPhoto = (item: UnifiedCardItem) =>
      Boolean(item.image) && !brokenImageIds.has(item.id);
    const matches = allUnifiedItems
      .filter((item) =>
        matchesFollowedBrand(
          {
            brandSlug: item.brandSlug,
            crossoverBrandSlugs: item.crossoverBrandSlugs,
            tags: item.editorialArticle?.tags || item.wireItem?.tags,
          },
          followedSet
        )
      )
      .sort((a, b) => {
        const aOrig = a.kind === "editorial" ? 1 : 0;
        const bOrig = b.kind === "editorial" ? 1 : 0;
        const aTs = Date.parse(a.publishedAt) || 0;
        const bTs = Date.parse(b.publishedAt) || 0;
        // Prefer recent Originals (within 7d) + freshest wire drops
        const aScore = aTs + (aOrig && nowMs - aTs < 7 * 86400_000 ? 12 * 3600_000 : 0);
        const bScore = bTs + (bOrig && nowMs - bTs < 7 * 86400_000 ? 12 * 3600_000 : 0);
        return bScore - aScore;
      });
    const photoMatches = matches.filter(hasPhoto);
    const noPhotoMatches = matches.filter((item) => !hasPhoto(item));

    // Pass 1: pick up to 4 photo-backed items with brand variety (max 2 per brand when variety exists)
    // Pass 2: relax per-brand cap on photo-backed items before falling back to logo-only stubs
    const picked: UnifiedCardItem[] = [];
    const perBrand = new Map<string, number>();
    const addFromPool = (pool: UnifiedCardItem[], enforceBrandCap: boolean) => {
      for (const item of pool) {
        if (picked.length >= 4) break;
        if (picked.includes(item)) continue;
        const count = perBrand.get(item.brandSlug) || 0;
        if (enforceBrandCap && count >= 2 && pool.length > 4) continue;
        picked.push(item);
        perBrand.set(item.brandSlug, count + 1);
      }
    };
    addFromPool(photoMatches, true);
    if (picked.length < 4) addFromPool(photoMatches, false);
    if (picked.length < 4) addFromPool(noPhotoMatches, true);
    if (picked.length < 4) addFromPool(noPhotoMatches, false);
    return picked;
  }, [allUnifiedItems, followedSet, nowMs, brokenImageIds]);

  const recommendedPicks = useMemo(
    () =>
      pickRecommendedItems({
        items: allUnifiedItems,
        signals: tasteSignals,
        ratings: userRatings,
        followedSlugs: followedSet,
        collaborativeRecs,
        brokenImageIds,
        nowMs,
        limit: 4,
      }),
    [
      allUnifiedItems,
      tasteSignals,
      userRatings,
      followedSet,
      collaborativeRecs,
      brokenImageIds,
      nowMs,
    ]
  );

  // Backfill sparse followed-brand strips with personalized picks so returning followers always get 4 rich cards
  const forYouDisplayItems = useMemo(() => {
    const out: { item: UnifiedCardItem; sublabel: string }[] = forYouSpotlightItems.map(
      (item) => ({
        item,
        sublabel: item.kind === "editorial" ? "BrandBite Original →" : `${item.type} →`,
      })
    );
    if (out.length < 4) {
      const seenIds = new Set(out.map((e) => e.item.id));
      for (const rec of recommendedPicks) {
        if (out.length >= 4) break;
        if (seenIds.has(rec.item.id)) continue;
        seenIds.add(rec.item.id);
        out.push({ item: rec.item, sublabel: rec.reason });
      }
    }
    return out;
  }, [forYouSpotlightItems, recommendedPicks]);

  // Check if any watched flavor from the user's Watchlist is currently "On Now" in Brand Catalogs
  const liveWatchedDrops = useMemo(() => {
    return watchlistList.filter((w) => {
      const catalog = BRAND_CATALOGS[w.brandSlug];
      if (!catalog) return false;
      const liveItem = catalog.items.find((i) => i.slug === w.flavorSlug);
      return liveItem?.status === "new-drop";
    });
  }, [watchlistList]);

  // Returning-visit pulse: how many new drops arrived since the reader's previous session
  const newSinceLastVisitCount = useMemo(() => {
    if (!visitPulse.hydrated || visitPulse.visitCount < 2 || !visitPulse.previousVisitAt) {
      return 0;
    }
    const prevTs = Date.parse(visitPulse.previousVisitAt);
    if (!Number.isFinite(prevTs)) return 0;
    let count = 0;
    for (const item of allUnifiedItems) {
      if (item.kind === "sighting") continue;
      const ts = Date.parse(item.publishedAt);
      if (!Number.isFinite(ts) || ts <= prevTs) continue;
      if (
        followedSet.size > 0 &&
        !matchesFollowedBrand(
          {
            brandSlug: item.brandSlug,
            crossoverBrandSlugs: item.crossoverBrandSlugs,
            tags: item.editorialArticle?.tags || item.wireItem?.tags,
          },
          followedSet
        )
      ) {
        continue;
      }
      count += 1;
    }
    // If followed brands had 0 new items since last visit, fall back to overall feed count
    if (count === 0 && followedSet.size > 0) {
      for (const item of allUnifiedItems) {
        if (item.kind === "sighting") continue;
        const ts = Date.parse(item.publishedAt);
        if (Number.isFinite(ts) && ts > prevTs) count += 1;
      }
    }
    return count;
  }, [visitPulse, allUnifiedItems, followedSet]);

  const brandNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of BRANDS) map.set(b.slug.toLowerCase(), b.name);
    return map;
  }, []);

  const tasteProfile = useMemo(
    () =>
      computeTasteProfile({
        signals: tasteSignals,
        ratingsList,
        watchlistList,
        followedBrandSlugs: followedBrands,
        followedBrandNames: followedBrands.map(
          (slug) => brandNameBySlug.get(slug.toLowerCase()) || slug
        ),
        handle: googleUser?.handle || null,
      }),
    [tasteSignals, ratingsList, watchlistList, followedBrands, brandNameBySlug, googleUser?.handle]
  );

  const savedLogCount = ratingsList.length + watchlistList.length;

  useEffect(() => {
    setVisibleCount(24);
  }, [
    feedMode,
    timeRange,
    selectedSourceId,
    onlyFollowing,
    selectedType,
    onlyCrossovers,
    selectedCategory,
    selectedBrandSlug,
    searchQuery,
    sortBy,
  ]);

  const lastTrackedSearchRef = useRef("");
  useEffect(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    if (trimmed.length < 2 || trimmed === lastTrackedSearchRef.current) return;
    const timer = setTimeout(() => {
      lastTrackedSearchRef.current = trimmed;
      trackFeedSearch({
        query: trimmed,
        surface: "home_feed",
        resultsCount: filteredItems.length,
      });
      recordSearchQuery({
        query: trimmed,
        resultsCount: filteredItems.length,
      });
    }, 700);
    return () => clearTimeout(timer);
  }, [searchQuery, filteredItems.length]);

  const resetFilters = () => {
    clearFilterQueryParams();
    setFeedMode("unified");
    setSearchQuery("");
    setOnlyFollowing(false);
    setSelectedType(initialType || "All");
    setOnlyCrossovers(false);
    setOnlyMyDietary(false);
    setTimeRange("all");
    setSelectedCategory("All Categories");
    setSelectedBrandSlug("all");
    setSelectedSourceId("all");
    setSortBy(defaultSortBy);
    setHasCustomSort(false);
  };

  const crossoverCount = useMemo(
    () => allUnifiedItems.filter((item) => item.isCrossover).length,
    [allUnifiedItems]
  );

  const availableLetters = useMemo(() => {
    const letters = Array.from(new Set(BRANDS.map((b) => b.letter))).sort();
    return ["ACTIVE", "ALL", ...letters];
  }, []);

  const visibleBrands = useMemo(() => {
    if (selectedLetter === "ACTIVE") {
      const counts = new Map<string, number>();
      for (const item of liveFeed.items || []) {
        const slugs = new Set<string>([
          item.brandSlug,
          ...(item.crossoverBrandSlugs || []),
        ]);
        for (const slug of slugs) {
          if (!slug) continue;
          counts.set(slug, (counts.get(slug) || 0) + 1);
        }
      }
      return [...BRANDS]
        .sort(
          (a, b) =>
            (counts.get(b.slug) || 0) - (counts.get(a.slug) || 0) ||
            a.name.localeCompare(b.name)
        )
        .slice(0, 20);
    }
    if (selectedLetter === "ALL") return BRANDS;
    return BRANDS.filter((b) => b.letter === selectedLetter);
  }, [selectedLetter, liveFeed.items]);

  const brandDropdownOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of BRANDS) {
      map.set(b.slug, `${b.name} (${b.segment})`);
    }
    for (const item of liveFeed.items || []) {
      if (!map.has(item.brandSlug)) {
        map.set(item.brandSlug, item.brand);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [liveFeed.items]);

  const isViewingEditorialOnly =
    (feedMode === "editorial" || selectedSourceId === "brandbite-editorial") &&
    ARTICLES.length === 0;

  const leadEditorial = ARTICLES.find((a) => Boolean(a.image)) || ARTICLES[0] || null;
  const heroItemId = leadEditorial?.id || leadWireDispatch?.id || null;

  const isDefaultUnfilteredFeed =
    feedMode === "unified" &&
    selectedSourceId === "all" &&
    selectedType === "All" &&
    !onlyFollowing &&
    !onlyCrossovers &&
    timeRange === "all" &&
    selectedCategory === "All Categories" &&
    selectedBrandSlug === "all" &&
    searchQuery.trim() === "";

  // Single O(N) memoized maps to avoid re-filtering 900+ items inside render loops
  const brandCountsMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of liveFeed.items || []) {
      const slugs = new Set<string>([
        item.brandSlug,
        ...(item.crossoverBrandSlugs || []),
      ]);
      for (const slug of slugs) {
        if (slug) counts.set(slug, (counts.get(slug) || 0) + 1);
      }
    }
    return counts;
  }, [liveFeed.items]);

  const typeCountsMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allUnifiedItems) {
      counts.set(item.type, (counts.get(item.type) || 0) + 1);
    }
    return counts;
  }, [allUnifiedItems]);

  const specialsLatestByBrand = useMemo(() => {
    if (!nowMs) return {};
    const cutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
    const map: Record<string, { title: string; url: string }> = {};
    for (const item of liveFeed.items || []) {
      if (!item.brandSlug || map[item.brandSlug]) continue;
      const ts = Date.parse(item.publishedAt);
      if (Number.isFinite(ts) && ts >= cutoff) {
        map[item.brandSlug] = { title: item.title, url: item.url };
      }
    }
    return map;
  }, [liveFeed.items, nowMs]);

  const displayItems = useMemo(() => {
    // Only hide heroItemId on the homepage where the Hero Spotlight is rendered
    if (!liveOnly && isDefaultUnfilteredFeed && heroItemId) {
      return filteredItems.filter((item) => item.id !== heroItemId);
    }
    return filteredItems;
  }, [filteredItems, liveOnly, isDefaultUnfilteredFeed, heroItemId]);

  latestNavPoolsRef.current = {
    feed: displayItems.filter((i) => i.kind !== "sighting"),
    "trending-strip": topTrendingItems.map((t) => t.item),
    "for-you-strip":
      followedBrands.length > 0
        ? forYouDisplayItems.map((p) => p.item)
        : recommendedPicks.map((p) => p.item),
  };

  const visibleItems = useMemo(
    () => displayItems.slice(0, visibleCount),
    [displayItems, visibleCount]
  );

  const leadHasImage = Boolean(
    leadEditorial
      ? leadEditorial.image && !brokenImageIds.has(leadEditorial.id)
      : leadWireDispatch?.image && !brokenImageIds.has(leadWireDispatch.id)
  );

  const activeAdvancedFilterCount =
    (selectedCategory !== "All Categories" ? 1 : 0) +
    (selectedSourceId !== "all" ? 1 : 0);

  const showTasteProfileChip =
    tasteProfile.unlocked ||
    (tasteProfile.topTags.length > 0 &&
      (tasteProfile.ratedCount > 0 || watchlistList.length > 0 || visitPulse.visitCount >= 2));
  const showHubPulseBar =
    liveWatchedDrops.length > 0 || newSinceLastVisitCount > 0 || showTasteProfileChip;

  const hubPulseBar = showHubPulseBar ? (
    <div className="flex flex-wrap items-center gap-2 text-[11px]">
      {liveWatchedDrops.length > 0 && (
        <Link
          href={`/brands/${liveWatchedDrops[0].brandSlug}#menu-tracker`}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 font-extrabold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
        >
          <Bell className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
          <span>
            On menus now: {liveWatchedDrops[0].name}
            {liveWatchedDrops.length > 1 ? ` + ${liveWatchedDrops.length - 1} more` : ""}
          </span>
        </Link>
      )}
      {newSinceLastVisitCount > 0 && (
        <button
          type="button"
          onClick={() => {
            applyUserSort("latest");
            document.getElementById("feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-brand)]/35 bg-[var(--accent-brand)]/10 px-2.5 py-1 font-extrabold text-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/18 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>
            {newSinceLastVisitCount} new {newSinceLastVisitCount === 1 ? "drop" : "drops"} since your last visit
          </span>
        </button>
      )}
      {showTasteProfileChip && (
        <button
          type="button"
          onClick={() => openAccountDrawer("ratings")}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span aria-hidden="true">{tasteProfile.archetype.emoji}</span>
          <span>
            <strong className="text-[var(--text-primary)]">
              {tasteProfile.archetype.title}
            </strong>
            {tasteProfile.topTags.length > 0
              ? ` • ${tasteProfile.topTags.slice(0, 2).join(" · ")}`
              : ""}
            {tasteProfile.ratedCount > 0 ? ` • ${tasteProfile.ratedCount} rated` : ""}
          </span>
        </button>
      )}
    </div>
  ) : null;

  return (
    <div
      className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${
        liveOnly
          ? "py-3.5 sm:py-6 space-y-4 sm:space-y-6"
          : "py-6 sm:py-8 space-y-6 sm:space-y-8"
      }`}
    >
      <SearchParamsSync onChange={setUrlSearch} />
      {/* Compact Latest Original / Lead Dispatch Spotlight (homepage only) */}
      {!liveOnly && (leadEditorial || leadWireDispatch) && (
        <section aria-labelledby="hero-section-label">
          {leadEditorial ? (
            <article
              onClick={(e) => {
                const target = e.target as HTMLElement | null;
                if (target?.closest("a, button")) return;
                if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
                router.push(`/reviews/${leadEditorial.slug}`);
              }}
              className="group rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)]/60 bg-[var(--bg-surface)] overflow-hidden shadow-xs flex flex-col sm:flex-row items-stretch cursor-pointer transition-colors"
            >
              {leadHasImage && leadEditorial.image && (
                <Link
                  href={`/reviews/${leadEditorial.slug}`}
                  className="sm:w-44 md:w-52 h-36 sm:h-auto shrink-0 overflow-hidden bg-[var(--bg-subtle)] block"
                >
                  <img
                    src={leadEditorial.image}
                    alt={leadEditorial.imageAlt}
                    width={480}
                    height={320}
                    decoding="async"
                    fetchPriority="high"
                    onError={() => markImageBroken(leadEditorial.id)}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </Link>
              )}
              <div className="p-4 sm:p-5 flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    {(() => {
                      const heroTier = getArticleContentTier(leadEditorial);
                      return (
                        <span
                          id="hero-section-label"
                          className={`rounded-md px-2.5 py-0.5 uppercase tracking-wider font-extrabold ${heroTier.pillClasses}`}
                        >
                          {heroTier.shortLabel}
                        </span>
                      );
                    })()}
                    {leadEditorial.review && (
                      <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-primary)] font-extrabold tabular-nums">
                        {leadEditorial.review.rating.toFixed(1)}/10 • {leadEditorial.review.verdict}
                      </span>
                    )}
                    <span className="text-[var(--text-secondary)] font-medium">
                      {leadEditorial.publishedDateFormatted}
                    </span>
                  </div>

                  <h1 className="text-lg sm:text-xl font-black text-[var(--text-primary)] leading-snug">
                    <Link
                      href={`/reviews/${leadEditorial.slug}`}
                      className="hover:text-[var(--accent-brand)] transition-colors"
                    >
                      {leadEditorial.title}
                    </Link>
                  </h1>

                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {leadEditorial.excerpt}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Link
                    href={`/reviews/${leadEditorial.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-brand)] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 transition-opacity"
                  >
                    Read Guide
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>

                  <Link
                    href="/reviews"
                    className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors"
                  >
                    All Originals ({ARTICLES.length}) →
                  </Link>
                </div>
              </div>
            </article>
          ) : leadWireDispatch ? (
            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-xs flex flex-col sm:flex-row items-stretch">
              {leadHasImage && leadWireDispatch.image && (
                <a
                  href={leadWireDispatch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm:w-44 md:w-52 h-36 sm:h-auto shrink-0 overflow-hidden bg-[var(--bg-subtle)] block"
                >
                  <img
                    src={leadWireDispatch.image}
                    alt={`${leadWireDispatch.brand} — ${leadWireDispatch.title}`}
                    width={480}
                    height={320}
                    decoding="async"
                    fetchPriority="high"
                    onError={() => markImageBroken(leadWireDispatch.id)}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </a>
              )}
              <div className="p-4 sm:p-5 flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span
                      id="hero-section-label"
                      className="inline-flex items-center gap-1 text-emerald-600 uppercase tracking-wider font-extrabold"
                    >
                      <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                      Latest on the Wire
                    </span>
                    <span
                      className="rounded px-2 py-0.5 text-white"
                      style={{ backgroundColor: leadWireDispatch.sourceBadgeColor }}
                    >
                      {leadWireDispatch.sourceName}
                    </span>
                    <span className="text-[var(--text-secondary)] font-medium">
                      {leadWireDispatch.publishedFormatted}
                    </span>
                  </div>

                  <h1 className="text-lg sm:text-xl font-black text-[var(--text-primary)] leading-snug">
                    <a
                      href={leadWireDispatch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[var(--accent-brand)] transition-colors"
                    >
                      {leadWireDispatch.title}
                    </a>
                  </h1>

                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {leadWireDispatch.excerpt}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <a
                    href={leadWireDispatch.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-brand)] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 transition-opacity"
                  >
                    Read at {leadWireDispatch.sourceName}
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </article>
          ) : null}
        </section>
      )}

      {/* 2-Tier Personal Brand Hub Strip: Power-User "For You" OR Casual-Visitor "Picked For You" */}
      {!liveOnly && hubLayout.showRecommended && (
        filtersHydrated && followedBrands.length > 0 ? (
          <section
            aria-labelledby="home-for-you-heading"
            className="rounded-2xl border border-[var(--accent-brand)]/35 bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shrink-0">
                  <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                  For You
                </span>
                <h2
                  id="home-for-you-heading"
                  className="text-sm sm:text-base font-black text-[var(--text-primary)] truncate"
                >
                  Latest From Your {followedBrands.length}{" "}
                  {followedBrands.length === 1 ? "Followed Brand" : "Followed Brands"}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    clearFilterQueryParams();
                    setOnlyFollowing(true);
                    setSelectedBrandSlug("all");
                    window.requestAnimationFrame(() => {
                      document
                        .getElementById("feed")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    });
                  }}
                  className="text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Following Feed
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {savedLogCount > 0 && (
                  <button
                    type="button"
                    onClick={() => openAccountDrawer("ratings")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                    My Tastes ({savedLogCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAccountDrawer("brands")}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Brands
                </button>
                <button
                  type="button"
                  onClick={() => openAccountDrawer("hub")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                  Customize
                </button>
              </div>
            </div>

            {hubPulseBar}

            {forYouDisplayItems.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {forYouDisplayItems.map(({ item, sublabel }) => {
                  const hasImg = Boolean(item.image && !brokenImageIds.has(item.id));
                  const rec = formatRelativeRecency(
                    item.publishedAt,
                    nowMs,
                    item.publishedFormatted
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openArticleModal(item, "for-you-strip")}
                      className="group text-left rounded-xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-muted-card)] overflow-hidden transition-colors flex flex-row sm:flex-col cursor-pointer"
                    >
                      {hasImg && item.image ? (
                        <div className="w-24 sm:w-full h-24 sm:h-28 shrink-0 overflow-hidden bg-[var(--bg-subtle)] border-r sm:border-r-0 sm:border-b border-[var(--border-subtle)]">
                          <img
                            src={item.image}
                            alt={item.imageAlt}
                            width={320}
                            height={200}
                            loading="lazy"
                            decoding="async"
                            onError={() => markImageBroken(item.id)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        </div>
                      ) : (
                        <div className="w-24 sm:w-full h-24 sm:h-28 shrink-0 overflow-hidden border-r sm:border-r-0 sm:border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-center p-2">
                          <BrandLogo slug={item.brandSlug} name={item.brand} size="md" />
                        </div>
                      )}
                      <div className="p-2.5 sm:p-3 flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                            <span className="text-[var(--accent-brand)] uppercase tracking-wide truncate">
                              {item.brand}
                            </span>
                            <span className="text-[var(--text-secondary)] shrink-0">
                              {rec.short}
                            </span>
                          </div>
                          <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors leading-snug line-clamp-2">
                            {item.title}
                          </p>
                        </div>
                        <span className="text-[10px] font-bold text-[var(--text-secondary)] truncate">
                          {sublabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Quiet week so far for your followed brands — we&apos;ll spotlight new drops here the moment they land.
              </p>
            )}

            {suggestedBrands.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)] text-[11px]">
                <span className="font-extrabold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
                  Suggested for you:
                </span>
                {suggestedBrands.map((b) => (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={async () => {
                      const res = await toggleFollowBrand(b.slug);
                      if (res.following) {
                        showCopyToast(
                          `Following ${b.name}! Your feed & drop alerts now prioritize ${b.name}.`
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-2.5 py-0.5 font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <span>+ {b.name}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : recommendedPicks.length > 0 ? (
          <section
            aria-labelledby="home-picked-for-you-heading"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-brand)]/12 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] shrink-0">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  Picked For You
                </span>
                <h2
                  id="home-picked-for-you-heading"
                  className="text-sm sm:text-base font-black text-[var(--text-primary)] truncate"
                >
                  {tasteSignals.totalInteractions > 0 || savedLogCount > 0
                    ? "Tailored to Your Recent Tastes"
                    : "Fresh Picks to Get You Started"}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                {savedLogCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => openAccountDrawer("ratings")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                    My Tastes ({savedLogCount})
                  </button>
                ) : (
                  <Link
                    href="/specials"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-brand)] hover:underline"
                  >
                    <Star className="w-3 h-3" aria-hidden="true" />
                    Rate Specials
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => openAccountDrawer("hub")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                  Customize
                </button>
              </div>
            </div>

            {hubPulseBar}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {recommendedPicks.map(({ item, reason }) => {
                const hasImg = Boolean(item.image && !brokenImageIds.has(item.id));
                const rec = formatRelativeRecency(
                  item.publishedAt,
                  nowMs,
                  item.publishedFormatted
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openArticleModal(item, "for-you-strip")}
                    className="group text-left rounded-xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-muted-card)] overflow-hidden transition-colors flex flex-row sm:flex-col cursor-pointer"
                  >
                    {hasImg && item.image ? (
                      <div className="w-24 sm:w-full h-24 sm:h-28 shrink-0 overflow-hidden bg-[var(--bg-subtle)] border-r sm:border-r-0 sm:border-b border-[var(--border-subtle)]">
                        <img
                          src={item.image}
                          alt={item.imageAlt}
                          width={320}
                          height={200}
                          loading="lazy"
                          decoding="async"
                          onError={() => markImageBroken(item.id)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                    ) : (
                      <div className="w-24 sm:w-full h-24 sm:h-28 shrink-0 overflow-hidden border-r sm:border-r-0 sm:border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-center p-2">
                        <BrandLogo slug={item.brandSlug} name={item.brand} size="md" />
                      </div>
                    )}
                    <div className="p-2.5 sm:p-3 flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                          <span className="text-[var(--accent-brand)] uppercase tracking-wide truncate">
                            {item.brand}
                          </span>
                          <span className="text-[var(--text-secondary)] shrink-0">
                            {rec.short}
                          </span>
                        </div>
                        <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors leading-snug line-clamp-2">
                          {item.title}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-[var(--text-secondary)] truncate">
                        {reason}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--border-subtle)] text-[11px]">
              <span className="font-extrabold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
                Follow brands to shape your feed:
              </span>
              {HOME_FOLLOW_STARTERS.slice(0, 6).map((b) => (
                <button
                  key={b.slug}
                  type="button"
                  onClick={async () => {
                    const res = await toggleFollowBrand(b.slug);
                    if (res.following) {
                      showCopyToast(
                        `Following ${b.name}! Your feed & drop alerts now prioritize ${b.name}.`
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-2.5 py-0.5 font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <span>+ {b.name}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null
      )}

      {/* Calm, Scannable Menu Trackers Strip — Cards on /, Ultra-Compact Explore Bar on /live */}
      {!liveOnly ? (
        <MenuTrackersStrip variant="cards" />
      ) : !initialType ? (
        <MenuTrackersStrip variant="bar" />
      ) : null}

      {/* Specials On Now, Live Weekly Poll & Social Follow CTA Strip (homepage only) */}
      {!liveOnly && (
        <>
          {/* Glanceable Weekly & Monthly Rotating Specials Strip */}
          {hubLayout.showSpecials && (
            <SpecialsOnNow
              compact
              latestByBrand={specialsLatestByBrand}
              lastSyncedAt={liveFeed.lastSyncedAt}
            />
          )}

          {/* Coming Soon, Test Markets & Shelf-Spotted Early Radar */}
          <ComingSoonRadar liveItems={liveFeed.items} />

          {/* Live Weekly Poll & Matchup Side-by-Side Widgets (unvoted polls prioritized first) */}
          {hubLayout.showPolls && (
            <InlinePollsSection
              sectionId="home-polls"
              limit={2}
              hideHeader
              hideSecondaryOnMobile
            />
          )}

          <section
            aria-label="Follow BrandBite on social media"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3 shadow-xs"
          >
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[var(--text-primary)]">
                {getActiveSeasonalTheme().bannerEmoji} Save yourself 47 tabs of menu news
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Follow BrandBite for daily drive-thru drops, limited-time menus &amp; fun snack launches.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {SOCIAL_PROFILES.filter((p) => Boolean(p.url)).map((profile) => (
                <a
                  key={profile.id}
                  href={profile.url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackSocialClick(profile.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors"
                >
                  <span>{profile.label}</span>
                  <span className="hidden sm:inline text-[var(--text-secondary)] font-medium">
                    {profile.handle}
                  </span>
                  <ExternalLink className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                </a>
              ))}
              <Link
                href="/newsletter"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:opacity-90 px-3 py-1.5 text-xs font-bold text-white transition-opacity"
              >
                Weekly Newsletter
              </Link>
            </div>
          </section>
        </>
      )}

      {/* Semantic <search> and Filtering Controls */}
      <section
        id="feed"
        aria-labelledby="feed-heading"
        className={`scroll-mt-20 lg:scroll-mt-6 ${
          liveOnly ? "space-y-3 sm:space-y-5" : "space-y-5"
        }`}
      >
        <div
          className={`flex flex-wrap items-end justify-between border-b border-[var(--border-subtle)] ${
            liveOnly ? "gap-2.5 sm:gap-4 pb-3 sm:pb-4" : "gap-4 pb-4"
          }`}
        >
          <div className={liveOnly ? "space-y-1 sm:space-y-1.5" : "space-y-1"}>
            {liveOnly && (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 inline-flex items-center gap-1">
                  <Radio className="w-3 h-3" aria-hidden="true" />
                  Live Wire
                </p>
                <a
                  href="/live.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open Live Wire RSS Feed"
                  className="inline-flex items-center gap-1 rounded-full border border-[#ea580c]/40 bg-[#ea580c]/10 px-2 py-0.5 text-[10px] font-extrabold text-[#c2410c] hover:bg-[#ea580c]/20 transition-colors"
                >
                  <Rss className="w-2.5 h-2.5" aria-hidden="true" />
                  RSS
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const rssUrl = `${window.location.origin}/live.xml`;
                    try {
                      await navigator.clipboard.writeText(rssUrl);
                    } catch {
                      // Ignore clipboard errors
                    }
                    recordShareClick({ path: "/live.xml", channel: "copy_rss" });
                    showCopyToast("RSS feed URL copied!");
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Copy RSS
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <CopyableTitle
                as={liveOnly ? "h1" : "h2"}
                id="feed-heading"
                href={liveOnly ? (initialType === "Deal" ? "/deals" : "/live") : "/#feed"}
                className={
                  liveOnly
                    ? "text-xl sm:text-3xl font-black tracking-tight leading-tight text-[var(--text-primary)]"
                    : "section-headline font-black text-[var(--text-primary)]"
                }
              >
                {pageTitle || "Live Fast Food & Snack Feed"}
              </CopyableTitle>
              {!liveOnly && (
                <>
                  <a
                    href="/live.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open Live Wire RSS Feed"
                    className="inline-flex items-center gap-1 rounded-full border border-[#ea580c]/40 bg-[#ea580c]/10 px-2.5 py-1 text-[11px] font-extrabold text-[#c2410c] hover:bg-[#ea580c]/20 transition-colors"
                  >
                    <Rss className="w-3 h-3" aria-hidden="true" />
                    RSS
                  </a>
                  <Link
                    href="/live"
                    className="text-xs font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
                  >
                    Full Live Page →
                  </Link>
                </>
              )}
            </div>
            <p className={liveOnly ? "text-xs sm:text-sm text-[var(--text-secondary)]" : "text-sm text-[var(--text-secondary)]"}>
              {pageSubtitle ||
                `${liveFeed.items.length} real-time dispatches across hundreds of chains & snack makers — updated live.`}
            </p>
          </div>

          {/* Feed Mode & Density Switchers */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
              role="group"
              aria-label="Feed display mode"
            >
              <button
                type="button"
                aria-pressed={feedMode !== "editorial"}
                onClick={() => {
                  clearFilterQueryParams();
                  setFeedMode("unified");
                  setSelectedType("All");
                  setSelectedBrandSlug("all");
                  if (selectedSourceId === "brandbite-editorial") {
                    setSelectedSourceId("all");
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  feedMode !== "editorial"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Live Wire ({liveFeed.items.length})
              </button>
              <button
                type="button"
                aria-pressed={feedMode === "editorial"}
                onClick={() => {
                  clearFilterQueryParams();
                  setFeedMode("editorial");
                  setSelectedType("All");
                  setSelectedBrandSlug("all");
                  setSelectedSourceId("all");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  feedMode === "editorial"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Originals
                <span className="rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] px-1.5 py-0.5 text-[10px] uppercase font-extrabold">
                  {ARTICLES.length > 0 ? ARTICLES.length : "Soon"}
                </span>
              </button>
            </div>

            <div
              className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
              role="group"
              aria-label="Sort feed"
            >
              {filtersHydrated && followedBrands.length > 0 && (
                <button
                  type="button"
                  aria-pressed={sortBy === "for-you"}
                  onClick={() => {
                    applyUserSort("for-you");
                    trackFeedFilterSelect({ filterKind: "sort", filterValue: "for-you" });
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    sortBy === "for-you"
                      ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${sortBy === "for-you" ? "fill-current" : ""}`}
                    aria-hidden="true"
                  />
                  For You
                </button>
              )}
              <button
                type="button"
                aria-pressed={sortBy === "latest"}
                onClick={() => {
                  applyUserSort("latest");
                  trackFeedFilterSelect({ filterKind: "sort", filterValue: "latest" });
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  sortBy === "latest"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                New
              </button>
              <button
                type="button"
                aria-pressed={sortBy === "trending"}
                onClick={() => {
                  applyUserSort("trending");
                  trackFeedFilterSelect({ filterKind: "sort", filterValue: "trending" });
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  sortBy === "trending"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                Trending
              </button>
            </div>

            <div
              className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1"
              role="group"
              aria-label="Card or concise view layout"
            >
              <button
                type="button"
                aria-pressed={viewDensity === "card"}
                aria-label="Card grid view"
                title="Card grid view"
                onClick={() => setViewDensity("card")}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center ${
                  viewDensity === "card"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={viewDensity === "concise"}
                aria-label="Concise list view"
                title="Concise list view"
                onClick={() => setViewDensity("concise")}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center ${
                  viewDensity === "concise"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => openAccountDrawer("hub")}
              title="Customize homepage modules"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-2.5 py-2 text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
              <span>Hub</span>
            </button>
          </div>
        </div>

        {/* Trending Now Strip: Cross-Source Buzz + Live Reader Clicks (respects Customize Hub toggle) */}
        {hubLayout.showTrending && topTrendingItems.length > 0 && (() => {
          const showTrendingStrip = filtersHydrated && sortBy !== "trending";
          return (
            <div
              aria-hidden={!showTrendingStrip}
              className={`grid ${
                filtersHydrated
                  ? "transition-[grid-template-rows,opacity,margin] duration-300 ease-out"
                  : ""
              } ${
                showTrendingStrip
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0 !mt-0 pointer-events-none"
              }`}
            >
              <div className="overflow-hidden">
                <section
                  aria-labelledby="trending-now-heading"
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                      <TrendingUp className="w-4 h-4" aria-hidden="true" />
                      <span id="trending-now-heading">Trending Now</span>
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      What readers &amp; food feeds are buzzing about right now
                    </span>
                  </div>

                  <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar -mx-1 px-1 sm:mx-0 sm:px-0 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-1 sm:pb-0">
                    {topTrendingItems.map(({ item, metrics }) => {
                      const recency = formatRelativeRecency(
                        item.publishedAt,
                        nowMs,
                        item.publishedFormatted
                      );
                      return (
                        <button
                          key={`trend-${item.id}`}
                          type="button"
                          tabIndex={showTrendingStrip ? 0 : -1}
                          onClick={() => openArticleModal(item, "trending-strip")}
                          className="w-[78vw] max-w-[280px] sm:w-auto sm:max-w-none shrink-0 snap-start group text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] p-3 flex flex-col justify-between transition-colors cursor-pointer"
                        >
                          <div className="space-y-2 w-full">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <BrandLogo
                                  slug={item.brandSlug}
                                  name={item.brand}
                                  size="sm"
                                />
                                <span className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                                  {item.brand}
                                </span>
                              </div>
                              <span className="shrink-0 rounded-full bg-[#c2410c]/12 px-2 py-0.5 text-[10px] font-extrabold text-[var(--accent-brand)] whitespace-nowrap">
                                {metrics.reasonLabel}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug">
                              {item.isCrossover && (
                                <span className="inline-flex items-center gap-0.5 mr-1.5 align-middle rounded bg-gradient-to-r from-fuchsia-600 to-violet-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white">
                                  <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                                  Crossover
                                </span>
                              )}
                              {item.title}
                            </p>
                          </div>
                          <div className="pt-2 mt-2 w-full border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                            <span className="truncate font-medium">{item.sourceName}</span>
                            <span className="inline-flex items-center gap-1 shrink-0 font-semibold">
                              <time dateTime={item.publishedAt}>{recency.short}</time>
                              <MessageSquare className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                              {metrics.comments > 0 && (
                                <span className="text-[var(--text-primary)]">{metrics.comments}</span>
                              )}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-1 border-t border-[var(--border-subtle)] flex justify-end">
                    <button
                      type="button"
                      tabIndex={showTrendingStrip ? 0 : -1}
                      onClick={() => {
                        applyUserSort("trending");
                        trackFeedFilterSelect({ filterKind: "sort", filterValue: "trending" });
                        window.requestAnimationFrame(() => {
                          document
                            .getElementById("feed")
                            ?.scrollIntoView({ behavior: "smooth", block: "start" });
                        });
                      }}
                      className="text-xs font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      Sort feed by Trending
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </section>
              </div>
            </div>
          );
        })()}

        <search className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3.5 shadow-xs space-y-2.5">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex flex-col lg:flex-row lg:items-center gap-2"
          >
            {/* Keyword Search + Mobile Filters Toggle */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0">
                <label htmlFor="feed-search" className="sr-only">
                  Search fast food news, brands, or flavors
                </label>
                <Search
                  className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="feed-search"
                  type="text"
                  inputMode="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search menu drops, chains, snacks..."
                  className="theme-input w-full rounded-xl border pl-9 pr-10 py-2 text-sm focus:outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      clearFilterQueryParams();
                      setSearchQuery("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className="absolute right-2 top-1/2 -translate-y-1/2 z-10 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <kbd
                    aria-hidden="true"
                    title="Press / or ⌘K to search"
                    className="hidden lg:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-secondary)] pointer-events-none"
                  >
                    /
                  </kbd>
                )}
              </div>

              {filtersHydrated && followedBrands.length > 0 && (
                <button
                  type="button"
                  aria-pressed={onlyFollowing}
                  aria-label="Filter by followed brands"
                  onClick={() => {
                    clearFilterQueryParams();
                    const next = !onlyFollowing;
                    setOnlyFollowing(next);
                    if (next) setSelectedBrandSlug("all");
                  }}
                  className={`lg:hidden inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-extrabold shrink-0 cursor-pointer transition-colors ${
                    onlyFollowing
                      ? "bg-[var(--accent-brand)] text-white shadow-xs"
                      : "border border-[var(--accent-brand)]/40 bg-[var(--accent-brand)]/8 text-[var(--accent-brand)]"
                  }`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${onlyFollowing ? "fill-current" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{followedBrands.length}</span>
                </button>
              )}

              <button
                type="button"
                aria-expanded={mobileFiltersOpen}
                onClick={() => setMobileFiltersOpen((prev) => !prev)}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                Filters
                {(() => {
                  const activeCount = [
                    onlyFollowing,
                    selectedBrandSlug !== "all",
                    selectedType !== "All",
                    onlyCrossovers,
                    timeRange !== "all",
                    selectedCategory !== "All Categories",
                    selectedSourceId !== "all",
                  ].filter(Boolean).length;
                  return activeCount > 0 ? (
                    <span className="rounded-full bg-[var(--accent-brand)] text-white px-1.5 py-0.5 text-[10px] leading-none">
                      {activeCount}
                    </span>
                  ) : null;
                })()}
              </button>
            </div>

            {/* Unified Compact Controls Row (Brand, Type, Recency, Crossovers, More Filters) */}
            <div
              className={`${
                mobileFiltersOpen ? "grid" : "hidden"
              } lg:flex grid-cols-2 sm:grid-cols-3 items-center gap-2 shrink-0`}
            >
              {/* Brand */}
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="brand-filter" className="sr-only">
                  Filter by Brand or Chain
                </label>
                <select
                  id="brand-filter"
                  value={selectedBrandSlug}
                  onChange={(e) => {
                    const val = e.target.value;
                    clearFilterQueryParams();
                    setSelectedBrandSlug(val);
                    trackBrandFilter(val);
                  }}
                  className="theme-input appearance-none w-full lg:w-44 rounded-xl border px-3 py-2 text-xs font-bold focus:outline-none cursor-pointer"
                >
                  <option value="all">All Brands</option>
                  {followedSet.size > 0 &&
                    brandDropdownOptions.some(([slug]) => followedSet.has(slug)) && (
                      <optgroup label="★ Following">
                        {brandDropdownOptions
                          .filter(([slug]) => followedSet.has(slug))
                          .map(([slug, label]) => (
                            <option key={`fol-${slug}`} value={slug}>
                              ★ {label}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  {followedSet.size > 0 &&
                  brandDropdownOptions.some(([slug]) => followedSet.has(slug)) ? (
                    <optgroup label="All Brands">
                      {brandDropdownOptions
                        .filter(([slug]) => !followedSet.has(slug))
                        .map(([slug, label]) => (
                          <option key={slug} value={slug}>
                            {label}
                          </option>
                        ))}
                    </optgroup>
                  ) : (
                    brandDropdownOptions.map(([slug, label]) => (
                      <option key={slug} value={slug}>
                        {label}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Post Type */}
              <div>
                <label htmlFor="type-filter" className="sr-only">
                  Filter by post type
                </label>
                <select
                  id="type-filter"
                  value={selectedType}
                  onChange={(e) => {
                    const val = e.target.value as "All" | ArticleType;
                    clearFilterQueryParams();
                    setSelectedType(val);
                    trackFeedFilterSelect({ filterKind: "type", filterValue: val });
                  }}
                  className="theme-input appearance-none w-full lg:w-auto lg:min-w-[11rem] rounded-xl border pl-3 pr-8 py-2 text-xs font-bold focus:outline-none cursor-pointer"
                >
                  {ARTICLE_TYPES.map((type) => {
                    const count =
                      type === "All"
                        ? allUnifiedItems.length
                        : typeCountsMap.get(type) || 0;
                    const label =
                      type === "All"
                        ? "All Types"
                        : type === "News"
                        ? "News"
                        : `${type}s`;
                    return (
                      <option key={type} value={type}>
                        {label} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Recency */}
              <div>
                <label htmlFor="time-filter" className="sr-only">
                  Filter by recency
                </label>
                <select
                  id="time-filter"
                  value={timeRange}
                  onChange={(e) => {
                    const val = e.target.value as TimeRange;
                    setTimeRange(val);
                    trackFeedFilterSelect({
                      filterKind: "time_range",
                      filterValue: val,
                    });
                  }}
                  className="theme-input appearance-none w-full lg:w-auto lg:min-w-[10.5rem] rounded-xl border pl-3 pr-8 py-2 text-xs font-bold focus:outline-none cursor-pointer"
                >
                  <option value="all">All Time ({timeRangeCounts.all})</option>
                  <option value="week">Last 7 Days ({timeRangeCounts.week})</option>
                  <option value="day">Last 24h ({timeRangeCounts.day})</option>
                </select>
              </div>

              {/* Following Quick Toggle */}
              <button
                type="button"
                aria-pressed={onlyFollowing}
                onClick={() => {
                  clearFilterQueryParams();
                  const next = !onlyFollowing;
                  setOnlyFollowing(next);
                  if (next) setSelectedBrandSlug("all");
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                  onlyFollowing
                    ? "bg-[var(--accent-brand)] text-white shadow-xs"
                    : "border border-[var(--accent-brand)]/40 bg-[var(--accent-brand)]/8 text-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/15"
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 shrink-0 ${onlyFollowing ? "fill-current" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  Following{followedBrands.length > 0 ? ` (${followedBrands.length})` : ""}
                </span>
              </button>

              {/* Crossovers Quick Toggle */}
              {crossoverCount > 0 && (
                <button
                  type="button"
                  aria-pressed={onlyCrossovers}
                  onClick={() => {
                    clearFilterQueryParams();
                    const next = !onlyCrossovers;
                    setOnlyCrossovers(next);
                    trackFeedFilterSelect({
                      filterKind: "type",
                      filterValue: next ? "Crossover" : "All",
                    });
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                    onlyCrossovers
                      ? "bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white shadow-xs"
                      : "border border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300 hover:bg-fuchsia-500/20"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Crossovers</span>
                </button>
              )}

              {/* Categories & Sources Drawer Toggle */}
              <button
                type="button"
                aria-expanded={showMoreFilters}
                onClick={() => setShowMoreFilters((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  showMoreFilters || activeAdvancedFilterCount > 0
                    ? "border-[var(--accent-brand)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  More{activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ""}
                </span>
                {showMoreFilters ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
          </form>

          {/* Dietary & Alt-Milk Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <DietaryPreferencesPicker
              variant="inline"
              filterActive={onlyMyDietary}
              onFilterActiveChange={(next) => {
                clearFilterQueryParams();
                setOnlyMyDietary(next);
              }}
              matchCount={dietaryMatchFeedCount}
            />
          </div>

          {/* Active Filter Chips (only shown when a filter is active) */}
          {(feedMode === "editorial" ||
            selectedType !== "All" ||
            onlyCrossovers ||
            onlyMyDietary ||
            timeRange !== "all" ||
            selectedCategory !== "All Categories" ||
            selectedBrandSlug !== "all" ||
            selectedSourceId !== "all" ||
            searchQuery.trim() !== "") && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-[var(--text-secondary)]">
                  {filteredItems.length} {filteredItems.length === 1 ? "result" : "results"}:
                </span>
                {selectedBrandSlug !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedBrandSlug("all")}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-bold text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
                  >
                    <span>
                      {brandDropdownOptions.find(([s]) => s === selectedBrandSlug)?.[1] ||
                        selectedBrandSlug}
                    </span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {selectedType !== "All" && (
                  <button
                    type="button"
                    onClick={() => setSelectedType("All")}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-bold text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
                  >
                    <span>{selectedType}</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {onlyCrossovers && (
                  <button
                    type="button"
                    onClick={() => setOnlyCrossovers(false)}
                    className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/15 px-2.5 py-0.5 font-bold text-fuchsia-700 dark:text-fuchsia-300 hover:opacity-80 cursor-pointer"
                  >
                    <span>Crossovers</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {onlyMyDietary && (
                  <button
                    type="button"
                    onClick={() => setOnlyMyDietary(false)}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-800 dark:text-emerald-300 hover:opacity-80 cursor-pointer"
                  >
                    <span>My Dietary Filter</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {timeRange !== "all" && (
                  <button
                    type="button"
                    onClick={() => setTimeRange("all")}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-bold text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
                  >
                    <span>{timeRange === "day" ? "Last 24h" : "Last 7 Days"}</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {selectedCategory !== "All Categories" && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("All Categories")}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-bold text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
                  >
                    <span>{selectedCategory}</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {selectedSourceId !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedSourceId("all")}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-bold text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
                  >
                    <span>
                      {liveFeed.sources.find((s) => s.id === selectedSourceId)?.name ||
                        selectedSourceId}
                    </span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={resetFilters}
                className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Reset all
              </button>
            </div>
          )}

          {/* Collapsible Advanced Filters: Categories & Live Feed Sources */}
          {showMoreFilters && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-4">
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                  Food Categories
                </p>
                <div className="tag-list" role="group" aria-label="Filter by food category">
                  {CATEGORIES.map((category) => {
                    const isActive = selectedCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setSelectedCategory(category);
                          trackFeedFilterSelect({ filterKind: "category", filterValue: category });
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[var(--accent-brand)] text-white"
                            : "bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                  Live Sources ({liveFeed.sources.length} feeds)
                </p>
                <div className="tag-list" role="group" aria-label="Filter by syndicated feed source">
                  <button
                    type="button"
                    aria-pressed={selectedSourceId === "all" && feedMode !== "editorial"}
                    onClick={() => {
                      setFeedMode("unified");
                      setSelectedSourceId("all");
                      trackFeedFilterSelect({ filterKind: "source", filterValue: "all" });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      selectedSourceId === "all" && feedMode !== "editorial"
                        ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:opacity-85"
                    }`}
                  >
                    All Sources ({liveFeed.items.length})
                  </button>

                  {liveFeed.sources
                    .filter((src) => src.count > 0)
                    .map((src) => {
                      const isSelected = selectedSourceId === src.id && feedMode !== "editorial";
                      return (
                        <button
                          key={src.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            const nextVal = isSelected ? "all" : src.id;
                            setFeedMode("unified");
                            setSelectedSourceId(nextVal);
                            trackFeedFilterSelect({ filterKind: "source", filterValue: nextVal });
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[var(--accent-brand)] text-white"
                              : "bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              src.status === "ok" ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                            aria-hidden="true"
                          />
                          <span>{src.name}</span>
                          <span className="opacity-75">({src.count})</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </search>

        {/* Responsive Subgrid Card Feed or Coming Soon State */}
        {isViewingEditorialOnly ? (
          <div className="rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 sm:p-14 text-center space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-strong)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Coming Soon
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-[var(--text-primary)]">
              Original BrandBite Reviews Are Coming Soon
            </h3>
            <p className="text-sm text-[var(--text-secondary)] max-w-xl mx-auto leading-relaxed">
              We never publish fabricated taste tests or fake ratings. Check back soon for our first hands-on fast-food, diner, and snack reviews — or browse {liveFeed.items.length} real dispatches on the Live Wire right now.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-brand)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--accent-brand-hover)] transition-colors cursor-pointer"
              >
                Browse {liveFeed.items.length} Live Wire Dispatches
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          onlyFollowing ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 sm:p-10 text-center space-y-4">
              <div className="w-11 h-11 mx-auto rounded-full bg-[var(--accent-brand)]/12 text-[var(--accent-brand)] flex items-center justify-center">
                <Star className="w-5 h-5 fill-current" aria-hidden="true" />
              </div>
              <div className="space-y-1.5 max-w-lg mx-auto">
                <h3 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
                  {followedBrands.length === 0
                    ? "Build your personal BrandBite feed"
                    : "Quiet stretch for your followed brands"}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {followedBrands.length === 0
                    ? "Tap a few favorites below to see their menu drops, deals, and crossovers in one place — no sign-in required to start!"
                    : "None of your followed brands match the current filters right now. Follow a few more favorites below or hop back to the full Live Feed."}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1 max-w-xl mx-auto">
                {HOME_FOLLOW_STARTERS.filter(
                  (b) => !followedSet.has(b.slug)
                ).map((b) => (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => void toggleFollowBrand(b.slug)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-3 py-1.5 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                    Follow {b.name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {followedBrands.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openAccountDrawer("brands")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] cursor-pointer"
                  >
                    Manage My Brands ({followedBrands.length})
                  </button>
                )}
                <Link
                  href="/brands"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)]"
                >
                  Browse All {BRANDS.length} Brands →
                </Link>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-white hover:bg-[var(--accent-brand-hover)] cursor-pointer"
                >
                  Show Full Live Feed
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center space-y-3">
              <p className="text-lg font-bold text-[var(--text-primary)]">
                No matching fast-food posts or snack dispatches found.
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                Try clearing one of your active source, brand, category, or search filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--accent-brand-hover)] cursor-pointer"
              >
                Show All Dispatches
              </button>
            </div>
          )
        ) : viewDensity === "concise" ? (
          (() => {
            const chunks = liveOnly
              ? [
                  visibleItems.slice(0, 18),
                  visibleItems.slice(18, 36),
                  visibleItems.slice(36),
                ].filter((c) => c.length > 0)
              : [visibleItems];

            return (
              <div className="space-y-6">
                {chunks.map((chunk, chunkIdx) => (
                  <React.Fragment key={`concise-chunk-${chunkIdx}`}>
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden shadow-xs">
                      {chunk.map((item) => {
              const recency = formatRelativeRecency(
                item.publishedAt,
                nowMs,
                item.publishedFormatted
              );
              const normalizedId = item.id.toLowerCase();
              const itemUpvotes = upvoteCounts[normalizedId] || 0;
              const isUpvoted = userUpvotedIds.has(normalizedId);
              const isUpvoting = upvotingIds.has(normalizedId);
              const discussionKey = (
                item.editorialArticle?.slug || toDiscussionSlug(item.id)
              ).toLowerCase();
              const itemComments = allCommentCounts[discussionKey] || 0;
              const isFollowedRow =
                followedSet.size > 0 &&
                matchesFollowedBrand(
                  {
                    brandSlug: item.brandSlug,
                    crossoverBrandSlugs: item.crossoverBrandSlugs,
                    tags: item.editorialArticle?.tags || item.wireItem?.tags,
                  },
                  followedSet
                );
              const isSightingRow = item.kind === "sighting";
              return (
                <article
                  key={item.id}
                  data-card-id={item.id}
                  onClick={isSightingRow ? undefined : () => openArticleModal(item)}
                  className={`px-4 sm:px-5 py-3.5 sm:py-4 hover:bg-[var(--bg-muted-card)] transition-colors flex items-start justify-between gap-3 sm:gap-4 ${
                    isSightingRow ? "" : "cursor-pointer"
                  }`}
                >
                  <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
                    <div className="pt-0.5 shrink-0">
                      <BrandLogo
                        slug={item.brandSlug}
                        name={item.brand}
                        size="md"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] mb-1">
                        <span className="px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                          {item.type}
                        </span>
                        {isFollowedRow && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider text-[10px] bg-[var(--accent-brand)]/12 text-[var(--accent-brand)] border border-[var(--accent-brand)]/35">
                            <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                            Following
                          </span>
                        )}
                        {item.isCrossover && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider text-[10px] bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white">
                            <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                            Crossover
                          </span>
                        )}
                        <span className="font-bold text-[var(--text-primary)] truncate">
                          {item.isCrossover && item.crossoverBrands && item.crossoverBrands.length >= 2
                            ? item.crossoverBrands.join(" × ")
                            : item.brand}
                        </span>
                        <span className="text-[var(--text-secondary)]">•</span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: item.sourceBadgeColor }}
                        >
                          {item.sourceName}
                        </span>
                        {dietaryHydrated && dietaryPrefs.length > 0 && (
                          <DietaryMatchBadges
                            tags={getFeedItemDietaryTags(item)}
                            userPrefs={dietaryPrefs}
                            onlyWhenUserMatches
                            maxBadges={2}
                          />
                        )}
                      </div>
                      <h3 className="text-sm sm:text-[15px] font-extrabold text-[var(--text-primary)] leading-snug line-clamp-2">
                        {isSightingRow ? (
                          <span>{item.title}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openArticleModal(item);
                            }}
                            className="text-left hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                          >
                            {item.title}
                          </button>
                        )}
                      </h3>
                      {item.excerpt && (
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-1 mt-1">
                          {item.excerpt}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 sm:gap-2.5 shrink-0 pt-0.5 text-[11px] sm:text-xs text-[var(--text-secondary)]">
                    <time
                      dateTime={item.publishedAt}
                      title={item.publishedFormatted}
                      className={`font-semibold whitespace-nowrap ${
                        recency.isRecent
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      <span className="sm:hidden">{recency.short}</span>
                      <span className="hidden sm:inline">{recency.full}</span>
                    </time>
                    {!isSightingRow && itemComments > 0 && (
                      <span
                        aria-label={`${itemComments} comments`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-2 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                      >
                        <MessageSquare className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                        <span>{itemComments}</span>
                      </span>
                    )}
                    {!isSightingRow && (
                      <button
                        type="button"
                        disabled={isUpvoting}
                        aria-pressed={isUpvoted}
                        aria-label={isUpvoted ? `Remove upvote from ${item.title}` : `Upvote ${item.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleUpvote(item.id, item);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                          isUpvoted
                            ? "bg-[var(--accent-brand)] text-white"
                            : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                        }`}
                      >
                        <ArrowUp className="w-3 h-3" aria-hidden="true" />
                        <span>{itemUpvotes}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
                      })}
                    </div>
                    {liveOnly && chunkIdx === 0 && visibleItems.length >= 18 && (
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]/60 p-4 sm:p-5">
                        <InlinePollsSection
                          sectionId="live-infeed-polls-concise"
                          limit={2}
                          heading="Quick Break — Vote in This Week’s Polls"
                          subtitle="Fresh unvoted polls picked for you — instant results, no sign-in needed."
                        />
                      </div>
                    )}
                    {liveOnly && chunkIdx === 1 && visibleItems.length >= 36 && (
                      <SpecialsOnNow
                        compact
                        latestByBrand={specialsLatestByBrand}
                        lastSyncedAt={liveFeed.lastSyncedAt}
                      />
                    )}
                  </React.Fragment>
                ))}
              </div>
            );
          })()
        ) : (
          (() => {
            const chunks = liveOnly
              ? [
                  visibleItems.slice(0, 18),
                  visibleItems.slice(18, 36),
                  visibleItems.slice(36),
                ].filter((c) => c.length > 0)
              : [visibleItems];

            return (
              <div className="space-y-8">
                {chunks.map((chunk, chunkIdx) => {
                  const chunkOffset = chunkIdx === 0 ? 0 : chunkIdx === 1 ? 18 : 36;
                  return (
                    <React.Fragment key={`card-chunk-${chunkIdx}`}>
                      <div className="card-grid">
                        {chunk.map((item, localIdx) => {
                          const idx = chunkOffset + localIdx;
              const hasValidImage = Boolean(item.image && !brokenImageIds.has(item.id));
              const isFollowedCard =
                followedSet.size > 0 &&
                matchesFollowedBrand(
                  {
                    brandSlug: item.brandSlug,
                    crossoverBrandSlugs: item.crossoverBrandSlugs,
                    tags: item.editorialArticle?.tags || item.wireItem?.tags,
                  },
                  followedSet
                );

              return (
                <React.Fragment key={item.id}>
                  <article
                    data-card-id={item.id}
                    className={`card ${hasValidImage ? "has-image" : ""} ${
                      item.kind === "editorial"
                        ? "border-l-4 border-l-[var(--accent-brand)]"
                        : ""
                    } ${item.isCrossover ? "ring-1 ring-fuchsia-500/35" : ""}`}
                  >
                  {/* Region 1: Media (article photo when available; crisp BrandLogo banner fallback so Subgrid never leaves a blank void) */}
                  {hasValidImage && item.image ? (
                    <img
                      src={item.image}
                      alt={item.imageAlt}
                      width={800}
                      height={500}
                      loading="lazy"
                      decoding="async"
                      onError={() => markImageBroken(item.id)}
                    />
                  ) : (
                    <BrandCardBanner
                      brandSlug={item.brandSlug}
                      brandName={item.brand}
                      category={item.category}
                    />
                  )}

                  {/* Region 2: Header (direct <header> child with primary .card-link inside heading) */}
                  <header className="px-5 pt-4 pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md font-bold uppercase tracking-wider text-[11px] bg-[var(--bg-subtle)] text-[var(--accent-brand)] border border-[var(--border-strong)]">
                          {item.sightingItem
                            ? item.sightingItem.sightingType
                            : item.editorialArticle?.review
                            ? `${item.editorialArticle.review.rating.toFixed(1)}/10 • ${item.editorialArticle.review.verdict}`
                            : item.type}
                        </span>
                        {isFollowedCard && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider text-[11px] bg-[var(--accent-brand)]/12 text-[var(--accent-brand)] border border-[var(--accent-brand)]/35">
                            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                            Following
                          </span>
                        )}
                        {item.isCrossover && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider text-[11px] bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white shadow-xs">
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            Crossover
                          </span>
                        )}
                        <span
                          className="px-2 py-0.5 rounded-md font-bold text-[11px] text-white"
                          style={{ backgroundColor: item.sourceBadgeColor }}
                        >
                          {item.sourceName}
                        </span>
                        {dietaryHydrated && dietaryPrefs.length > 0 && (
                          <DietaryMatchBadges
                            tags={getFeedItemDietaryTags(item)}
                            userPrefs={dietaryPrefs}
                            onlyWhenUserMatches
                            maxBadges={2}
                          />
                        )}
                      </div>
                      <time
                        dateTime={item.publishedAt}
                        className="text-[var(--text-secondary)] font-medium"
                      >
                        {item.publishedFormatted}
                      </time>
                    </div>

                    <h3 className="text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                      {item.kind === "sighting" ? (
                        <span>{item.title}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openArticleModal(item)}
                          className="card-link text-left hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                        >
                          {item.title}
                        </button>
                      )}
                    </h3>
                  </header>

                  {/* Region 3: Content (Option A inline expandable Original body / wire Quick Preview + category bar) */}
                  <div className="px-5 py-2 flex flex-col justify-between gap-3">
                    <CardArticleBody
                      editorialArticle={item.editorialArticle}
                      excerpt={item.excerpt}
                      wireUrl={item.kind === "wire" ? item.href : undefined}
                      sourceName={item.sourceName}
                    />

                    <div className="rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] p-3 flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                        <Flame
                          className="w-3.5 h-3.5 text-[var(--accent-brand)]"
                          aria-hidden="true"
                        />
                        {item.category}
                      </span>
                      {item.sightingItem ? (
                        <span className="inline-flex items-center gap-2 font-semibold truncate max-w-[170px]">
                          {item.sightingItem.price && (
                            <span className="text-[var(--text-primary)] font-bold">
                              {item.sightingItem.price}
                            </span>
                          )}
                          {item.sightingItem.location ? (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {item.sightingItem.location}
                            </span>
                          ) : (
                            <span>{item.sightingItem.sightingType}</span>
                          )}
                        </span>
                      ) : item.isCrossover && item.crossoverBrands && item.crossoverBrands.length >= 2 ? (
                        <span className="inline-flex items-center gap-1 font-bold text-fuchsia-700 dark:text-fuchsia-300 truncate max-w-[190px]">
                          <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{item.crossoverBrands.join(" × ")}</span>
                        </span>
                      ) : (
                        <span className="truncate max-w-[140px]">
                          Live Wire Dispatch
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Region 4: Footer (direct <footer> child with elevated independent controls) */}
                  <footer className="px-5 py-3.5 mt-2 border-t border-[var(--border-subtle)] bg-[var(--bg-muted-card)] flex items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                      {item.isCrossover &&
                      item.crossoverBrandSlugs &&
                      item.crossoverBrandSlugs.length >= 2 ? (
                        item.crossoverBrandSlugs.slice(0, 3).map((slug, idx) => (
                          <button
                            key={slug}
                            type="button"
                            onClick={() => {
                              trackBrandFilter(slug);
                              setSelectedBrandSlug(slug);
                            }}
                            className={`font-bold px-2 py-1 rounded-md transition-opacity hover:opacity-85 cursor-pointer truncate max-w-[110px] ${
                              idx === 0
                                ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                                : "bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300"
                            }`}
                          >
                            {item.crossoverBrands?.[idx] || slug}
                          </button>
                        ))
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            trackBrandFilter(item.brandSlug);
                            setSelectedBrandSlug(item.brandSlug);
                          }}
                          className="font-bold text-[var(--text-primary)] bg-[var(--bg-subtle)] hover:opacity-85 px-2.5 py-1 rounded-md transition-opacity cursor-pointer truncate max-w-[140px]"
                        >
                          {item.brand}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.kind !== "sighting" && (() => {
                        const normalizedId = item.id.toLowerCase();
                        const itemUpvotes = upvoteCounts[normalizedId] || 0;
                        const isUpvoted = userUpvotedIds.has(normalizedId);
                        const isUpvoting = upvotingIds.has(normalizedId);
                        const discussionKey = (
                          item.editorialArticle?.slug || toDiscussionSlug(item.id)
                        ).toLowerCase();
                        const itemComments = allCommentCounts[discussionKey] || 0;
                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => openArticleModal(item)}
                              aria-label={
                                itemComments > 0
                                  ? `${itemComments} comments on ${item.title}`
                                  : `Comment on ${item.title}`
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                              <span>{itemComments}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isUpvoting}
                              aria-pressed={isUpvoted}
                              aria-label={isUpvoted ? `Remove upvote from ${item.title}` : `Upvote ${item.title}`}
                              onClick={() => handleToggleUpvote(item.id, item)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                                isUpvoted
                                  ? "bg-[var(--accent-brand)] text-white"
                                  : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                              }`}
                            >
                              <ArrowUp className="w-3 h-3" aria-hidden="true" />
                              <span>{itemUpvotes}</span>
                            </button>
                          </>
                        );
                      })()}

                      {item.sightingItem ? (
                        <span className="font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                          Spotted by {item.sightingItem.spottedBy}
                        </span>
                      ) : item.kind === "editorial" ? (
                        <Link
                          href={item.href}
                          onClick={() => recordCardClick(item.id, item.brandSlug)}
                          className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
                        >
                          Read
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      ) : (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            recordCardClick(item.id, item.brandSlug);
                            trackOutboundDispatch({
                              title: item.title,
                              brand: item.brand,
                              sourceName: item.sourceName,
                              url: item.href,
                            });
                          }}
                          className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
                        >
                          Source
                          <span className="sr-only"> for {item.title}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </footer>
                </article>
                {idx === 4 && <SponsoredFeedCard slotId="home_feed_pos_6" />}
              </React.Fragment>
              );
                        })}
                        {chunkIdx === 0 && filteredItems.length > 0 && filteredItems.length <= 4 && (
                          <SponsoredFeedCard slotId="home_feed_pos_6" />
                        )}
                      </div>
                      {liveOnly && chunkIdx === 0 && visibleItems.length >= 18 && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]/60 p-4 sm:p-5">
                          <InlinePollsSection
                            sectionId="live-infeed-polls-cards"
                            limit={2}
                            heading="Quick Break — Vote in This Week’s Polls"
                            subtitle="Fresh unvoted polls picked for you — instant results, no sign-in needed."
                          />
                        </div>
                      )}
                      {liveOnly && chunkIdx === 1 && visibleItems.length >= 36 && (
                        <SpecialsOnNow
                          compact
                          latestByBrand={specialsLatestByBrand}
                          lastSyncedAt={liveFeed.lastSyncedAt}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })()
        )}

        {/* Show More Pagination */}
        {!isViewingEditorialOnly && displayItems.length > visibleCount && (
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 24)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] shadow-xs transition-colors cursor-pointer"
            >
              Show More Dispatches ({displayItems.length - visibleCount} remaining)
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs text-[var(--text-secondary)]">
              Showing {visibleItems.length} of {displayItems.length}
            </span>
          </div>
        )}

        {/* End-of-filtered-results prompt before lower page sections */}
        {!isViewingEditorialOnly &&
          displayItems.length <= visibleCount &&
          Boolean(
            searchQuery.trim() ||
              onlyFollowing ||
              onlyCrossovers ||
              onlyMyDietary ||
              selectedCategory !== "All Categories" ||
              selectedBrandSlug !== "all" ||
              selectedSourceId !== "all" ||
              timeRange !== "all" ||
              selectedType !== (initialType || "All")
          ) && (
            <FilteredEndPrompt
              shownCount={displayItems.length}
              totalCount={
                initialType
                  ? allUnifiedItems.filter((i) => i.type === initialType).length
                  : allUnifiedItems.length
              }
              itemNoun={initialType === "Deal" ? "deals" : "dispatches"}
              onReset={resetFilters}
            />
          )}
      </section>

      {/* A–Z Brand Directory Preview & FAQ (homepage only) */}
      {!liveOnly && (
        <>
          <section
            id="brands-directory"
        aria-labelledby="brands-directory-heading"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent-brand)] flex items-center gap-1.5">
              <Building2 className="w-4 h-4" aria-hidden="true" />
              Index of Chains &amp; Snack Makers
            </span>
            <h2
              id="brands-directory-heading"
              className="section-headline font-black text-[var(--text-primary)] mt-1"
            >
              A–Z Brand &amp; Chain Directory
            </h2>
          </div>
          <Link
            href="/brands"
            className="text-sm font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
          >
            Open Full Directory Page
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Alphabet Filter Strip */}
        <div className="tag-list" role="group" aria-label="Filter brands by first letter">
          {availableLetters.map((letter) => {
            const active = selectedLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedLetter(letter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:opacity-85"
                }`}
              >
                {letter === "ACTIVE"
                  ? "Most Active (20)"
                  : letter === "ALL"
                  ? "All Brands"
                  : letter}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {visibleBrands.map((brand) => {
            const count = brandCountsMap.get(brand.slug) || 0;
            const isSelected = selectedBrandSlug === brand.slug;
            return (
              <div
                key={brand.slug}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isSelected
                    ? "border-[var(--accent-brand)] bg-[var(--bg-subtle)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      {brand.segment}
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                      {count} live {count === 1 ? "post" : "posts"}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-[var(--text-primary)] mt-1">
                    {brand.name}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                    {brand.signatureItem}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      trackBrandFilter(brand.slug);
                      setFeedMode("unified");
                      setSelectedBrandSlug(brand.slug);
                      document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="text-xs font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
                  >
                    {count > 0 ? `Filter ${brand.name} (${count})` : `Check ${brand.name}`}
                  </button>
                  <Link
                    href={`/brands/${brand.slug}`}
                    className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Brand Page →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
        </>
      )}

      {(() => {
        const baseNavList =
          modalNavSnapshot && modalNavSnapshot.length > 0
            ? modalNavSnapshot
            : modalSource === "trending-strip"
            ? topTrendingItems.map((t) => t.item)
            : modalSource === "for-you-strip"
            ? forYouSpotlightItems
            : displayItems.filter((i) => i.kind !== "sighting");
        const navList = baseNavList;
        const activeIdx = activeModalItem
          ? navList.findIndex((i) => i.id === activeModalItem.id)
          : -1;
        const hasPrev = activeIdx > 0;
        const hasNext = activeIdx >= 0 && activeIdx < navList.length - 1;

        return (
          <ArticleActionModal
            item={activeModalItem}
            onClose={() => closeArticleModal(false)}
            user={googleUser}
            upvoteCount={
              activeModalItem
                ? upvoteCounts[activeModalItem.id.toLowerCase()] || 0
                : 0
            }
            hasUpvoted={
              activeModalItem
                ? userUpvotedIds.has(activeModalItem.id.toLowerCase())
                : false
            }
            upvoting={
              activeModalItem
                ? upvotingIds.has(activeModalItem.id.toLowerCase())
                : false
            }
            onToggleUpvote={(id) => handleToggleUpvote(id)}
            onOutboundRead={(modalItem) => {
              recordCardClick(modalItem.id, modalItem.brandSlug);
              trackOutboundDispatch({
                title: modalItem.title,
                brand: modalItem.brand,
                sourceName: modalItem.sourceName,
                url: modalItem.href,
              });
            }}
            hasPrev={hasPrev}
            hasNext={hasNext}
            positionLabel={
              activeIdx >= 0 ? `${activeIdx + 1} / ${navList.length}` : undefined
            }
            preloadImages={[
              hasPrev ? navList[activeIdx - 1]?.image : null,
              hasNext ? navList[activeIdx + 1]?.image : null,
            ]}
            onPrev={
              hasPrev
                ? () => {
                    const target = navList[activeIdx - 1];
                    openArticleModal(target, modalSource, { preserveSnapshot: true });
                    if (modalSource === "feed") {
                      window.requestAnimationFrame(() => scrollCardIntoView(target.id));
                    }
                  }
                : undefined
            }
            onNext={
              hasNext
                ? () => {
                    const nextIdx = activeIdx + 1;
                    const target = navList[nextIdx];
                    if (modalSource === "feed") {
                      const actualDisplayIdx = displayItems.findIndex(
                        (d) => d.id === target.id
                      );
                      if (actualDisplayIdx >= visibleCount) {
                        setVisibleCount((c) => Math.max(c, actualDisplayIdx + 6));
                      }
                    }
                    openArticleModal(target, modalSource, { preserveSnapshot: true });
                    if (modalSource === "feed") {
                      window.requestAnimationFrame(() => {
                        window.requestAnimationFrame(() => scrollCardIntoView(target.id));
                      });
                    }
                  }
                : undefined
            }
          />
        );
      })()}

      {/* Desktop Floating Back-to-Top Pill */}
      <button
        type="button"
        onClick={() => {
          const target = liveOnly ? null : document.getElementById("feed");
          if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }}
        aria-label="Back to top of feed"
        className={`hidden md:inline-flex items-center gap-1.5 fixed bottom-6 right-6 z-30 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-extrabold text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] shadow-lg transition-all duration-200 cursor-pointer ${
          showBackToTop && !activeModalItem
            ? "opacity-100 translate-y-0"
            : "opacity-0 translate-y-3 pointer-events-none"
        }`}
      >
        <ArrowUp className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
        <span>Top</span>
      </button>
    </div>
  );
}
