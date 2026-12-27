"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Leaf, ListChecks, Sparkles, Star } from "lucide-react";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";
import { resolveCatalogItemStatus } from "@/lib/timeliness";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandCardBanner } from "@/components/BrandCardBanner";
import { CopyableTitle } from "@/components/CopyableTitle";
import { makeRatingKey, useRatings, useWatchlist } from "@/lib/taste-profile";
import {
  DIETARY_OPTION_MAP,
  getCatalogItemDietaryTags,
  getMatchingUserDietaryPrefs,
  useDietaryPreferences,
} from "@/lib/dietary-preferences";

const FEATURED_TRACKER_SLUGS = [
  "crumbl",
  "starbucks",
  "ben-and-jerrys",
  "trader-joes",
] as const;

interface MenuTrackersStripProps {
  variant?: "cards" | "bar";
}

export function MenuTrackersStrip({ variant = "cards" }: MenuTrackersStripProps) {
  const { ratings, ratingsList } = useRatings();
  const { watchlistList } = useWatchlist();
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const totalTrackers = Object.keys(BRAND_CATALOGS).length;
  const featured = useMemo(
    () =>
      FEATURED_TRACKER_SLUGS.map((slug) => BRAND_CATALOGS[slug]).filter(Boolean),
    []
  );

  if (variant === "bar") {
    const savedCount = ratingsList.length + watchlistList.length;
    return (
      <section
        aria-label="Explore interactive menu trackers and tools"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <Link
            href="/trackers"
            className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] hover:underline mr-1 shrink-0"
          >
            <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Track &amp; Rate Menus:</span>
          </Link>
          {featured.map((cat) => (
            <Link
              key={cat.brandSlug}
              href={`/brands/${cat.brandSlug}#menu-tracker`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors whitespace-nowrap"
            >
              <BrandLogo slug={cat.brandSlug} name={cat.brandName} size="sm" />
              <span>{cat.brandName}</span>
            </Link>
          ))}
          <Link
            href="/trackers"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-brand)]/35 bg-[var(--accent-brand)]/8 hover:bg-[var(--accent-brand)]/15 px-2.5 py-1 text-[11px] font-extrabold text-[var(--accent-brand)] transition-colors whitespace-nowrap"
          >
            All {totalTrackers} →
          </Link>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px] font-bold">
          <Link
            href="/taste"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[var(--text-primary)] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
            {savedCount > 0 ? `My Taste Profile (${savedCount})` : "Taste Profile"}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      id="menu-trackers"
      aria-labelledby="home-menu-trackers-heading"
      className="scroll-mt-24 space-y-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--accent-brand)] flex items-center gap-1.5">
            <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
            Interactive Menu Trackers
          </p>
          <CopyableTitle
            as="h2"
            id="home-menu-trackers-heading"
            anchor="menu-trackers"
            className="text-lg sm:text-xl font-black text-[var(--text-primary)] tracking-tight leading-snug mt-0.5"
          >
            Rate What You&apos;ve Tried &amp; Watch Upcoming Drops
          </CopyableTitle>
        </div>

        <Link
          href="/trackers"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-3 py-1.5 text-xs font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors whitespace-nowrap"
        >
          All {totalTrackers} Trackers
          <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 pb-1 sm:pb-0">
        {featured.map((cat) => {
          let ratedCount = 0;
          for (const item of cat.items) {
            if (ratings[makeRatingKey(cat.catalogId, item.slug)]) {
              ratedCount += 1;
            }
          }
          const onNowCount = cat.items.filter(
            (i) => resolveCatalogItemStatus(i) === "new-drop"
          ).length;
          const spotlight =
            cat.items.find((i) => resolveCatalogItemStatus(i) === "new-drop")?.name ||
            cat.items.find((i) => resolveCatalogItemStatus(i) !== "archived")?.name ||
            cat.items[0]?.name ||
            "";
          const showPhoto = Boolean(cat.heroImage && !brokenImages[cat.brandSlug]);

          return (
            <Link
              key={cat.brandSlug}
              href={`/brands/${cat.brandSlug}#menu-tracker`}
              className="group w-[68vw] max-w-[240px] sm:w-auto sm:max-w-none shrink-0 snap-start rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-surface)] overflow-hidden flex flex-col justify-between shadow-2xs hover:shadow-md transition-all"
            >
              {/* Lush Real-Photo Cover Header */}
              <div className="relative h-28 w-full overflow-hidden bg-[var(--bg-muted-card)] border-b border-[var(--border-subtle)]">
                {showPhoto ? (
                  <>
                    <img
                      src={cat.heroImage}
                      alt={cat.heroImageAlt || `${cat.brandName} menu tracker`}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenImages((prev) => ({
                          ...prev,
                          [cat.brandSlug]: true,
                        }))
                      }
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <BrandCardBanner
                    brandSlug={cat.brandSlug}
                    brandName={cat.brandName}
                    compact
                  />
                )}

                {/* Floating Top-Left BrandLogo Pill */}
                <div className="absolute top-2.5 left-2.5 rounded-2xl bg-white/95 dark:bg-zinc-900/95 p-0.5 shadow-md ring-1 ring-black/10">
                  <BrandLogo slug={cat.brandSlug} name={cat.brandName} size="md" />
                </div>

                {/* Floating Top-Right Status / Rating Badge */}
                {ratedCount > 0 ? (
                  <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-full bg-amber-400 text-zinc-950 px-2 py-0.5 text-[10px] font-black shadow-sm tabular-nums">
                    <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    {ratedCount}/{cat.items.length}
                  </span>
                ) : onNowCount > 0 ? (
                  <span className="absolute top-2 right-2 rounded-full bg-[var(--accent-brand)] text-white px-2 py-0.5 text-[10px] font-extrabold shadow-sm tabular-nums">
                    {onNowCount} On Now
                  </span>
                ) : (
                  <span className="absolute top-2 right-2 rounded-full bg-black/70 text-white backdrop-blur-xs px-2 py-0.5 text-[10px] font-bold tabular-nums">
                    {cat.items.length} items
                  </span>
                )}

                {showPhoto && (
                  <span className="absolute bottom-2 left-2.5 right-2.5 text-sm font-black text-white drop-shadow-xs truncate">
                    {cat.brandName}
                  </span>
                )}
              </div>

              <div className="p-3 flex flex-col justify-between flex-1 gap-2">
                <div className="space-y-1">
                  {!showPhoto && (
                    <span className="text-sm font-black text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] truncate block transition-colors">
                      {cat.brandName}
                    </span>
                  )}
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug line-clamp-2">
                    {spotlight}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[var(--border-subtle)] text-[10px] font-extrabold">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[var(--text-secondary)] tabular-nums shrink-0">
                      {cat.items.length} items
                    </span>
                    {(() => {
                      if (dietaryHydrated && dietaryPrefs.length > 0) {
                        const matchCnt = cat.items.filter(
                          (i) =>
                            getMatchingUserDietaryPrefs(
                              getCatalogItemDietaryTags(i),
                              dietaryPrefs
                            ).length > 0
                        ).length;
                        if (matchCnt > 0) {
                          const label =
                            dietaryPrefs.length === 1
                              ? DIETARY_OPTION_MAP[dietaryPrefs[0]].shortLabel
                              : "Dietary";
                          return (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-700 text-white px-1.5 py-0.5 truncate">
                              <Leaf className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              {matchCnt} {label}
                            </span>
                          );
                        }
                        return null;
                      }
                      const dfCnt = cat.items.filter(
                        (i) => i.dairyFree || i.oatMilk
                      ).length;
                      if (dfCnt >= 2) {
                        return (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 truncate">
                            <Leaf className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {dfCnt} Dairy-Free
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <span className="text-[var(--accent-brand)] group-hover:translate-x-0.5 transition-transform shrink-0">
                    Track →
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
