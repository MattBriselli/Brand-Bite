"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUp,
  Flame,
  LayoutGrid,
  List,
  ShieldCheck,
  Star,
  TrendingUp,
} from "lucide-react";
import type { Article } from "@/data/articles";
import { getArticleContentTier, type ContentTierId } from "@/lib/content-tier";
import { isStaleForPromotion } from "@/lib/timeliness";
import { verdictBadgeClasses } from "@/lib/verdict";
import {
  AUTH_CHANGED_EVENT,
  clearGoogleSession,
  readGoogleSession,
  signInWithGoogleEmailOnly,
  type GoogleUserSession,
} from "@/lib/google-auth";
import { fetchUpvotes, toggleUpvote } from "@/lib/upvotes";
import { matchesFollowedBrand, usePersonalization } from "@/lib/personalization";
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
import { PseudonymAvatar } from "@/components/PseudonymAvatar";
import { showCopyToast } from "@/components/CopyToastHost";

const ORIGINALS_VIEW_STORAGE_KEY = "brandbite:originals-view-mode";

interface ReviewsIndexClientProps {
  articles: Article[];
}

function shortArticleTypeLabel(type: Article["type"]): string {
  if (type === "Limited-Time Offer") return "Limited Time";
  return type;
}

export function ReviewsIndexClient({ articles }: ReviewsIndexClientProps) {
  const { followedBrands, hydrated: personalizationHydrated } = usePersonalization();
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const followedSet = useMemo(() => new Set(followedBrands), [followedBrands]);
  const [onlyFollowing, setOnlyFollowing] = useState(false);
  const [onlyMyDietary, setOnlyMyDietary] = useState(false);
  const [tierFilter, setTierFilter] = useState<"all" | Exclude<ContentTierId, "wire">>("all");
  const [googleUser, setGoogleUser] = useState<GoogleUserSession | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [upvoteCounts, setUpvoteCounts] = useState<Record<string, number>>({});
  const [userUpvotedIds, setUserUpvotedIds] = useState<Set<string>>(new Set());
  const [upvotingIds, setUpvotingIds] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<"for-you" | "top" | "latest">("top");
  const [hasCustomSort, setHasCustomSort] = useState(false);
  const [viewMode, setViewMode] = useState<"card" | "compact">("card");
  const [viewHydrated, setViewHydrated] = useState(false);

  const applyUserSort = (next: "for-you" | "top" | "latest") => {
    setSortBy(next);
    setHasCustomSort(true);
  };

  // Restore sticky Originals view mode, sort, and Following filter across reloads & article returns
  useEffect(() => {
    try {
      const saved = localStorage.getItem(ORIGINALS_VIEW_STORAGE_KEY);
      if (saved === "card" || saved === "compact") {
        setViewMode(saved);
      } else if (saved) {
        const parsed = JSON.parse(saved) as Partial<{
          viewMode: "card" | "compact";
          sortBy: "for-you" | "top" | "latest";
          hasCustomSort: boolean;
          onlyFollowing: boolean;
        }>;
        if (parsed.viewMode === "card" || parsed.viewMode === "compact") {
          setViewMode(parsed.viewMode);
        }
        if (
          parsed.hasCustomSort &&
          (parsed.sortBy === "for-you" ||
            parsed.sortBy === "top" ||
            parsed.sortBy === "latest")
        ) {
          setSortBy(parsed.sortBy);
          setHasCustomSort(true);
        }
        if (typeof parsed.onlyFollowing === "boolean") {
          setOnlyFollowing(parsed.onlyFollowing);
        }
      }
    } catch {
      // Ignore storage errors
    }
    setViewHydrated(true);
  }, []);

  useEffect(() => {
    if (!viewHydrated || !personalizationHydrated) return;
    if (followedBrands.length === 0) {
      if (onlyFollowing) setOnlyFollowing(false);
      if (sortBy === "for-you") setSortBy("top");
      return;
    }
    if (!hasCustomSort && followedBrands.length > 0 && sortBy !== "for-you") {
      setSortBy("for-you");
    }
  }, [
    viewHydrated,
    personalizationHydrated,
    followedBrands.length,
    onlyFollowing,
    hasCustomSort,
    sortBy,
  ]);

  useEffect(() => {
    if (!viewHydrated) return;
    try {
      localStorage.setItem(
        ORIGINALS_VIEW_STORAGE_KEY,
        JSON.stringify({ viewMode, sortBy, hasCustomSort, onlyFollowing })
      );
    } catch {
      // Ignore storage errors
    }
  }, [viewMode, sortBy, hasCustomSort, onlyFollowing, viewHydrated]);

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

  const handleToggleUpvote = async (
    e: React.MouseEvent,
    articleId: string
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const normalizedId = articleId.toLowerCase();
    if (upvotingIds.has(normalizedId)) return;

    let activeSession = googleUser;
    if (!activeSession) {
      const res = await signInWithGoogleEmailOnly({
        actionLabel: "upvote BrandBite Originals",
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
      if (result.upvoted) {
        showCopyToast("Upvoted!");
      }
    } finally {
      setUpvotingIds((prev) => {
        const next = new Set(prev);
        next.delete(normalizedId);
        return next;
      });
    }
  };

  const handleAnonSignInClick = async () => {
    const res = await signInWithGoogleEmailOnly({
      actionLabel: "upvote BrandBite Originals",
    });
    if (res.ok) {
      setGoogleUser(res.session);
      showCopyToast(`Signed in anonymously as ${res.session.handle}!`);
    }
  };

  const followedMatchCount = useMemo(() => {
    if (followedSet.size === 0) return 0;
    return articles.filter((a) => matchesFollowedBrand(a, followedSet)).length;
  }, [articles, followedSet]);

  const tierCounts = useMemo(() => {
    const counts = { "eatbrandbite-review": 0, "eatbrandbite-original": 0, "brandbite-original": 0 };
    for (const a of articles) {
      const id = getArticleContentTier(a).id;
      if (id !== "wire") counts[id] += 1;
    }
    return counts;
  }, [articles]);

  const displayedArticles = useMemo(() => {
    let base =
      onlyFollowing && followedSet.size > 0
        ? articles.filter((a) => matchesFollowedBrand(a, followedSet))
        : articles;
    if (tierFilter !== "all") {
      base = base.filter((a) => getArticleContentTier(a).id === tierFilter);
    }
    if (onlyMyDietary && dietaryPrefs.length > 0) {
      base = base.filter((a) => {
        const text = `${a.title} ${a.subtitle} ${a.tags.join(" ")} ${a.body.join(" ")}`;
        return getMatchingUserDietaryPrefs(getTextDietaryTags(text), dietaryPrefs).length > 0;
      });
    }
    const byDateDesc = (a: Article, b: Article) =>
      (b.publishedTimestamp || b.publishedAt).localeCompare(
        a.publishedTimestamp || a.publishedAt
      );
    const byTierDesc = (a: Article, b: Article) =>
      getArticleContentTier(b).rank - getArticleContentTier(a).rank;

    if (sortBy === "latest") return [...base].sort(byDateDesc);
    const byFreshnessFirst = (a: Article, b: Article) => {
      const aStale = isStaleForPromotion(a) ? 1 : 0;
      const bStale = isStaleForPromotion(b) ? 1 : 0;
      return aStale - bStale;
    };
    if (sortBy === "for-you" && followedSet.size > 0) {
      return [...base].sort((a, b) => {
        const freshDiff = byFreshnessFirst(a, b);
        if (freshDiff !== 0) return freshDiff;
        const aFol = matchesFollowedBrand(a, followedSet) ? 1 : 0;
        const bFol = matchesFollowedBrand(b, followedSet) ? 1 : 0;
        if (bFol !== aFol) return bFol - aFol;
        const tierDiff = byTierDesc(a, b);
        if (tierDiff !== 0) return tierDiff;
        const countDiff =
          (upvoteCounts[b.id.toLowerCase()] || 0) -
          (upvoteCounts[a.id.toLowerCase()] || 0);
        if (countDiff !== 0) return countDiff;
        return byDateDesc(a, b);
      });
    }
    return [...base].sort((a, b) => {
      const freshDiff = byFreshnessFirst(a, b);
      if (freshDiff !== 0) return freshDiff;
      const tierDiff = byTierDesc(a, b);
      if (tierDiff !== 0) return tierDiff;
      const countDiff =
        (upvoteCounts[b.id.toLowerCase()] || 0) -
        (upvoteCounts[a.id.toLowerCase()] || 0);
      if (countDiff !== 0) return countDiff;
      return byDateDesc(a, b);
    });
  }, [articles, onlyFollowing, followedSet, tierFilter, onlyMyDietary, dietaryPrefs, sortBy, upvoteCounts]);

  const dietaryMatchCount = useMemo(() => {
    if (!dietaryHydrated || dietaryPrefs.length === 0) return 0;
    return articles.filter((a) => {
      const text = `${a.title} ${a.subtitle} ${a.tags.join(" ")} ${a.body.join(" ")}`;
      return getMatchingUserDietaryPrefs(getTextDietaryTags(text), dietaryPrefs).length > 0;
    }).length;
  }, [articles, dietaryHydrated, dietaryPrefs]);

  return (
    <div className="space-y-6">
      {/* Editorial Tier Filter Bar: EatBrandBite Reviews > EatBrandBite Originals > BrandBite Desk */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Filter by editorial tier"
      >
        {(
          [
            { id: "all", label: `All Originals & Reviews (${articles.length})`, show: true },
            {
              id: "eatbrandbite-review",
              label: `★ EatBrandBite Reviews (${tierCounts["eatbrandbite-review"]})`,
              show: tierCounts["eatbrandbite-review"] > 0,
            },
            {
              id: "eatbrandbite-original",
              label: `✦ EatBrandBite Originals (${tierCounts["eatbrandbite-original"]})`,
              show: tierCounts["eatbrandbite-original"] > 0,
            },
            {
              id: "brandbite-original",
              label: `BrandBite Desk (${tierCounts["brandbite-original"]})`,
              show: tierCounts["brandbite-original"] > 0,
            },
          ] as const
        )
          .filter((p) => p.show)
          .map((pill) => {
            const active = tierFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTierFilter(pill.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
          matchCount={dietaryMatchCount}
        />
      </div>

      {/* Reddit-style sort + Following filter + Card/Compact view toggle + anonymous voter status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] mr-1">
              Sort
            </span>
            {viewHydrated && followedSet.size > 0 && (
              <button
                type="button"
                aria-pressed={sortBy === "for-you"}
                onClick={() => applyUserSort("for-you")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                  sortBy === "for-you"
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
              aria-pressed={sortBy === "top"}
              onClick={() => applyUserSort("top")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                sortBy === "top"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                  : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              Trending
            </button>
            <button
              type="button"
              aria-pressed={sortBy === "latest"}
              onClick={() => applyUserSort("latest")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                sortBy === "latest"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                  : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              Latest
            </button>
            {followedSet.size > 0 && (
              <button
                type="button"
                aria-pressed={onlyFollowing}
                onClick={() => setOnlyFollowing((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                  onlyFollowing
                    ? "bg-[var(--accent-brand)] text-white shadow-2xs"
                    : "border border-[var(--accent-brand)]/35 bg-[var(--accent-brand)]/8 text-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/15"
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${onlyFollowing ? "fill-current" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  Following{followedMatchCount > 0 ? ` (${followedMatchCount})` : ""}
                </span>
              </button>
            )}
          </div>

          {/* Sticky Card vs Compact View Mode Switcher */}
          <div
            className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-0.5"
            role="group"
            aria-label="Card or compact view mode"
          >
            <button
              type="button"
              aria-pressed={viewMode === "card"}
              aria-label="Card view"
              title="Card view"
              onClick={() => setViewMode("card")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                viewMode === "card"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-2xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "compact"}
              aria-label="Compact list view"
              title="Compact list view"
              onClick={() => setViewMode("compact")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                viewMode === "compact"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-2xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Compact</span>
            </button>
          </div>
        </div>

        {authHydrated &&
          (googleUser ? (
            <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs">
              <PseudonymAvatar
                seed={googleUser.avatarSeed}
                name={googleUser.handle}
                size={22}
              />
              <span className="text-[var(--text-secondary)]">
                Voting as{" "}
                <strong className="text-[var(--text-primary)]">
                  {googleUser.handle}
                </strong>
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleAnonSignInClick()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ShieldCheck
                className="w-3.5 h-3.5 text-[var(--pill-active-bg)] dark:text-emerald-400"
                aria-hidden="true"
              />
              Tap any upvote arrow — 100% pseudonymized
            </button>
          ))}
      </div>

      {displayedArticles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            {onlyMyDietary
              ? "No Originals match your active dietary filter yet"
              : onlyFollowing
              ? "No BrandBite Originals yet for your followed brands"
              : "No Originals match that filter"}
          </p>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            Reset filters to browse all {articles.length} BrandBite Originals &amp; Reviews, or check the Live Feed for real-time drops.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setOnlyFollowing(false);
                setOnlyMyDietary(false);
                setTierFilter("all");
              }}
              className="rounded-xl bg-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-white hover:bg-[var(--accent-brand-hover)] transition-colors cursor-pointer"
            >
              Show All Originals ({articles.length})
            </button>
            <Link
              href="/live#feed"
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] hover:border-[var(--accent-brand)] transition-colors"
            >
              Open Live Feed →
            </Link>
          </div>
        </div>
      ) : viewMode === "compact" ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden shadow-xs">
          {displayedArticles.map((art) => {
            const normId = art.id.toLowerCase();
            const count = upvoteCounts[normId] || 0;
            const isUpvoted = userUpvotedIds.has(normId);
            const isBusy = upvotingIds.has(normId);

            return (
              <article
                key={art.id}
                className="group/row flex items-center gap-3 sm:gap-4 px-4 py-3.5 hover:bg-[var(--bg-muted-card)]/70 transition-colors"
              >
                {/* Reddit-style compact upvote button */}
                <button
                  type="button"
                  disabled={isBusy}
                  aria-pressed={isUpvoted}
                  aria-label={`${isUpvoted ? "Remove upvote for" : "Upvote"} ${art.title} (${count} upvotes)`}
                  title={isUpvoted ? "Upvoted — click to remove" : "Upvote this post"}
                  onClick={(e) => void handleToggleUpvote(e, art.id)}
                  className={`group/up shrink-0 w-11 flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-black tabular-nums transition-all cursor-pointer disabled:opacity-60 ${
                    isUpvoted
                      ? "bg-[var(--accent-brand)] text-white shadow-xs ring-1 ring-[var(--accent-brand)]"
                      : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <ArrowUp
                    className="w-3.5 h-3.5 transition-transform group-hover/up:-translate-y-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] leading-none">{count}</span>
                </button>

                {/* Crisp compact thumbnail */}
                {art.image && (
                  <Link
                    href={`/reviews/${art.slug}`}
                    className="hidden sm:block shrink-0 w-24 h-16 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]"
                  >
                    <img
                      src={art.image}
                      alt={art.imageAlt}
                      width={192}
                      height={128}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover/row:scale-105 transition-transform duration-200"
                    />
                  </Link>
                )}

                {/* Headline + single-line metadata */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                    {(() => {
                      const tier = getArticleContentTier(art);
                      return (
                        <span
                          className={`px-2 py-0.5 rounded-md font-extrabold whitespace-nowrap ${tier.pillClasses}`}
                        >
                          {tier.shortLabel}
                        </span>
                      );
                    })()}
                    {art.review ? (
                      <span
                        className={`px-2 py-0.5 rounded-md font-extrabold whitespace-nowrap inline-flex items-center gap-1 ${verdictBadgeClasses(
                          art.review.verdict
                        )}`}
                      >
                        <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                        {art.review.rating.toFixed(1)}/10 • {art.review.verdict}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider whitespace-nowrap bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                        {shortArticleTypeLabel(art.type)}
                      </span>
                    )}
                    <Link
                      href={
                        art.brandSlug && art.brandSlug !== "industry-wire"
                          ? `/brands/${art.brandSlug}`
                          : "/brands"
                      }
                      className="font-bold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors truncate max-w-[200px] sm:max-w-none"
                    >
                      {art.brand}
                    </Link>
                    <span className="text-[var(--text-secondary)] hidden md:inline">
                      • {art.category}
                    </span>
                    <time
                      dateTime={art.publishedAt}
                      className="text-[var(--text-secondary)] font-medium whitespace-nowrap"
                    >
                      • {art.publishedDateFormatted}
                    </time>
                  </div>

                  <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] leading-snug">
                    <Link
                      href={`/reviews/${art.slug}`}
                      className="hover:text-[var(--accent-brand)] transition-colors"
                    >
                      {art.title}
                    </Link>
                  </h2>
                </div>

                {/* Quick Read CTA */}
                <Link
                  href={`/reviews/${art.slug}`}
                  className="hidden md:inline-flex items-center gap-1 shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] group-hover/row:border-[var(--accent-brand)]/40 px-3 py-1.5 text-xs font-bold text-[var(--accent-brand)] whitespace-nowrap transition-colors"
                >
                  {art.review ? "Verdict" : "Read"}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="card-grid">
          {displayedArticles.map((art) => {
            const hasImg = Boolean(art.image);
            const normId = art.id.toLowerCase();
            const count = upvoteCounts[normId] || 0;
            const isUpvoted = userUpvotedIds.has(normId);
            const isBusy = upvotingIds.has(normId);
            const tier = getArticleContentTier(art);

            return (
              <article
                key={art.id}
                className={`card ${hasImg ? "has-image" : ""}`}
              >
                {/* Direct <img> child preserves .card > img CSS subgrid row-1 full-width banner; .card-link::after makes the image clickable */}
                {hasImg && art.image && (
                  <img
                    src={art.image}
                    alt={art.imageAlt}
                    width={800}
                    height={500}
                    loading="lazy"
                    decoding="async"
                  />
                )}

                <header className="px-5 pt-4 pb-2">
                  <div className="flex items-center justify-between gap-2 text-xs mb-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md font-extrabold text-[11px] whitespace-nowrap ${tier.pillClasses}`}
                      >
                        {tier.shortLabel}
                      </span>
                      {art.review ? (
                        <span
                          className={`px-2 py-0.5 rounded-md font-extrabold text-[11px] whitespace-nowrap inline-flex items-center gap-1 ${verdictBadgeClasses(
                            art.review.verdict
                          )}`}
                        >
                          <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                          {art.review.rating.toFixed(1)}/10 • {art.review.verdict}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md font-extrabold text-[11px] uppercase tracking-wider whitespace-nowrap bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                          {shortArticleTypeLabel(art.type)}
                        </span>
                      )}
                      {dietaryHydrated && dietaryPrefs.length > 0 && (
                        <DietaryMatchBadges
                          tags={getTextDietaryTags(
                            `${art.title} ${art.subtitle} ${art.tags.join(" ")} ${art.body.join(" ")}`
                          )}
                          userPrefs={dietaryPrefs}
                          onlyWhenUserMatches
                          maxBadges={2}
                        />
                      )}
                    </div>
                    <time
                      dateTime={art.publishedAt}
                      className="text-[var(--text-secondary)] font-medium whitespace-nowrap shrink-0"
                    >
                      {art.publishedDateFormatted}
                    </time>
                  </div>

                  {/* Reddit-style headline row with direct one-tap upvote button */}
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-pressed={isUpvoted}
                      aria-label={`${isUpvoted ? "Remove upvote for" : "Upvote"} ${art.title} (${count} upvotes)`}
                      title={isUpvoted ? "Upvoted — click to remove" : "Upvote this post"}
                      onClick={(e) => void handleToggleUpvote(e, art.id)}
                      className={`group/up relative z-10 shrink-0 w-11 flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-black tabular-nums transition-all cursor-pointer disabled:opacity-60 ${
                        isUpvoted
                          ? "bg-[var(--accent-brand)] text-white shadow-xs ring-1 ring-[var(--accent-brand)]"
                          : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <ArrowUp
                        className="w-4 h-4 transition-transform group-hover/up:-translate-y-0.5"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] leading-none">{count}</span>
                    </button>

                    <h2 className="text-[1.05rem] font-extrabold text-[var(--text-primary)] leading-snug min-w-0 flex-1">
                      <Link
                        href={`/reviews/${art.slug}`}
                        className="card-link hover:text-[var(--accent-brand)] transition-colors"
                      >
                        {art.title}
                      </Link>
                    </h2>
                  </div>
                </header>

                <div className="px-5 py-2 flex flex-col justify-between gap-3">
                  <p className="snippet text-sm text-[var(--text-secondary)] leading-relaxed">
                    {art.excerpt}
                  </p>
                  <div className="rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-bold text-[var(--text-primary)] flex items-center gap-1.5 truncate">
                      <Flame
                        className="w-3.5 h-3.5 shrink-0 text-[var(--accent-brand)]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{art.category}</span>
                    </span>
                    {art.review && (
                      <span className="font-bold text-[var(--text-primary)] whitespace-nowrap shrink-0">
                        {art.review.pricePaid}
                      </span>
                    )}
                  </div>
                </div>

                <footer className="px-5 py-3 mt-2 border-t border-[var(--border-subtle)] bg-[var(--bg-muted-card)] flex items-center justify-between gap-3 text-xs">
                  <Link
                    href={
                      art.brandSlug && art.brandSlug !== "industry-wire"
                        ? `/brands/${art.brandSlug}`
                        : "/brands"
                    }
                    className="font-bold text-[var(--text-primary)] bg-[var(--bg-subtle)] hover:opacity-85 px-2.5 py-1 rounded-md transition-opacity truncate max-w-[55%]"
                  >
                    {art.brand}
                  </Link>
                  <Link
                    href={`/reviews/${art.slug}`}
                    className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {art.review ? "Read Verdict" : "Read Story"}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {(onlyFollowing || onlyMyDietary || tierFilter !== "all") && (
        <FilteredEndPrompt
          shownCount={displayedArticles.length}
          totalCount={articles.length}
          itemNoun="BrandBite Originals"
          onReset={() => {
            setOnlyFollowing(false);
            setOnlyMyDietary(false);
            setTierFilter("all");
          }}
        />
      )}
    </div>
  );
}
