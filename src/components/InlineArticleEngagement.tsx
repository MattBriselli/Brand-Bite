"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, BellRing, Check, Star } from "lucide-react";
import type { Article } from "@/data/articles";
import { getBrandCatalog } from "@/data/brand-catalogs";
import {
  fetchCommunityRatings,
  makeRatingKey,
  removeFlavorRating,
  saveFlavorRating,
  toggleWatchFlavor,
  useRatings,
  useWatchlist,
} from "@/lib/taste-profile";

interface InlineArticleEngagementProps {
  article: Article;
}

export function InlineArticleEngagement({ article }: InlineArticleEngagementProps) {
  const { ratings } = useRatings();
  const { watchlist } = useWatchlist();
  const [communityAvg, setCommunityAvg] = useState<number | null>(null);
  const [communityCount, setCommunityCount] = useState<number>(0);
  const [justSaved, setJustSaved] = useState(false);

  const itemId = article.slug.toLowerCase();
  const ratingKey = makeRatingKey(itemId, "overall");
  const myRating = ratings[ratingKey]?.rating || 0;

  // Match the brand's Menu Tracker (or first crossover brand with a tracker)
  const matchedCatalog = useMemo(() => {
    const direct = getBrandCatalog(article.brandSlug);
    if (direct) return direct;
    if (Array.isArray(article.crossoverBrandSlugs)) {
      for (const slug of article.crossoverBrandSlugs) {
        const cat = getBrandCatalog(slug);
        if (cat) return cat;
      }
    }
    return null;
  }, [article.brandSlug, article.crossoverBrandSlugs]);

  const watchCatalogId = matchedCatalog?.catalogId || `article-${article.brandSlug}`;
  const watchKey = makeRatingKey(watchCatalogId, itemId);
  const isWatching = Boolean(watchlist[watchKey]);

  useEffect(() => {
    let active = true;
    fetchCommunityRatings([itemId])
      .then(({ aggregates }) => {
        if (!active) return;
        const summary = aggregates[ratingKey];
        if (summary && summary.count > 0) {
          setCommunityAvg(summary.avg);
          setCommunityCount(summary.count);
        }
      })
      .catch(() => {
        // Ignore network errors
      });
    return () => {
      active = false;
    };
  }, [itemId, ratingKey]);

  const handleStarClick = async (star: number) => {
    if (myRating === star) {
      removeFlavorRating(ratingKey);
      setJustSaved(false);
      if (communityCount > 0) {
        const nextCount = Math.max(0, communityCount - 1);
        setCommunityCount(nextCount);
        if (nextCount === 0) setCommunityAvg(null);
      }
      return;
    }

    const prevRating = myRating;
    await saveFlavorRating({
      itemId,
      flavorKey: "overall",
      label: article.title,
      brand: article.brand,
      brandSlug: article.brandSlug,
      rating: star,
      category: article.category,
    });
    setJustSaved(true);

    // Optimistically reflect in local community count/average
    if (prevRating === 0) {
      const nextCount = communityCount + 1;
      const nextAvg =
        communityCount > 0 && communityAvg !== null
          ? Math.round(((communityAvg * communityCount + star) / nextCount) * 10) / 10
          : star;
      setCommunityCount(nextCount);
      setCommunityAvg(nextAvg);
    } else if (communityCount > 0 && communityAvg !== null) {
      const nextAvg =
        Math.round(
          ((communityAvg * communityCount - prevRating + star) / communityCount) * 10
        ) / 10;
      setCommunityAvg(nextAvg);
    }
  };

  const handleToggleWatch = () => {
    toggleWatchFlavor({
      catalogId: watchCatalogId,
      flavorSlug: itemId,
      name: article.title,
      brand: article.brand,
      brandSlug: article.brandSlug,
      status: "new-drop",
      windowLabel: article.quickFacts?.launchDate || article.publishedDateFormatted,
      tags: article.tags,
    });
  };

  const reviewScore = article.review?.rating;
  const isFirstHandReview =
    article.type === "Review" &&
    article.author === "EatBrandBite" &&
    typeof reviewScore === "number";

  return (
    <aside
      aria-label="Rate or watch this drop"
      className="my-6 rounded-2xl border-2 border-[var(--accent-brand)]/35 bg-[var(--bg-muted-card)]/70 p-4 sm:p-5 shadow-xs space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm sm:text-base font-black text-[var(--text-primary)] leading-snug">
              {isFirstHandReview
                ? `EatBrandBite gave it ${reviewScore}/10 — what's your score?`
                : "Tried this drop? Tap to rate it:"}
            </p>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {justSaved && myRating > 0 ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Saved {myRating}★ to your{" "}
                <Link href="/taste" className="underline hover:opacity-80">
                  Taste Profile
                </Link>
              </span>
            ) : (
              "1 tap · Saves instantly to your Taste Profile — no sign-in required"
            )}
          </p>
        </div>

        {/* 1-5 Star Buttons + Notify Me */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div
            className="grid grid-cols-5 sm:inline-flex items-center gap-1.5 w-full sm:w-auto"
            role="group"
            aria-label={`Rate ${article.title} from 1 to 5 stars`}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const active = myRating >= star;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleStarClick(star)}
                  aria-pressed={myRating === star}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className={`h-9 sm:w-10 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-0.5 transition-all cursor-pointer ${
                    active
                      ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300 shadow-2xs"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-amber-400 hover:text-amber-600 dark:hover:text-amber-300"
                  }`}
                >
                  <span>{star}</span>
                  <Star
                    className={`w-3 h-3 ${active ? "fill-amber-500 text-amber-500" : ""}`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleToggleWatch}
            aria-pressed={isWatching}
            className={`h-9 px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 w-full sm:w-auto ${
              isWatching
                ? "border-[var(--accent-brand)] bg-[var(--accent-brand)]/12 text-[var(--accent-brand)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            }`}
          >
            {isWatching ? (
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isWatching ? "Watching" : "Notify Me"}</span>
          </button>
        </div>
      </div>

      {/* Footer: Community rating stats + Brand Tracker Bridge CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-dashed border-[var(--border-subtle)]">
        <p className="text-xs font-semibold text-[var(--text-secondary)]">
          {communityCount > 0 && communityAvg !== null ? (
            <>
              <span className="text-amber-600 dark:text-amber-400 font-extrabold">
                ★ {communityAvg.toFixed(1)} avg
              </span>{" "}
              · {communityCount} {communityCount === 1 ? "community rating" : "community ratings"}
            </>
          ) : (
            "Be the first reader to rate this drop"
          )}
        </p>

        {matchedCatalog ? (
          <Link
            href={`/brands/${matchedCatalog.brandSlug}#menu-tracker`}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--text-primary)] text-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-extrabold hover:opacity-90 transition-opacity shrink-0"
          >
            <span>
              Rate all {matchedCatalog.items.length} {matchedCatalog.brandName} items
            </span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <Link
            href="/trackers"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] px-3.5 py-1.5 text-xs font-extrabold hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] transition-colors shrink-0"
          >
            <span>Explore Live Menu Trackers</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
    </aside>
  );
}
