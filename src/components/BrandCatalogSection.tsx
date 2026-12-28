"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Bookmark,
  Check,
  ExternalLink,
  Leaf,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  getCatalogItemLink,
  type BrandCatalog,
  type BrandCatalogItem,
} from "@/data/brand-catalogs";
import {
  formatUpdatedFreshnessLabel,
  resolveCatalogItemStatus,
} from "@/lib/timeliness";
import {
  fetchCommunityRatings,
  makeRatingKey,
  removeFlavorRating,
  saveFlavorRating,
  toggleWatchFlavor,
  useRatings,
  useTasteSignals,
  useWatchlist,
  type CommunityRatingAggregate,
} from "@/lib/taste-profile";
import { FlavorDropAlertInline } from "@/components/FlavorDropAlertInline";
import {
  DietaryMatchBadges,
  DietaryPreferencesPicker,
} from "@/components/DietaryFilterBar";
import { FilteredEndPrompt } from "@/components/FilteredEndPrompt";
import { CopyableTitle } from "@/components/CopyableTitle";
import { showCopyToast } from "@/components/CopyToastHost";
import {
  ShareableRatingsCardModal,
  type ShareCardRatingItem,
} from "@/components/ShareableRatingsCardModal";
import { recordOutboundClick } from "@/lib/telemetry";
import {
  getCatalogItemDietaryTags,
  getMatchingUserDietaryPrefs,
  useDietaryPreferences,
} from "@/lib/dietary-preferences";

const CATALOG_SORT_STORAGE_KEY = "brandbite:catalog-sort";

type CatalogFilter =
  | "all"
  | "new"
  | "permanent"
  | "dairy-free"
  | "vegan"
  | "gluten-free"
  | "watchlist"
  | "untried"
  | "rated"
  | "archived";
type CatalogSort = "for-you" | "trending" | "my-top";

interface BrandCatalogSectionProps {
  catalog: BrandCatalog;
  lastSyncedAt?: string;
}

function statusPill(item: BrandCatalogItem): { label: string; className: string } | null {
  if (item.status === "new-drop") {
    return {
      label: "On Now",
      className: "bg-[var(--accent-brand)] text-white",
    };
  }
  if (item.status === "upcoming") {
    return {
      label: "Upcoming",
      className:
        "bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/30",
    };
  }
  if (item.status === "rotating") {
    return {
      label: "Vault",
      className: "bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
    };
  }
  if (item.status === "archived") {
    return {
      label: "Past Drop",
      className: "bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)]",
    };
  }
  return null;
}

export function BrandCatalogSection({ catalog, lastSyncedAt }: BrandCatalogSectionProps) {
  const { ratings, ratingsList } = useRatings();
  const { signals: tasteSignals } = useTasteSignals();
  const { watchlist, watchlistList } = useWatchlist();
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const [onlyMyDietary, setOnlyMyDietary] = useState(false);
  const [community, setCommunity] = useState<Record<string, CommunityRatingAggregate>>({});
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [sortBy, setSortBy] = useState<CatalogSort>("trending");
  const [hasCustomSort, setHasCustomSort] = useState(false);
  const [sortHydrated, setSortHydrated] = useState(false);
  const [query, setQuery] = useState("");
  const [editingNoteSlug, setEditingNoteSlug] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [hoveredStar, setHoveredStar] = useState<{ slug: string; star: number } | null>(
    null
  );
  const [heroBroken, setHeroBroken] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  // Runtime self-destruct guard: automatically transition expired `upcoming` / dated `new-drop` items to `archived`
  const resolvedItems = useMemo(
    () =>
      catalog.items.map((item) => {
        const effStatus = resolveCatalogItemStatus(item, nowMs);
        return effStatus === item.status ? item : { ...item, status: effStatus };
      }),
    [catalog.items, nowMs]
  );

  const shareCardData = useMemo(() => {
    const personal: ShareCardRatingItem[] = [];
    for (const item of catalog.items) {
      const r = ratings[makeRatingKey(catalog.catalogId, item.slug)];
      if (r && r.rating > 0) {
        personal.push({
          name: item.name,
          rating: r.rating,
          note: r.note || undefined,
        });
      }
    }
    if (personal.length > 0) {
      return {
        isPersonal: true,
        items: personal,
        eyebrow: "MY RATINGS",
        title: `My ${catalog.brandName} Rankings`,
        subtitle: `${personal.length} of ${catalog.items.length} menu items rated`,
      };
    }

    const comm: ShareCardRatingItem[] = [];
    for (const item of catalog.items) {
      const agg = community[makeRatingKey(catalog.catalogId, item.slug)];
      if (agg && agg.count > 0) {
        comm.push({
          name: item.name,
          rating: agg.avg,
          brand: `${agg.count} rating${agg.count === 1 ? "" : "s"}`,
        });
      }
    }
    if (comm.length > 0) {
      return {
        isPersonal: false,
        items: comm,
        eyebrow: "COMMUNITY TOP PICKS",
        title: `${catalog.brandName} Fan Rankings`,
        subtitle: "Rate items on BrandBite to make your own card",
      };
    }

    return {
      isPersonal: false,
      items: [],
      eyebrow: "MENU TRACKER",
      title: `My ${catalog.brandName} Rankings`,
      subtitle: "Tap stars on BrandBite to build your custom share card",
    };
  }, [catalog.brandName, catalog.catalogId, catalog.items, community, ratings]);

  const brandWatchedItems = useMemo(
    () => watchlistList.filter((w) => w.catalogId === catalog.catalogId),
    [watchlistList, catalog.catalogId]
  );

  useEffect(() => {
    if (filter === "watchlist" && brandWatchedItems.length === 0) {
      setFilter("all");
    }
  }, [filter, brandWatchedItems.length]);

  const applyUserSort = (next: CatalogSort) => {
    setSortBy(next);
    setHasCustomSort(true);
  };

  // Restore sticky catalog sort preference
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CATALOG_SORT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          sortBy: CatalogSort;
          hasCustomSort: boolean;
        }>;
        if (
          parsed.hasCustomSort &&
          (parsed.sortBy === "for-you" ||
            parsed.sortBy === "trending" ||
            parsed.sortBy === "my-top")
        ) {
          setSortBy(parsed.sortBy);
          setHasCustomSort(true);
        }
      }
    } catch {
      // Ignore storage errors
    }
    setSortHydrated(true);
  }, []);

  useEffect(() => {
    if (!sortHydrated) return;
    try {
      localStorage.setItem(
        CATALOG_SORT_STORAGE_KEY,
        JSON.stringify({ sortBy, hasCustomSort })
      );
    } catch {
      // Ignore storage errors
    }
  }, [sortHydrated, sortBy, hasCustomSort]);

  // Fetch community averages for this brand catalog from D1
  useEffect(() => {
    let active = true;
    fetchCommunityRatings([catalog.catalogId]).then(({ aggregates }) => {
      if (active && aggregates) {
        setCommunity(aggregates);
      }
    });
    return () => {
      active = false;
    };
  }, [catalog.catalogId]);

  const ratedStats = useMemo(() => {
    let count = 0;
    let sum = 0;
    for (const item of catalog.items) {
      const key = makeRatingKey(catalog.catalogId, item.slug);
      const r = ratings[key];
      if (r) {
        count += 1;
        sum += r.rating;
      }
    }
    return {
      count,
      total: catalog.items.length,
      avg: count > 0 ? sum / count : 0,
      pct: catalog.items.length > 0 ? Math.round((count / catalog.items.length) * 100) : 0,
    };
  }, [catalog.catalogId, catalog.items, ratings]);

  const hasPersonalSignals =
    ratedStats.count > 0 ||
    ratingsList.length > 0 ||
    brandWatchedItems.length > 0 ||
    tasteSignals.totalInteractions > 0;

  // Auto-default to "For You" for returning tasters unless they manually pinned another sort
  useEffect(() => {
    if (!sortHydrated) return;
    if (!hasCustomSort && hasPersonalSignals && sortBy !== "for-you") {
      setSortBy("for-you");
    } else if (sortBy === "my-top" && ratedStats.count === 0) {
      setSortBy(hasPersonalSignals ? "for-you" : "trending");
    }
  }, [sortHydrated, hasCustomSort, hasPersonalSignals, sortBy, ratedStats.count]);

  const hasNewDrops = useMemo(
    () => resolvedItems.some((i) => i.status === "new-drop" || i.status === "upcoming"),
    [resolvedItems]
  );
  const hasDairyFree = useMemo(
    () => resolvedItems.some((i) => getCatalogItemDietaryTags(i).includes("dairy-free")),
    [resolvedItems]
  );
  const hasVegan = useMemo(
    () => resolvedItems.some((i) => getCatalogItemDietaryTags(i).includes("vegan")),
    [resolvedItems]
  );
  const hasGlutenFree = useMemo(
    () => resolvedItems.some((i) => getCatalogItemDietaryTags(i).includes("gluten-free")),
    [resolvedItems]
  );
  const hasOatMilk = useMemo(
    () => resolvedItems.some((i) => getCatalogItemDietaryTags(i).includes("oat-milk")),
    [resolvedItems]
  );
  const myDietaryMatchCount = useMemo(() => {
    if (!dietaryHydrated || dietaryPrefs.length === 0) return 0;
    return resolvedItems.filter(
      (i) =>
        getMatchingUserDietaryPrefs(getCatalogItemDietaryTags(i), dietaryPrefs)
          .length > 0
    ).length;
  }, [resolvedItems, dietaryHydrated, dietaryPrefs]);
  const archivedCount = useMemo(
    () => resolvedItems.filter((i) => i.status === "archived").length,
    [resolvedItems]
  );

  // Score every item against the reader's flavor-tag affinity + dietary preferences + ratings + community score
  const tasteScoreFor = (item: BrandCatalogItem): number => {
    let score = 0;
    for (const tag of item.tags) {
      const aff = tasteSignals.tagAffinity[tag] || 0;
      if (aff > 0) score += Math.min(12, aff * 1.5);
      else if (aff < 0) score += aff * 1.5;
    }
    const itemDietaryTags = getCatalogItemDietaryTags(item);
    if (dietaryPrefs.length > 0) {
      const matchedPrefs = getMatchingUserDietaryPrefs(itemDietaryTags, dietaryPrefs);
      if (matchedPrefs.length > 0) {
        score += 12 + matchedPrefs.length * 4;
      }
    } else if (item.oatMilk && (tasteSignals.tagAffinity["dairy-free"] || 0) > 0) {
      score += 10;
    }
    const agg = community[makeRatingKey(catalog.catalogId, item.slug)];
    if (agg && agg.count > 0) {
      score += agg.avg * 3 + Math.min(8, agg.count);
    }
    if (item.status === "new-drop") score += 9;
    else if (item.status === "upcoming") score += 4;
    else if (item.status === "archived") score -= 20;
    return score;
  };

  // Smart "Try Next" pick for anyone with >= 1 rating or browsing signal (never recommends archived drops)
  const nextToTry = useMemo(() => {
    if (!hasPersonalSignals && dietaryPrefs.length === 0) return null;
    const untried = resolvedItems.filter(
      (item) =>
        item.status !== "archived" &&
        !ratings[makeRatingKey(catalog.catalogId, item.slug)]
    );
    if (untried.length === 0) return null;
    const ranked = [...untried].sort((a, b) => tasteScoreFor(b) - tasteScoreFor(a));
    return ranked[0] || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPersonalSignals, resolvedItems, catalog.catalogId, ratings, tasteSignals, community, dietaryPrefs]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = resolvedItems.filter((item) => {
      const key = makeRatingKey(catalog.catalogId, item.slug);
      const isRated = Boolean(ratings[key]);
      const isWatched = Boolean(watchlist[key]);
      const isArchived = item.status === "archived";
      const itemDietaryTags = getCatalogItemDietaryTags(item);

      if (onlyMyDietary && dietaryPrefs.length > 0) {
        if (getMatchingUserDietaryPrefs(itemDietaryTags, dietaryPrefs).length === 0) {
          return false;
        }
      }

      if (filter === "archived") {
        if (!isArchived) return false;
      } else if (filter === "all" && !q) {
        // Keep active menus crisp: hide archived drops from default All unless the user rated or watched them
        if (isArchived && !isRated && !isWatched) return false;
      } else if (filter === "new" && item.status !== "new-drop" && item.status !== "upcoming") {
        return false;
      } else if (filter === "permanent" && item.status !== "permanent") {
        return false;
      } else if (filter === "dairy-free" && !itemDietaryTags.includes("dairy-free")) {
        return false;
      } else if (filter === "vegan" && !itemDietaryTags.includes("vegan")) {
        return false;
      } else if (filter === "gluten-free" && !itemDietaryTags.includes("gluten-free")) {
        return false;
      } else if (filter === "watchlist" && !isWatched) {
        return false;
      } else if (filter === "untried" && (isRated || isArchived)) {
        return false;
      } else if (filter === "rated" && !isRated) {
        return false;
      }

      if (q) {
        const hay = `${item.name} ${item.summary} ${item.group} ${item.windowLabel || ""} ${itemDietaryTags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const rA = ratings[makeRatingKey(catalog.catalogId, a.slug)];
      const rB = ratings[makeRatingKey(catalog.catalogId, b.slug)];

      if (sortBy === "my-top") {
        const scoreA = rA ? rA.rating : -1;
        const scoreB = rB ? rB.rating : -1;
        if (scoreB !== scoreA) return scoreB - scoreA;
      }

      if (sortBy === "for-you") {
        // Put high-affinity untried items & current drops up front so discovery feels alive
        const sA = tasteScoreFor(a) + (rA ? -4 : 6);
        const sB = tasteScoreFor(b) + (rB ? -4 : 6);
        if (Math.abs(sB - sA) > 0.05) return sB - sA;
      }

      // Trending default: On Now drops first, then community avg, then curated menu order
      const statusWeight = (s: BrandCatalogItem["status"]) =>
        s === "new-drop" ? 3 : s === "upcoming" ? 2 : s === "permanent" ? 1 : 0;
      const wDiff = statusWeight(b.status) - statusWeight(a.status);
      if (wDiff !== 0) return wDiff;
      const aggA = community[makeRatingKey(catalog.catalogId, a.slug)];
      const aggB = community[makeRatingKey(catalog.catalogId, b.slug)];
      const cA = aggA ? aggA.avg * 10 + Math.min(10, aggA.count) : 0;
      const cB = aggB ? aggB.avg * 10 + Math.min(10, aggB.count) : 0;
      if (Math.abs(cB - cA) > 0.05) return cB - cA;
      return 0;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedItems, catalog.catalogId, filter, query, sortBy, ratings, watchlist, tasteSignals, community, onlyMyDietary, dietaryPrefs]);

  const handleRate = async (item: BrandCatalogItem, stars: number) => {
    const existing = ratings[makeRatingKey(catalog.catalogId, item.slug)];
    await saveFlavorRating({
      itemId: catalog.catalogId,
      flavorKey: item.slug,
      label: item.name,
      brand: catalog.brandName,
      brandSlug: catalog.brandSlug,
      rating: stars,
      note: existing?.note,
      category: item.group,
    });
    showCopyToast(`Rated ${item.name} ${stars}/5★`);
  };

  const handleToggleWatch = (item: BrandCatalogItem) => {
    const res = toggleWatchFlavor({
      catalogId: catalog.catalogId,
      flavorSlug: item.slug,
      name: item.name,
      brand: catalog.brandName,
      brandSlug: catalog.brandSlug,
      status: item.status,
      windowLabel: item.windowLabel,
      tags: item.tags,
    });
    if (res.watching) {
      const isAlertStatus = item.status === "upcoming" || item.status === "rotating";
      showCopyToast(
        isAlertStatus
          ? `Watching ${item.name} — we'll highlight it the moment it hits menus!`
          : `Saved ${item.name} to your Watchlist!`
      );
    } else {
      showCopyToast(`Removed ${item.name} from Watchlist.`);
    }
  };

  const handleSaveNote = async (e: React.FormEvent, item: BrandCatalogItem) => {
    e.preventDefault();
    const existing = ratings[makeRatingKey(catalog.catalogId, item.slug)];
    if (!existing) return;
    await saveFlavorRating({
      itemId: catalog.catalogId,
      flavorKey: item.slug,
      label: item.name,
      brand: catalog.brandName,
      brandSlug: catalog.brandSlug,
      rating: existing.rating,
      note: noteDraft,
      category: item.group,
    });
    setEditingNoteSlug(null);
    showCopyToast("Saved tasting note!");
  };

  const showHeroBanner = Boolean(catalog.heroImage && !heroBroken);

  return (
    <section
      id="menu-tracker"
      aria-labelledby="brand-catalog-heading"
      className="scroll-mt-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-xs"
    >
      {showHeroBanner && (
        <div className="relative h-32 sm:h-40 w-full overflow-hidden bg-[var(--bg-muted-card)] border-b border-[var(--border-subtle)]">
          <img
            src={catalog.heroImage}
            alt={catalog.heroImageAlt || `${catalog.brandName} interactive menu tracker`}
            loading="lazy"
            decoding="async"
            onError={() => setHeroBroken(true)}
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute bottom-3 left-5 right-5 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-xs px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              Interactive Menu Tracker • {formatUpdatedFreshnessLabel(catalog.lastVerifiedAt, nowMs, lastSyncedAt)}
            </span>
            <span className="rounded-full bg-[var(--accent-brand)] px-2.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums shadow-xs">
              {catalog.items.length} items tracked
            </span>
          </div>
        </div>
      )}

      <div className="p-5 sm:p-6 space-y-4">
      {/* Clean Modern Header + Personal Progress */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          {!showHeroBanner && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Interactive Menu Tracker
              </span>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                • {formatUpdatedFreshnessLabel(catalog.lastVerifiedAt, nowMs, lastSyncedAt)}
              </span>
            </div>
          )}
          <CopyableTitle
            as="h2"
            id="brand-catalog-heading"
            anchor="menu-tracker"
            className="text-xl sm:text-2xl font-black text-[var(--text-primary)] tracking-tight leading-snug"
          >
            {catalog.title}
          </CopyableTitle>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
            {catalog.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-2 shrink-0">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-3 py-2 min-w-[168px] space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-[11px] font-extrabold">
              <span className="text-[var(--text-primary)] tabular-nums">
                {ratedStats.count} of {ratedStats.total} rated
              </span>
              {ratedStats.count > 0 && (
                <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 tabular-nums">
                  <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                  {ratedStats.avg.toFixed(1)}
                </span>
              )}
            </div>
            <div
              className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-[var(--accent-brand)] transition-all duration-300"
                style={{ width: `${ratedStats.pct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShareCardOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:opacity-95 px-3 py-1.5 text-xs font-extrabold text-white transition-opacity cursor-pointer shadow-2xs"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              Share Card
            </button>
            <a
              href={catalog.officialMenuUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                recordOutboundClick({
                  surface: "tracker_menu",
                  brandSlug: catalog.brandSlug,
                  itemSlug: "official-menu",
                  targetUrl: catalog.officialMenuUrl,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-brand)] hover:underline"
            >
              Official {catalog.brandName} Menu
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      {/* Subtle 1-Line Dairy-Free / Oat-Milk Watch */}
      <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-3.5 py-2 text-xs text-[var(--text-secondary)] leading-relaxed flex items-start gap-2">
        <Leaf
          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <span>{catalog.dairyFreeNote}</span>
      </p>

      {/* Personalized "Try Next" Smart Nudge (appears once user has tastes/ratings) */}
      {nextToTry && (
        <div className="rounded-xl border border-[var(--accent-brand)]/30 bg-[var(--accent-brand)]/6 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles
              className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0"
              aria-hidden="true"
            />
            <span className="text-[var(--text-secondary)]">
              Picked next for you:{" "}
              <strong className="text-[var(--text-primary)]">{nextToTry.name}</strong>
              {nextToTry.windowLabel ? ` (${nextToTry.windowLabel})` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setFilter("untried");
              setQuery("");
            }}
            className="text-[11px] font-extrabold text-[var(--accent-brand)] hover:underline cursor-pointer shrink-0"
          >
            Show untried ({ratedStats.total - ratedStats.count}) →
          </button>
        </div>
      )}

      {/* Minimal Filter + Sticky Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={`Filter ${catalog.brandName} menu items`}
        >
          {(
            [
              { id: "all", label: `All (${catalog.items.length})`, show: true },
              { id: "new", label: "On Now & Upcoming", show: hasNewDrops },
              { id: "permanent", label: "Classics", show: true },
              {
                id: "dairy-free",
                label: hasOatMilk ? "Oat Milk / Dairy-Free" : "Dairy-Free",
                show: hasDairyFree,
              },
              {
                id: "vegan",
                label: "Vegan",
                show: hasVegan,
              },
              {
                id: "gluten-free",
                label: "Gluten-Free",
                show: hasGlutenFree,
              },
              {
                id: "watchlist",
                label: `Watchlist (${brandWatchedItems.length})`,
                show: brandWatchedItems.length > 0,
              },
              {
                id: "untried",
                label: "Not Tried Yet",
                show: ratedStats.count > 0 && ratedStats.count < ratedStats.total,
              },
              {
                id: "rated",
                label: `My Rated (${ratedStats.count})`,
                show: ratedStats.count > 0,
              },
              {
                id: "archived",
                label: `Past Drops (${archivedCount})`,
                show: archivedCount > 0,
              },
            ] as const
          )
            .filter((pill) => pill.show)
            .map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(pill.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                      : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          <DietaryPreferencesPicker
            variant="inline"
            filterActive={onlyMyDietary}
            onFilterActiveChange={setOnlyMyDietary}
            matchCount={myDietaryMatchCount}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {catalog.items.length >= 10 && (
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search menu..."
                aria-label={`Search ${catalog.brandName} items`}
                className="theme-input w-40 sm:w-48 rounded-xl border pl-8 pr-7 py-1.5 text-xs focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear menu search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          <div
            className="inline-flex flex-wrap items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-0.5"
            role="group"
            aria-label="Sort menu items"
          >
            {hasPersonalSignals && (
              <button
                type="button"
                aria-pressed={sortBy === "for-you"}
                onClick={() => applyUserSort("for-you")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  sortBy === "for-you"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                For You
              </button>
            )}
            <button
              type="button"
              aria-pressed={sortBy === "trending"}
              onClick={() => applyUserSort("trending")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                sortBy === "trending"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <TrendingUp className="w-3 h-3" aria-hidden="true" />
              Trending
            </button>
            {ratedStats.count > 0 && (
              <button
                type="button"
                aria-pressed={sortBy === "my-top"}
                onClick={() => applyUserSort("my-top")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  sortBy === "my-top"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Star className="w-3 h-3" aria-hidden="true" />
                My Top
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Natural High-Intent Email Capture When User Watches >= 1 Flavor */}
      {brandWatchedItems.length > 0 && (
        <FlavorDropAlertInline watchedItems={brandWatchedItems} />
      )}

      {/* Airy Modern Product Grid */}
      {visibleItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center space-y-2">
          <p className="text-sm font-bold text-[var(--text-primary)]">
            No matching {catalog.brandName} items for this filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setOnlyMyDietary(false);
              setQuery("");
            }}
            className="text-xs font-extrabold text-[var(--accent-brand)] hover:underline cursor-pointer"
          >
            Show all {catalog.items.length} items
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleItems.map((item) => {
            const key = makeRatingKey(catalog.catalogId, item.slug);
            const saved = ratings[key] || null;
            const isWatched = Boolean(watchlist[key]);
            const isAlertType =
              item.status === "upcoming" ||
              item.status === "rotating" ||
              item.status === "archived";
            const agg = community[key] || null;
            const badge = statusPill(item);
            const activeStars =
              hoveredStar && hoveredStar.slug === item.slug
                ? hoveredStar.star
                : saved?.rating || 0;
            const isEditingNote = editingNoteSlug === item.slug;
            const itemLink = getCatalogItemLink(catalog, item);

            const thumbContent = item.image ? (
              <img
                src={item.image}
                alt={`${catalog.brandName} ${item.name}`}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  const box = e.currentTarget.parentElement;
                  if (box) box.style.display = "none";
                }}
                className={`w-full h-full group-hover/thumb:scale-105 transition-transform duration-200 ${
                  /\.png(\?|$)/i.test(item.image)
                    ? "object-contain p-1"
                    : "object-cover"
                }`}
              />
            ) : null;

            return (
              <div
                key={item.slug}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                  saved
                    ? "border-amber-500/40 bg-[var(--bg-muted-card)]"
                    : isWatched
                    ? "border-[var(--accent-brand)]/45 bg-[var(--bg-muted-card)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-muted-card)]/55 hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-start gap-3">
                  {thumbContent &&
                    (itemLink ? (
                      itemLink.isExternal ? (
                        <a
                          href={itemLink.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            recordOutboundClick({
                              surface: "tracker_product",
                              brandSlug: catalog.brandSlug,
                              itemSlug: item.slug,
                              targetUrl: itemLink.href,
                            })
                          }
                          title={itemLink.label}
                          className="group/thumb w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-white shrink-0 flex items-center justify-center shadow-2xs"
                        >
                          {thumbContent}
                        </a>
                      ) : (
                        <Link
                          href={itemLink.href}
                          title={itemLink.label}
                          className="group/thumb w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-white shrink-0 flex items-center justify-center shadow-2xs"
                        >
                          {thumbContent}
                        </Link>
                      )
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-white shrink-0 flex items-center justify-center shadow-2xs">
                        {thumbContent}
                      </div>
                    ))}

                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {badge && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        )}
                        <DietaryMatchBadges
                          tags={getCatalogItemDietaryTags(item)}
                          userPrefs={dietaryPrefs}
                        />
                        <span className="text-[10px] font-bold text-[var(--text-secondary)] truncate">
                          {item.windowLabel || item.group}
                        </span>
                      </div>

                      {agg && agg.count > 0 && (
                        <span className="text-[10px] font-bold text-[var(--text-secondary)] tabular-nums shrink-0">
                          Avg {agg.avg.toFixed(1)}★ ({agg.count})
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-black text-[var(--text-primary)] leading-snug">
                      {itemLink ? (
                        itemLink.isExternal ? (
                          <a
                            href={itemLink.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              recordOutboundClick({
                                surface: "tracker_product",
                                brandSlug: catalog.brandSlug,
                                itemSlug: item.slug,
                                targetUrl: itemLink.href,
                              })
                            }
                            title={itemLink.label}
                            className="group/item inline-flex items-baseline gap-1.5 hover:text-[var(--accent-brand)] transition-colors"
                          >
                            <span className="group-hover/item:underline underline-offset-2">
                              {item.name}
                            </span>
                            <ExternalLink
                              className="w-3 h-3 shrink-0 text-[var(--text-secondary)]/70 group-hover/item:text-[var(--accent-brand)] transition-colors translate-y-[1px]"
                              aria-hidden="true"
                            />
                          </a>
                        ) : (
                          <Link
                            href={itemLink.href}
                            title={itemLink.label}
                            className="group/item inline-flex items-baseline gap-1.5 hover:text-[var(--accent-brand)] transition-colors"
                          >
                            <span className="group-hover/item:underline underline-offset-2">
                              {item.name}
                            </span>
                            <ArrowRight
                              className="w-3 h-3 shrink-0 text-[var(--accent-brand)] transition-transform group-hover/item:translate-x-0.5 translate-y-[1px]"
                              aria-hidden="true"
                            />
                          </Link>
                        )
                      ) : (
                        <span>{item.name}</span>
                      )}
                    </h3>

                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {item.summary}
                    </p>

                    {itemLink?.isSource && (
                      <div className="pt-0.5">
                        {itemLink.isExternal ? (
                          <a
                            href={itemLink.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              recordOutboundClick({
                                surface: "tracker_product",
                                brandSlug: catalog.brandSlug,
                                itemSlug: item.slug,
                                targetUrl: itemLink.href,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-brand)] hover:underline"
                          >
                            <span>Source: {itemLink.label}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <Link
                            href={itemLink.href}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-brand)] hover:underline"
                          >
                            <span>How we know: {itemLink.label}</span>
                            <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tactile 1-Tap Rating & Watchlist Bar */}
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="inline-flex items-center gap-0.5"
                      role="group"
                      aria-label={`Rate ${item.name} from 1 to 5 stars`}
                      onMouseLeave={() => setHoveredStar(null)}
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const filled = star <= activeStars;
                        return (
                          <button
                            key={star}
                            type="button"
                            aria-label={`Rate ${item.name} ${star} out of 5 stars`}
                            aria-pressed={saved?.rating === star}
                            onMouseEnter={() => setHoveredStar({ slug: item.slug, star })}
                            onClick={() => void handleRate(item, star)}
                            className="p-0.5 rounded transition-transform hover:scale-110 cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                filled
                                  ? "text-amber-500 fill-amber-400"
                                  : "text-[var(--text-secondary)]/40"
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                      {saved && (
                        <span className="ml-1.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                          {saved.rating}/5
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(isAlertType || !saved) && (
                        <button
                          type="button"
                          aria-pressed={isWatched}
                          onClick={() => handleToggleWatch(item)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                            isWatched
                              ? "border-[var(--accent-brand)] bg-[var(--accent-brand)]/12 text-[var(--accent-brand)]"
                              : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                          }`}
                        >
                          {isAlertType ? (
                            <>
                              <Bell
                                className={`w-3 h-3 ${isWatched ? "fill-current" : ""}`}
                                aria-hidden="true"
                              />
                              <span>{isWatched ? "Watching" : "Notify Me"}</span>
                            </>
                          ) : (
                            <>
                              <Bookmark
                                className={`w-3 h-3 ${isWatched ? "fill-current" : ""}`}
                                aria-hidden="true"
                              />
                              <span>{isWatched ? "Saved" : "Want"}</span>
                            </>
                          )}
                        </button>
                      )}

                      {saved && (
                        <>
                          {!isEditingNote && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteSlug(item.slug);
                                setNoteDraft(saved.note || "");
                              }}
                              className="text-[11px] font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
                            >
                              {saved.note ? "Edit note" : "+ Note"}
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Clear rating for ${item.name}`}
                            onClick={() => {
                              removeFlavorRating(key);
                              if (isEditingNote) setEditingNoteSlug(null);
                              showCopyToast("Cleared rating.");
                            }}
                            className="p-1 text-[var(--text-secondary)] hover:text-red-500 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {saved?.note && !isEditingNote && (
                    <p className="text-[11px] text-[var(--text-secondary)] italic leading-snug">
                      &ldquo;{saved.note}&rdquo;
                    </p>
                  )}

                  {saved && isEditingNote && (
                    <form
                      onSubmit={(e) => void handleSaveNote(e, item)}
                      className="flex items-center gap-1.5 pt-0.5"
                    >
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        maxLength={140}
                        placeholder="Quick tasting note..."
                        className="theme-input flex-1 min-w-0 rounded-lg border px-2.5 py-1 text-xs focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer shrink-0"
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNoteSlug(null)}
                        className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-1 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(filter !== "all" || onlyMyDietary || query.trim().length > 0) && (
        <FilteredEndPrompt
          shownCount={visibleItems.length}
          totalCount={catalog.items.length}
          itemNoun={`${catalog.brandName} items`}
          onReset={() => {
            setFilter("all");
            setOnlyMyDietary(false);
            setQuery("");
          }}
        />
      )}
      </div>
      <ShareableRatingsCardModal
        open={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        eyebrow={shareCardData.eyebrow}
        title={shareCardData.title}
        subtitle={shareCardData.subtitle}
        items={shareCardData.items}
        averageScore={shareCardData.isPersonal ? ratedStats.avg : undefined}
        totalRatedCount={shareCardData.isPersonal ? ratedStats.count : shareCardData.items.length}
        footerUrl={`https://eatbrandbite.com/brands/${catalog.brandSlug}`}
        fileSlug={catalog.brandSlug}
      />
    </section>
  );
}
