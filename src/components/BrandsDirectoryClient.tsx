"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ARTICLES, BRANDS, BrandInfo } from "@/data/articles";
import { getBrandCatalog, hasBrandCatalog } from "@/data/brand-catalogs";
import type { LiveFeedItem } from "@/data/live-feed-types";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";
import { BrandCardBanner } from "@/components/BrandCardBanner";
import { FollowBrandButton } from "@/components/FollowBrandButton";
import {
  DietaryMatchBadges,
  DietaryPreferencesPicker,
} from "@/components/DietaryFilterBar";
import { FilteredEndPrompt } from "@/components/FilteredEndPrompt";
import { SearchParamsSync } from "@/components/SearchParamsSync";
import { usePersonalization } from "@/lib/personalization";
import {
  getCatalogItemDietaryTags,
  getMatchingUserDietaryPrefs,
  getTextDietaryTags,
  useDietaryPreferences,
  type DietaryFilterId,
} from "@/lib/dietary-preferences";
import {
  trackFeedFilterSelect,
  trackFeedSearch,
} from "@/lib/analytics";
import { recordSearchQuery } from "@/lib/telemetry";
import {
  Search,
  Building2,
  MapPin,
  ArrowRight,
  X,
  Sparkles,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Flame,
  Newspaper,
  Clock,
  SlidersHorizontal,
  Star,
  TrendingUp,
} from "lucide-react";

const SEGMENTS: ("All" | BrandInfo["segment"])[] = [
  "All",
  "Fast Food",
  "Casual & Diner",
  "Packaged Snacks",
  "Coffee & Bakery",
  "Grocery",
];

type RecencyFilter = "off" | "today" | "week";

const RECENCY_OPTIONS: { id: RecencyFilter; label: string; shortLabel: string }[] = [
  { id: "off", label: "Off", shortLabel: "Off" },
  { id: "today", label: "Updated Today", shortLabel: "Today" },
  { id: "week", label: "Updated This Week", shortLabel: "This Week" },
];

const BRANDS_FILTERS_STORAGE_KEY = "brandbite:brands-filters";

export type SlimWireItem = Pick<
  LiveFeedItem,
  | "id"
  | "title"
  | "excerpt"
  | "url"
  | "publishedAt"
  | "publishedFormatted"
  | "category"
  | "image"
  | "sourceName"
  | "sourceBadgeColor"
>;

export interface BrandWireSummary {
  totalWireCount: number;
  latestWireTs: number | null;
  topWireItems: SlimWireItem[];
}

export interface BrandsDirectoryClientProps {
  wireByBrand?: Record<string, BrandWireSummary>;
  lastSyncedAt?: string;
}

interface BrandEntry {
  brand: BrandInfo;
  wireItems: SlimWireItem[];
  totalWireCount: number;
  originals: typeof ARTICLES;
  totalUpdates: number;
  latestTimestamp: number | null;
  latestRecency: { text: string; isToday: boolean } | null;
  dietaryTags: DietaryFilterId[];
}

function formatRecencyLabel(
  ts: number | null,
  referenceNowMs: number
): { text: string; isToday: boolean } | null {
  if (!ts || !Number.isFinite(ts) || !referenceNowMs) return null;
  const diffMs = Math.max(0, referenceNowMs - ts);
  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 60) {
    return {
      text: diffMins <= 1 ? "Updated just now" : `Updated ${diffMins}m ago`,
      isToday: true,
    };
  }
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 48) {
    return {
      text: `Updated ${diffHours}h ago`,
      isToday: diffHours < 24,
    };
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return {
      text: `${diffDays} ${diffDays === 1 ? "day" : "days"} ago`,
      isToday: false,
    };
  }
  return {
    text: new Date(ts).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    isToday: false,
  };
}

export function BrandsDirectoryClient({
  wireByBrand = {},
  lastSyncedAt,
}: BrandsDirectoryClientProps) {
  const [urlSearch, setUrlSearch] = useState("");
  const searchParams = useMemo(() => new URLSearchParams(urlSearch), [urlSearch]);
  const [query, setQuery] = useState("");
  const [selectedSegment, setSelectedSegment] = useState<"All" | BrandInfo["segment"]>("All");
  const [selectedLetter, setSelectedLetter] = useState<string>("ALL");
  const [recencyFilter, setRecencyFilter] = useState<RecencyFilter>("off");
  const [sortBy, setSortBy] = useState<"for-you" | "trending" | "az">("trending");
  const [hasCustomSort, setHasCustomSort] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [expandedSlugs, setExpandedSlugs] = useState<Set<string>>(new Set());
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  const skipNextStickyPersistRef = useRef(false);
  const hadUrlFilterRef = useRef(false);
  const [nowMs, setNowMs] = useState<number>(() => {
    const parsed = lastSyncedAt ? Date.parse(lastSyncedAt) : NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  });

  const applyUserSort = (next: "for-you" | "trending" | "az") => {
    setSortBy(next);
    setHasCustomSort(true);
    trackFeedFilterSelect({ filterKind: "sort", filterValue: next });
  };

  // Sync real clock after mount & restore sticky directory filters across reloads
  useEffect(() => {
    setNowMs(Date.now());
    try {
      const initialSearch =
        typeof window !== "undefined" ? window.location.search : "";
      const initialParams = new URLSearchParams(initialSearch);
      const raw = localStorage.getItem(BRANDS_FILTERS_STORAGE_KEY);
      const hasUrlFilter = Boolean(
        initialParams.get("brand") || initialParams.get("q")?.trim()
      );
      if (hasUrlFilter) {
        skipNextStickyPersistRef.current = true;
        hadUrlFilterRef.current = true;
      }
      if (raw && !hasUrlFilter) {
        const saved = JSON.parse(raw) as Partial<{
          query: string;
          selectedSegment: "All" | BrandInfo["segment"];
          selectedLetter: string;
          recencyFilter: RecencyFilter;
          sortBy: "for-you" | "trending" | "az";
          hasCustomSort: boolean;
        }>;
        if (typeof saved.query === "string") {
          setQuery(saved.query);
        }
        if (saved.selectedSegment && SEGMENTS.includes(saved.selectedSegment)) {
          setSelectedSegment(saved.selectedSegment);
        }
        if (typeof saved.selectedLetter === "string" && saved.selectedLetter) {
          setSelectedLetter(saved.selectedLetter);
        }
        if (
          saved.recencyFilter === "off" ||
          saved.recencyFilter === "today" ||
          saved.recencyFilter === "week"
        ) {
          setRecencyFilter(saved.recencyFilter);
        }
        if (
          saved.hasCustomSort &&
          (saved.sortBy === "for-you" ||
            saved.sortBy === "trending" ||
            saved.sortBy === "az")
        ) {
          setSortBy(saved.sortBy);
          setHasCustomSort(true);
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setFiltersHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist sticky directory filters whenever they change (unless triggered by a one-off URL param)
  useEffect(() => {
    if (!filtersHydrated) return;
    if (skipNextStickyPersistRef.current) {
      skipNextStickyPersistRef.current = false;
      return;
    }
    try {
      localStorage.setItem(
        BRANDS_FILTERS_STORAGE_KEY,
        JSON.stringify({
          query,
          selectedSegment,
          selectedLetter,
          recencyFilter,
          sortBy,
          hasCustomSort,
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [
    filtersHydrated,
    query,
    selectedSegment,
    selectedLetter,
    recencyFilter,
    sortBy,
    hasCustomSort,
  ]);

  useEffect(() => {
    const brandParam = searchParams.get("brand");
    const qParam = searchParams.get("q")?.trim();
    if (brandParam) {
      const found = BRANDS.find((b) => b.slug === brandParam);
      if (found) {
        skipNextStickyPersistRef.current = true;
        hadUrlFilterRef.current = true;
        setOnlyFollowing(false);
        setSelectedSegment("All");
        setSelectedLetter("ALL");
        setRecencyFilter("off");
        setQuery(found.name);
        setExpandedSlugs(new Set([found.slug]));
      }
    } else if (qParam) {
      skipNextStickyPersistRef.current = true;
      hadUrlFilterRef.current = true;
      setOnlyFollowing(false);
      setSelectedSegment("All");
      setSelectedLetter("ALL");
      setRecencyFilter("off");
      setQuery(qParam);
    } else if (hadUrlFilterRef.current) {
      hadUrlFilterRef.current = false;
      skipNextStickyPersistRef.current = true;
      setQuery("");
      setExpandedSlugs(new Set());
    }
  }, [searchParams]);

  const letters = useMemo(() => {
    const set = new Set(BRANDS.map((b) => b.letter));
    return ["ALL", ...Array.from(set).sort()];
  }, []);

  // Precompute live dispatches + originals per brand once from server-trimmed summary
  const brandEntries = useMemo<BrandEntry[]>(() => {
    return [...BRANDS]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((brand) => {
        const summary = wireByBrand[brand.slug];
        const wireItems = summary?.topWireItems || [];
        const totalWireCount = summary?.totalWireCount || 0;
        const originals = ARTICLES.filter(
          (art) =>
            art.brandSlug === brand.slug ||
            art.tags.includes(brand.slug) ||
            (art.crossoverBrandSlugs?.includes(brand.slug) ?? false)
        );
        const timestamps: number[] = [];
        if (summary?.latestWireTs) timestamps.push(summary.latestWireTs);
        for (const a of originals) {
          const t = Date.parse(a.publishedAt);
          if (Number.isFinite(t)) timestamps.push(t);
        }
        const latestTimestamp = timestamps.length > 0 ? Math.max(...timestamps) : null;
        const catalog = getBrandCatalog(brand.slug);
        const tagSet = new Set<DietaryFilterId>();
        if (catalog) {
          for (const item of catalog.items) {
            for (const t of getCatalogItemDietaryTags(item)) tagSet.add(t);
          }
        }
        const brandText = [
          brand.description,
          brand.signatureItem,
          ...originals.map((o) => `${o.title} ${o.subtitle} ${o.tags.join(" ")}`),
          ...wireItems.map((w) => w.title),
        ].join(" ");
        for (const t of getTextDietaryTags(brandText)) tagSet.add(t);

        return {
          brand,
          wireItems,
          totalWireCount,
          originals,
          totalUpdates: totalWireCount + originals.length,
          latestTimestamp,
          latestRecency: formatRecencyLabel(latestTimestamp, nowMs),
          dietaryTags: Array.from(tagSet),
        };
      });
  }, [nowMs, wireByBrand]);

  const { followedBrands, hydrated: personalizationHydrated } = usePersonalization();
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const followedSet = useMemo(() => new Set(followedBrands), [followedBrands]);
  const [onlyFollowing, setOnlyFollowing] = useState(false);
  const [onlyWithCatalog, setOnlyWithCatalog] = useState(false);
  const [onlyMyDietary, setOnlyMyDietary] = useState(false);

  const catalogBrandCount = useMemo(
    () => BRANDS.filter((b) => hasBrandCatalog(b.slug)).length,
    []
  );
  const dietaryBrandMatchCount = useMemo(() => {
    if (!dietaryHydrated || dietaryPrefs.length === 0) return 0;
    return brandEntries.filter(
      (e) => getMatchingUserDietaryPrefs(e.dietaryTags, dietaryPrefs).length > 0
    ).length;
  }, [brandEntries, dietaryHydrated, dietaryPrefs]);

  useEffect(() => {
    if (!filtersHydrated || !personalizationHydrated) return;
    if (followedBrands.length === 0) {
      if (onlyFollowing) setOnlyFollowing(false);
      if (sortBy === "for-you") setSortBy("trending");
      return;
    }
    if (!hasCustomSort && followedBrands.length > 0 && sortBy !== "for-you") {
      setSortBy("for-you");
    }
  }, [
    filtersHydrated,
    personalizationHydrated,
    followedBrands.length,
    onlyFollowing,
    hasCustomSort,
    sortBy,
  ]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const todayCutoff = nowMs - 24 * 60 * 60 * 1000;
    const weekCutoff = nowMs - 7 * 24 * 60 * 60 * 1000;

    const filtered = brandEntries.filter(({ brand, latestTimestamp, dietaryTags }) => {
      if (onlyFollowing && !followedSet.has(brand.slug.toLowerCase())) return false;
      if (onlyWithCatalog && !hasBrandCatalog(brand.slug)) return false;
      if (onlyMyDietary && dietaryPrefs.length > 0) {
        if (getMatchingUserDietaryPrefs(dietaryTags, dietaryPrefs).length === 0) {
          return false;
        }
      }
      if (selectedSegment !== "All" && brand.segment !== selectedSegment) return false;
      if (selectedLetter !== "ALL" && brand.letter !== selectedLetter) return false;
      if (recencyFilter === "today") {
        if (!latestTimestamp || latestTimestamp < todayCutoff) return false;
      } else if (recencyFilter === "week") {
        if (!latestTimestamp || latestTimestamp < weekCutoff) return false;
      }
      if (q) {
        const hay = `${brand.name} ${brand.segment} ${brand.signatureItem} ${brand.description} ${brand.headquarters}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "az") {
      return [...filtered].sort((a, b) => a.brand.name.localeCompare(b.brand.name));
    }

    const trendingScore = (entry: BrandEntry) => {
      const recencyBonus =
        entry.latestTimestamp && nowMs
          ? Math.max(0, 60 - (nowMs - entry.latestTimestamp) / (1000 * 60 * 60 * 8))
          : 0;
      const catalogBonus = hasBrandCatalog(entry.brand.slug) ? 80 : 0;
      return entry.totalUpdates * 12 + entry.originals.length * 25 + recencyBonus + catalogBonus;
    };

    return [...filtered].sort((a, b) => {
      if (sortBy === "for-you" && followedSet.size > 0) {
        const aFol = followedSet.has(a.brand.slug.toLowerCase()) ? 1 : 0;
        const bFol = followedSet.has(b.brand.slug.toLowerCase()) ? 1 : 0;
        if (bFol !== aFol) return bFol - aFol;
      }
      const scoreDiff = trendingScore(b) - trendingScore(a);
      if (Math.abs(scoreDiff) > 0.01) return scoreDiff;
      return a.brand.name.localeCompare(b.brand.name);
    });
  }, [
    brandEntries,
    query,
    selectedSegment,
    selectedLetter,
    recencyFilter,
    nowMs,
    onlyFollowing,
    onlyWithCatalog,
    onlyMyDietary,
    dietaryPrefs,
    followedSet,
    sortBy,
  ]);

  const activeEntries = useMemo(
    () =>
      filteredEntries.filter(
        (e) => e.totalUpdates > 0 || hasBrandCatalog(e.brand.slug)
      ),
    [filteredEntries]
  );

  const quietEntries = useMemo(
    () =>
      filteredEntries.filter(
        (e) => e.totalUpdates === 0 && !hasBrandCatalog(e.brand.slug)
      ),
    [filteredEntries]
  );

  const isSearchMode = query.trim().length > 0;

  const toggleExpanded = (slug: string) => {
    setExpandedSlugs((prev) => {
      if (prev.has(slug)) {
        return new Set();
      }
      return new Set([slug]);
    });
  };

  // Close expanded card when clicking outside any brand card or pressing Escape
  useEffect(() => {
    if (expandedSlugs.size === 0 || isSearchMode) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("[data-brand-card]")) return;
      setExpandedSlugs(new Set());
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExpandedSlugs(new Set());
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [expandedSlugs.size, isSearchMode]);

  const lastTrackedQueryRef = useRef("");
  useEffect(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.length < 2 || trimmed === lastTrackedQueryRef.current) return;
    const timer = setTimeout(() => {
      lastTrackedQueryRef.current = trimmed;
      trackFeedSearch({
        query: trimmed,
        surface: "brands_directory",
        resultsCount: filteredEntries.length,
      });
      recordSearchQuery({
        query: trimmed,
        resultsCount: filteredEntries.length,
      });
    }, 700);
    return () => clearTimeout(timer);
  }, [query, filteredEntries.length]);

  const renderBrandCard = (entry: BrandEntry, isQuiet: boolean) => {
    const { brand, wireItems, originals, totalUpdates } = entry;
    const isExpanded = isSearchMode || expandedSlugs.has(brand.slug);
    const primaryOriginalWithPhoto = originals.find(
      (o) => o.brandSlug === brand.slug && Boolean(o.image)
    );
    const primaryWireWithPhoto = wireItems.find((w) => Boolean(w.image));
    const catalogHero = getBrandCatalog(brand.slug)?.heroImage || null;
    const previewHeadline =
      wireItems[0]?.title ||
      originals.find((o) => o.brandSlug === brand.slug)?.title ||
      originals[0]?.title ||
      null;
    const previewImage =
      (wireItems[0]?.image ? wireItems[0].image : null) ||
      primaryOriginalWithPhoto?.image ||
      catalogHero ||
      primaryWireWithPhoto?.image ||
      null;

    if (!isExpanded) {
      if (isQuiet) {
        // Ultra-concise tile for quiet brands (click still expands full profile)
        return (
          <section
            key={brand.slug}
            data-brand-card="compact"
            aria-labelledby={`brand-heading-${brand.slug}`}
            onClick={() => toggleExpanded(brand.slug)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleExpanded(brand.slug);
              }
            }}
            className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-3.5 py-3 flex flex-col justify-between gap-1.5 opacity-80 hover:opacity-100 hover:border-[var(--border-strong)] transition-all cursor-pointer text-left"
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo
                  slug={brand.slug}
                  name={brand.name}
                  accentColor={brand.accentColor}
                  size="md"
                />
                <h3
                  id={`brand-heading-${brand.slug}`}
                  className="text-sm font-extrabold leading-tight text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors truncate"
                >
                  {brand.name}
                </h3>
              </div>
              <Link
                href={`/brands/${brand.slug}`}
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 text-[11px] font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-0.5"
              >
                Hub
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </Link>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="truncate">{brand.segment}</span>
              <span className="shrink-0 opacity-80 truncate max-w-[48%]">{brand.headquarters}</span>
            </div>
          </section>
        );
      }

      // Clean, legible, modern card for active brands
      return (
        <section
          key={brand.slug}
          data-brand-card="compact"
          aria-labelledby={`brand-heading-${brand.slug}`}
          onClick={() => toggleExpanded(brand.slug)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleExpanded(brand.slug);
            }
          }}
          className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--accent-brand)] hover:shadow-md transition-all cursor-pointer text-left"
        >
          <div className="space-y-3">
            {/* Row 1: Full-width Brand Identity — prominent 56px logo leads over nested thumbnails */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo
                  slug={brand.slug}
                  name={brand.name}
                  accentColor={brand.accentColor}
                  size="lg"
                />
                <div className="min-w-0">
                  <h3
                    id={`brand-heading-${brand.slug}`}
                    className="text-base font-black leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors line-clamp-1"
                  >
                    {brand.name}
                  </h3>
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
                    {brand.segment}
                  </p>
                </div>
              </div>
              <ChevronDown
                className="w-4 h-4 mt-1 shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--accent-brand)] transition-colors"
                aria-hidden="true"
              />
            </div>

            {/* Row 2: Clean Metadata Badges */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {hasBrandCatalog(brand.slug) && (
                <span className="font-extrabold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 leading-tight">
                  ★ Menu Tracker
                </span>
              )}
              {dietaryHydrated && dietaryPrefs.length > 0 && (
                <DietaryMatchBadges
                  tags={entry.dietaryTags}
                  userPrefs={dietaryPrefs}
                  onlyWhenUserMatches
                  maxBadges={2}
                />
              )}
              {totalUpdates > 0 && (
                <span className="font-extrabold px-2 py-0.5 rounded-md bg-[var(--accent-brand)]/12 text-[var(--accent-brand)] leading-tight">
                  {totalUpdates} {totalUpdates === 1 ? "update" : "updates"}
                </span>
              )}
              {entry.latestRecency && (
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    entry.latestRecency.isToday
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{entry.latestRecency.text.replace(/^Updated /, "")}</span>
                </span>
              )}
            </div>

            {/* Row 3: Latest Drop Photo + Headline */}
            {previewHeadline && (
              <div className="flex items-center gap-3 min-w-0 rounded-xl bg-[var(--bg-muted-card)]/70 border border-[var(--border-subtle)]/70 p-2.5">
                {previewImage && (
                  <img
                    src={previewImage}
                    alt={`${brand.name} latest drop`}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    className="w-14 h-14 rounded-lg object-cover border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] shrink-0"
                  />
                )}
                <p className="text-xs leading-snug font-medium text-[var(--text-secondary)] line-clamp-2 min-w-0">
                  {previewHeadline}
                </p>
              </div>
            )}
          </div>

          {/* Row 4: Clean Action Footer */}
          <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
            <FollowBrandButton
              brandSlug={brand.slug}
              brandName={brand.name}
              size="xs"
              stopPropagation
            />
            <Link
              href={`/brands/${brand.slug}`}
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 font-extrabold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
            >
              Open Brand Hub
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      );
    }

    // Expanded / Larger card (shown on click or while searching — includes article images!)
    return (
      <section
        key={brand.slug}
        data-brand-card="expanded"
        aria-labelledby={`brand-heading-${brand.slug}`}
        className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-sm transition-all ${
          isSearchMode ? "" : "col-span-full"
        } ${
          isQuiet
            ? "border-[var(--border-strong)] bg-[var(--bg-muted-card)] opacity-90"
            : "border-[var(--accent-brand)]/60 bg-[var(--bg-surface)] ring-1 ring-[var(--accent-brand)]/20"
        }`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                {brand.segment}
              </span>
              <span className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                {brand.headquarters}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <FollowBrandButton
                brandSlug={brand.slug}
                brandName={brand.name}
                size="xs"
              />
              <span
                className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                  isQuiet
                    ? "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                    : "bg-[var(--accent-brand)]/12 text-[var(--accent-brand)]"
                }`}
              >
                {totalUpdates} {totalUpdates === 1 ? "Live Update" : "Live Updates"}
              </span>
              {!isSearchMode && (
                <button
                  type="button"
                  onClick={() => toggleExpanded(brand.slug)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-2 py-0.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Collapse
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <BrandLogo
              slug={brand.slug}
              name={brand.name}
              accentColor={brand.accentColor}
              size="lg"
            />
            <div className="space-y-1 min-w-0">
              <CopyableTitle
                as="h3"
                id={`brand-heading-${brand.slug}`}
                href={`/brands/${brand.slug}`}
                className="text-xl sm:text-2xl font-black text-[var(--text-primary)]"
              >
                {brand.name}
              </CopyableTitle>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug max-w-4xl">
                {brand.description}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-2.5 py-2 text-xs">
            <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
              Signature Focus:
            </span>{" "}
            <span className="text-[var(--text-secondary)]">{brand.signatureItem}</span>
          </div>

          {/* Original BrandBite Articles with images */}
          {originals.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] inline-flex items-center gap-1.5">
                <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
                BrandBite Originals
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {originals.map((art) => (
                  <Link
                    key={art.id}
                    href={`/reviews/${art.slug}`}
                    className="group flex flex-col sm:flex-row overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] transition-colors"
                  >
                    {art.image && (
                      <div className="sm:w-24 sm:shrink-0 h-24 sm:h-auto overflow-hidden bg-[var(--bg-subtle)]">
                        <img
                          src={art.image}
                          alt={art.imageAlt}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    )}
                    <div className="p-2.5 flex flex-col justify-between gap-1 min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                        {art.type} • {art.publishedDateFormatted}
                      </span>
                      <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] line-clamp-2 leading-snug">
                        {art.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                        {art.excerpt}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Live Wire Dispatches with article images */}
          {wireItems.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                Latest Live Wire Dispatches ({entry.totalWireCount})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {wireItems.slice(0, 6).map((wire) => (
                  <a
                    key={wire.id}
                    href={wire.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] transition-colors"
                  >
                    {wire.image ? (
                      <div className="w-full h-28 overflow-hidden bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)]">
                        <img
                          src={wire.image}
                          alt={`${brand.name} — ${wire.title}`}
                          loading="lazy"
                          onError={(e) => {
                            const wrapper = e.currentTarget.parentElement;
                            if (wrapper) wrapper.style.display = "none";
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    ) : (
                      <BrandCardBanner
                        brandSlug={brand.slug}
                        brandName={brand.name}
                        category={wire.category}
                        compact
                      />
                    )}
                    <div className="p-2.5 flex flex-col justify-between flex-1 gap-1.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                          <span
                            className="px-1.5 py-0.5 rounded font-bold text-white truncate"
                            style={{ backgroundColor: wire.sourceBadgeColor }}
                          >
                            {wire.sourceName}
                          </span>
                          <span className="text-[var(--text-secondary)] shrink-0">
                            {wire.publishedFormatted}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] line-clamp-2 leading-snug">
                          {wire.title}
                        </p>
                        {wire.excerpt && (
                          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                            {wire.excerpt}
                          </p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--accent-brand)] pt-0.5">
                        Read Source
                        <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          ) : (
            originals.length === 0 && (
              <p className="text-xs text-[var(--text-secondary)] italic">
                No active dispatches in the current live window — we watch {brand.name} live and new drops appear automatically.
              </p>
            )
          )}
        </div>

        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/brands/${brand.slug}`}
            className="text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-brand)] inline-flex items-center gap-1"
          >
            Open Full {brand.name} Page
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
          <Link
            href={`/live?brand=${brand.slug}`}
            rel="nofollow"
            className="text-xs font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
          >
            Filter on Live Feed
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
      <SearchParamsSync onChange={setUrlSearch} />
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[var(--border-subtle)] pb-3.5">
        <div className="space-y-1">
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--accent-brand)] inline-flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            Complete Index of Chains &amp; Snack Brands
          </span>
          <CopyableTitle
            as="h1"
            href="/brands"
            className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--text-primary)] leading-tight"
          >
            Brands &amp; Chains A–Z Directory
          </CopyableTitle>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Active brands with live news sit up top; quieter chains rest below. Click any card — or search — to expand details &amp; photos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-[11px] font-bold">
          <span className="px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-primary)]">
            {BRANDS.length} Brands
          </span>
          <span className="px-2 py-0.5 rounded-md border theme-band text-[var(--accent-brand)]">
            {activeEntries.length} Active
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            {quietEntries.length} Quiet
          </span>
        </div>
      </header>

      <search className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3 space-y-2.5 shadow-xs">
        <form onSubmit={(e) => e.preventDefault()} className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <label htmlFor="brand-dir-search" className="sr-only">
              Search brands by name, specialty, or headquarters
            </label>
            <Search
              className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="brand-dir-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search brands (e.g., Taco Bell, Pop-Tarts)..."
              className="theme-input w-full rounded-lg border pl-8 pr-7 py-1.5 text-xs sm:text-sm focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear brand search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="hidden md:flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter by industry segment"
          >
            {SEGMENTS.map((seg) => {
              const active = selectedSegment === seg;
              return (
                <button
                  key={seg}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedSegment(seg);
                    trackFeedFilterSelect({ filterKind: "segment", filterValue: seg });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                      : "bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:opacity-85"
                  }`}
                >
                  {seg}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] shrink-0 cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
            <span className="md:hidden">Filters</span>
            <span className="hidden md:inline">A–Z &amp; Filters</span>
            {(selectedLetter !== "ALL" ||
              recencyFilter !== "off" ||
              onlyFollowing ||
              onlyWithCatalog ||
              onlyMyDietary ||
              selectedSegment !== "All") && (
              <span className="rounded-full bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] px-1.5 py-0.5 text-[10px] leading-none">
                {[
                  selectedLetter !== "ALL",
                  recencyFilter !== "off",
                  onlyFollowing,
                  onlyWithCatalog,
                  onlyMyDietary,
                ].filter(Boolean).length || (selectedSegment !== "All" ? 1 : 0)}
              </span>
            )}
          </button>

          {mobileFiltersOpen && (
            <div
              className="flex md:hidden flex-wrap items-center gap-1.5 w-full"
              role="group"
              aria-label="Filter by industry segment"
            >
              {SEGMENTS.map((seg) => {
                const active = selectedSegment === seg;
                return (
                  <button
                    key={seg}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedSegment(seg);
                      trackFeedFilterSelect({ filterKind: "segment", filterValue: seg });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                        : "bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:opacity-85"
                    }`}
                  >
                    {seg}
                  </button>
                );
              })}
            </div>
          )}
        </form>

        {(mobileFiltersOpen ||
          selectedLetter !== "ALL" ||
          recencyFilter !== "off" ||
          onlyFollowing ||
          onlyWithCatalog ||
          onlyMyDietary) && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]"
        >
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by starting letter">
            {letters.map((letter) => {
              const active = selectedLetter === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedLetter(letter);
                    trackFeedFilterSelect({ filterKind: "letter", filterValue: letter });
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--accent-brand)] text-white"
                      : "bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>

          <div
            className="flex flex-wrap items-center gap-0.5 w-full sm:w-auto max-w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-0.5"
            role="group"
            aria-label="Sort brands"
          >
            <span className="px-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              Sort:
            </span>
            {filtersHydrated && followedSet.size > 0 && (
              <button
                type="button"
                aria-pressed={sortBy === "for-you"}
                onClick={() => applyUserSort("for-you")}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
              aria-pressed={sortBy === "az"}
              onClick={() => applyUserSort("az")}
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                sortBy === "az"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              A–Z
            </button>
          </div>

          <div
            className="flex flex-wrap items-center gap-0.5 w-full sm:w-auto max-w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-0.5"
            role="group"
            aria-label="Filter by recent updates"
          >
            <span className="px-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1">
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              Recency:
            </span>
            {RECENCY_OPTIONS.map((opt) => {
              const active = recencyFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setRecencyFilter(opt.id);
                    trackFeedFilterSelect({ filterKind: "time_range", filterValue: opt.id });
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="sm:hidden">{opt.shortLabel}</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={onlyWithCatalog}
            onClick={() => setOnlyWithCatalog((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              onlyWithCatalog
                ? "border-amber-500 bg-amber-500 text-white"
                : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400"
            }`}
          >
            <Sparkles
              className={`w-3 h-3 shrink-0 ${onlyWithCatalog ? "" : "text-amber-500"}`}
              aria-hidden="true"
            />
            <span>Menu Trackers ({catalogBrandCount})</span>
          </button>

          <DietaryPreferencesPicker
            variant="inline"
            filterActive={onlyMyDietary}
            onFilterActiveChange={setOnlyMyDietary}
            matchCount={dietaryBrandMatchCount}
          />

          <button
            type="button"
            aria-pressed={onlyFollowing}
            onClick={() => setOnlyFollowing((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              onlyFollowing
                ? "border-[var(--accent-brand)] bg-[var(--accent-brand)] text-white"
                : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
            }`}
          >
            <Star
              className={`w-3 h-3 shrink-0 ${onlyFollowing ? "fill-current" : "text-[var(--accent-brand)]"}`}
              aria-hidden="true"
            />
            <span>
              Following{followedBrands.length > 0 ? ` (${followedBrands.length})` : ""}
            </span>
          </button>
        </div>
        )}
      </search>

      {filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[var(--text-primary)]">
            {onlyFollowing && followedBrands.length === 0
              ? "You aren't following any brands yet."
              : "No brands match that filter."}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedSegment("All");
              setSelectedLetter("ALL");
              setRecencyFilter("off");
              setOnlyFollowing(false);
              setOnlyWithCatalog(false);
              setOnlyMyDietary(false);
            }}
            className="text-xs font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
          >
            Reset directory filters
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {/* TOP HALF: Brands with live updates */}
          {activeEntries.length > 0 && (
            <section id="active-brands" aria-labelledby="active-brands-heading" className="scroll-mt-24 space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-1.5">
                <CopyableTitle
                  as="h2"
                  id="active-brands-heading"
                  anchor="active-brands"
                  className="text-base sm:text-lg font-black text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Flame className="w-4 h-4 text-[var(--accent-brand)] inline-block mr-1 -mt-0.5" aria-hidden="true" />
                  Active on the Wire ({activeEntries.length})
                </CopyableTitle>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {isSearchMode
                    ? "Showing expanded cards with article photos"
                    : "Click any card to expand dispatches & photos"}
                </span>
              </div>

              <div
                className={
                  isSearchMode
                    ? "grid grid-cols-1 gap-4"
                    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                }
              >
                {activeEntries.map((entry) => renderBrandCard(entry, false))}
              </div>
            </section>
          )}

          {/* BOTTOM HALF: Grayed-out brands with 0 current updates */}
          {quietEntries.length > 0 && (
            <section id="quiet-brands" aria-labelledby="quiet-brands-heading" className="scroll-mt-24 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-1.5">
                <CopyableTitle
                  as="h2"
                  id="quiet-brands-heading"
                  anchor="quiet-brands"
                  className="text-sm sm:text-base font-extrabold text-[var(--text-secondary)]"
                >
                  Quiet on the Wire Right Now ({quietEntries.length})
                </CopyableTitle>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Watched live — automatically move up top the moment news breaks
                </span>
              </div>

              <div
                className={
                  isSearchMode
                    ? "grid grid-cols-1 gap-4"
                    : "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3"
                }
              >
                {quietEntries.map((entry) => renderBrandCard(entry, true))}
              </div>
            </section>
          )}

          {(query.trim().length > 0 ||
            selectedSegment !== "All" ||
            selectedLetter !== "ALL" ||
            recencyFilter !== "off" ||
            onlyFollowing ||
            onlyWithCatalog ||
            onlyMyDietary) && (
            <FilteredEndPrompt
              shownCount={activeEntries.length + quietEntries.length}
              totalCount={BRANDS.length}
              itemNoun="brands"
              onReset={() => {
                setQuery("");
                setSelectedSegment("All");
                setSelectedLetter("ALL");
                setRecencyFilter("off");
                setOnlyFollowing(false);
                setOnlyWithCatalog(false);
                setOnlyMyDietary(false);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
