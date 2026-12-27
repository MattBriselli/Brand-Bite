"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Leaf, ListChecks, Sparkles, Star } from "lucide-react";
import { BRAND_CATALOGS, type BrandCatalog } from "@/data/brand-catalogs";
import { resolveCatalogItemStatus } from "@/lib/timeliness";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandCardBanner } from "@/components/BrandCardBanner";
import { CopyableTitle } from "@/components/CopyableTitle";
import { DietaryPreferencesPicker } from "@/components/DietaryFilterBar";
import { FilteredEndPrompt } from "@/components/FilteredEndPrompt";
import { makeRatingKey, useRatings, useWatchlist } from "@/lib/taste-profile";
import {
  DIETARY_OPTION_MAP,
  getCatalogItemDietaryTags,
  getMatchingUserDietaryPrefs,
  useDietaryPreferences,
} from "@/lib/dietary-preferences";

type TrackerCategory =
  | "all"
  | "coffee"
  | "bakery"
  | "ice-cream"
  | "grocery"
  | "dairy-free";

const CATEGORY_MAP: Record<string, Exclude<TrackerCategory, "all" | "dairy-free">> = {
  starbucks: "coffee",
  dunkin: "coffee",
  "dutch-bros": "coffee",
  crumbl: "bakery",
  "girl-scout-cookies": "bakery",
  "levain-bakery": "bakery",
  "popup-bagels": "bakery",
  "insomnia-cookies": "bakery",
  "ben-and-jerrys": "ice-cream",
  "dairy-queen": "ice-cream",
  "baskin-robbins": "ice-cream",
  "salt-and-straw": "ice-cream",
  "jenis-ice-cream": "ice-cream",
  "trader-joes": "grocery",
  aldi: "grocery",
  costco: "grocery",
};

const DISPLAY_ORDER = [
  "crumbl",
  "girl-scout-cookies",
  "starbucks",
  "dunkin",
  "dutch-bros",
  "ben-and-jerrys",
  "dairy-queen",
  "baskin-robbins",
  "aldi",
  "costco",
  "trader-joes",
  "popup-bagels",
  "levain-bakery",
  "salt-and-straw",
  "jenis-ice-cream",
  "insomnia-cookies",
];

export function MenuTrackersHub() {
  const { ratings, ratingsList } = useRatings();
  const { watchlist, watchlistList } = useWatchlist();
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const [category, setCategory] = useState<TrackerCategory>("all");
  const [onlyMyDietary, setOnlyMyDietary] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const allCatalogs = useMemo(() => {
    const ordered: BrandCatalog[] = [];
    const seen = new Set<string>();
    for (const slug of DISPLAY_ORDER) {
      if (BRAND_CATALOGS[slug]) {
        ordered.push(BRAND_CATALOGS[slug]);
        seen.add(slug);
      }
    }
    for (const cat of Object.values(BRAND_CATALOGS)) {
      if (!seen.has(cat.brandSlug)) ordered.push(cat);
    }
    return ordered;
  }, []);

  const totalItems = useMemo(
    () => allCatalogs.reduce((sum, c) => sum + c.items.length, 0),
    [allCatalogs]
  );

  const dietaryMatchCatalogCount = useMemo(() => {
    if (!dietaryHydrated || dietaryPrefs.length === 0) return 0;
    return allCatalogs.filter((c) =>
      c.items.some(
        (item) =>
          getMatchingUserDietaryPrefs(getCatalogItemDietaryTags(item), dietaryPrefs)
            .length > 0
      )
    ).length;
  }, [allCatalogs, dietaryHydrated, dietaryPrefs]);

  const visibleCatalogs = useMemo(() => {
    return allCatalogs.filter((c) => {
      if (onlyMyDietary && dietaryPrefs.length > 0) {
        const hasMatch = c.items.some(
          (item) =>
            getMatchingUserDietaryPrefs(getCatalogItemDietaryTags(item), dietaryPrefs)
              .length > 0
        );
        if (!hasMatch) return false;
      }
      if (category === "all") return true;
      if (category === "dairy-free") {
        return c.items.some((i) => getCatalogItemDietaryTags(i).length > 0);
      }
      return CATEGORY_MAP[c.brandSlug] === category;
    });
  }, [allCatalogs, category, onlyMyDietary, dietaryPrefs]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 space-y-6">
      {/* Calm, Focused Header */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent-brand)] flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
              Interactive Menu Trackers
            </p>
            <CopyableTitle
              as="h1"
              href="/trackers"
              className="hero-headline font-black text-[var(--text-primary)] tracking-tight"
            >
              Track, Rate &amp; Watch Your Favorite Menus
            </CopyableTitle>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              Pick a brand to rate what you&apos;ve tried 1–5★, filter by your dietary &amp; alt-milk preferences, and tap{" "}
              <strong className="text-[var(--text-primary)]">Notify Me</strong> on upcoming or vault flavors so you never miss a drop.
            </p>
          </div>

          <Link
            href="/taste"
            className="inline-flex items-center gap-2 rounded-2xl border border-[var(--accent-brand)]/35 bg-[var(--accent-brand)]/8 hover:bg-[var(--accent-brand)]/14 px-4 py-2.5 text-xs font-extrabold text-[var(--text-primary)] transition-colors shrink-0"
          >
            <Sparkles className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
            <span>
              {ratingsList.length > 0 || watchlistList.length > 0
                ? `${ratingsList.length} rated · ${watchlistList.length} watching — Taste Profile →`
                : "View Your Taste Profile →"}
            </span>
          </Link>
        </div>

        {/* Category + Personalized Dietary Filter Bar */}
        <div
          className="flex flex-wrap items-center gap-1.5 pt-1"
          role="group"
          aria-label="Filter menu trackers by category or dietary preference"
        >
          {(
            [
              { id: "all", label: `All Trackers (${allCatalogs.length})` },
              { id: "coffee", label: "Coffee & Drinks" },
              { id: "bakery", label: "Cookies & Bagels" },
              { id: "ice-cream", label: "Ice Cream" },
              { id: "grocery", label: "Grocery & Warehouse" },
              { id: "dairy-free", label: "Dietary-Friendly" },
            ] as const
          ).map((pill) => {
            const active = category === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(pill.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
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
            matchCount={dietaryMatchCatalogCount}
          />
          <span className="ml-auto text-xs font-semibold text-[var(--text-secondary)] hidden sm:inline">
            {totalItems} verified menu items tracked live
          </span>
        </div>
      </header>

      {/* Visual Modern 2-Column Tracker Grid */}
      {visibleCatalogs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-2.5">
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            No menu trackers match your active filter combination.
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Try resetting filters to browse all {allCatalogs.length} interactive menu trackers.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setOnlyMyDietary(false);
            }}
            className="inline-flex items-center rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer"
          >
            Show All Trackers ({allCatalogs.length})
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visibleCatalogs.map((cat) => {
          let ratedCount = 0;
          let watchedCount = 0;
          for (const item of cat.items) {
            const k = makeRatingKey(cat.catalogId, item.slug);
            if (ratings[k]) ratedCount += 1;
            if (watchlist[k]) watchedCount += 1;
          }
          const pct = Math.round((ratedCount / cat.items.length) * 100);
          const onNowItems = cat.items.filter(
            (i) => resolveCatalogItemStatus(i) === "new-drop"
          );
          const upcomingItems = cat.items.filter(
            (i) => resolveCatalogItemStatus(i) === "upcoming"
          );
          const userDietaryMatches =
            dietaryHydrated && dietaryPrefs.length > 0
              ? cat.items.filter(
                  (i) =>
                    getMatchingUserDietaryPrefs(
                      getCatalogItemDietaryTags(i),
                      dietaryPrefs
                    ).length > 0
                ).length
              : 0;
          const userDietaryLabel =
            dietaryPrefs.length === 1
              ? DIETARY_OPTION_MAP[dietaryPrefs[0]].shortLabel
              : "Dietary";
          const dfCount = cat.items.filter((i) => i.dairyFree || i.oatMilk).length;
          const gfCount = cat.items.filter((i) => i.glutenFree).length;
          const showPhoto = Boolean(cat.heroImage && !brokenImages[cat.brandSlug]);

          return (
            <Link
              key={cat.brandSlug}
              href={`/brands/${cat.brandSlug}#menu-tracker`}
              className="group rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-surface)] overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-all"
            >
              {/* Crisp Real-Photo Cover Header */}
              <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-[var(--bg-muted-card)] border-b border-[var(--border-subtle)]">
                {showPhoto ? (
                  <>
                    <img
                      src={cat.heroImage}
                      alt={cat.heroImageAlt || `${cat.brandName} interactive menu tracker`}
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
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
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

                {/* Top-right item count pill */}
                <span className="absolute top-3 right-3 rounded-full bg-black/70 text-white backdrop-blur-xs px-2.5 py-1 text-[11px] font-extrabold tabular-nums">
                  {cat.items.length} items
                </span>

                {/* Bottom-left brand overlay on photo */}
                {showPhoto && (
                  <div className="absolute bottom-3 left-4 right-4 flex items-center gap-3 min-w-0">
                    <div className="rounded-xl bg-white/95 dark:bg-zinc-900/95 p-0.5 shadow-md ring-1 ring-black/10 shrink-0">
                      <BrandLogo slug={cat.brandSlug} name={cat.brandName} size="md" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-xl font-black text-white drop-shadow-xs truncate">
                        {cat.brandName}
                      </h2>
                      <p className="text-xs font-semibold text-white/85 truncate drop-shadow-xs">
                        {cat.title}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-5 flex flex-col justify-between flex-1 gap-4">
                <div className="space-y-3">
                  {!showPhoto && (
                    <div className="flex items-center gap-3 min-w-0">
                      <BrandLogo slug={cat.brandSlug} name={cat.brandName} size="md" />
                      <div className="min-w-0">
                        <h2 className="text-lg font-black text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors truncate">
                          {cat.brandName}
                        </h2>
                        <p className="text-xs font-semibold text-[var(--text-secondary)] truncate">
                          {cat.title}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Live highlights: On Now / Upcoming / Oat Milk */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    {onNowItems.length > 0 && (
                      <span className="rounded-md bg-[var(--accent-brand)] text-white px-2 py-0.5">
                        {onNowItems.length} On Now
                      </span>
                    )}
                    {upcomingItems.length > 0 && (
                      <span className="rounded-md bg-violet-500/12 border border-violet-500/30 text-violet-700 dark:text-violet-300 px-2 py-0.5">
                        {upcomingItems.length} Upcoming
                      </span>
                    )}
                    {userDietaryMatches > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-700 text-white px-2 py-0.5">
                        <Leaf className="w-3 h-3" aria-hidden="true" />
                        {userDietaryMatches} {userDietaryLabel}
                      </span>
                    ) : (
                      <>
                        {dfCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-2 py-0.5">
                            <Leaf className="w-3 h-3" aria-hidden="true" />
                            {dfCount} Dairy-Free
                          </span>
                        )}
                        {gfCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 px-2 py-0.5">
                            {gfCount} GF
                          </span>
                        )}
                      </>
                    )}
                    {watchedCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-brand)]/10 text-[var(--accent-brand)] px-2 py-0.5">
                        <Bell className="w-3 h-3 fill-current" aria-hidden="true" />
                        {watchedCount} watching
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                    {onNowItems.length > 0
                      ? `On menus now: ${onNowItems
                          .slice(0, 3)
                          .map((i) => i.name)
                          .join(", ")}.`
                      : cat.subtitle}
                  </p>
                </div>

                {/* Clean Personal Progress Footer */}
                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                      <Star
                        className={`w-3 h-3 ${
                          ratedCount > 0 ? "fill-amber-400 text-amber-400" : ""
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {ratedCount > 0
                          ? `${ratedCount} of ${cat.items.length} rated`
                          : "Not rated yet"}
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full max-w-[180px] rounded-full bg-[var(--bg-subtle)] overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--accent-brand)] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-muted-card)] group-hover:bg-[var(--accent-brand)] group-hover:text-white px-3 py-1.5 text-xs font-extrabold text-[var(--text-primary)] transition-colors shrink-0">
                    Open Tracker
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      )}

      {(category !== "all" || onlyMyDietary) && (
        <FilteredEndPrompt
          shownCount={visibleCatalogs.length}
          totalCount={allCatalogs.length}
          itemNoun="menu trackers"
          onReset={() => {
            setCategory("all");
            setOnlyMyDietary(false);
          }}
        />
      )}
    </div>
  );
}
