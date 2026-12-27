"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";
import { BRANDS } from "@/data/articles";

const DEFAULT_FEATURED_BRAND_SLUGS = [
  "mcdonalds",
  "taco-bell",
  "crumbl",
  "trader-joes",
  "starbucks",
  "ben-and-jerrys",
  "aldi",
  "costco",
] as const;

interface HomeBrandShelfProps {
  followedBrands: string[];
}

/**
 * Pure visual "Brand Blocking" aisle (Grocery merchandising principle):
 * Lets readers scan iconic logos in <1 second and jump straight into a brand hub
 * with zero paragraph clutter. Prioritizes the reader's followed brands first.
 */
export function HomeBrandShelf({ followedBrands }: HomeBrandShelfProps) {
  const { shelfBrands, followedSet } = useMemo(() => {
    const bySlug = new Map(BRANDS.map((b) => [b.slug, b]));
    const fSet = new Set(followedBrands.map((s) => s.toLowerCase()));
    const picked: typeof BRANDS = [];
    const seen = new Set<string>();

    // Show user's followed brands first (up to 8)
    for (const slug of followedBrands) {
      const b = bySlug.get(slug.toLowerCase());
      if (b && !seen.has(b.slug)) {
        seen.add(b.slug);
        picked.push(b);
      }
      if (picked.length >= 8) break;
    }

    // Fill remaining slots with iconic high-velocity brands
    for (const slug of DEFAULT_FEATURED_BRAND_SLUGS) {
      if (picked.length >= 8) break;
      const b = bySlug.get(slug);
      if (b && !seen.has(b.slug)) {
        seen.add(b.slug);
        picked.push(b);
      }
    }

    return { shelfBrands: picked, followedSet: fSet };
  }, [followedBrands]);

  if (shelfBrands.length === 0) return null;

  return (
    <section
      id="brands-aisle"
      aria-labelledby="home-brand-shelf-heading"
      className="scroll-mt-24 space-y-3"
    >
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--accent-brand)]">
            {followedSet.size > 0 ? "Your Brand Aisle" : "Jump Straight to a Brand"}
          </p>
          <CopyableTitle
            as="h2"
            id="home-brand-shelf-heading"
            anchor="brands-aisle"
            className="text-base sm:text-lg font-black text-[var(--text-primary)] tracking-tight mt-0.5"
          >
            {followedSet.size > 0
              ? "Quick-Shop Your Favorites & Trending Chains"
              : "Tap Any Logo for Live Drops, Menus & Codes"}
          </CopyableTitle>
        </div>

        <Link
          href="/brands"
          className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent-brand)] hover:underline whitespace-nowrap shrink-0"
        >
          All {BRANDS.length} Brands
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3 pb-1 sm:pb-0">
        {shelfBrands.map((brand) => {
          const isFollowed = followedSet.has(brand.slug.toLowerCase());
          return (
            <Link
              key={brand.slug}
              href={`/brands/${brand.slug}`}
              className="group relative w-[108px] sm:w-auto shrink-0 snap-start rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-surface)] hover:shadow-sm px-2.5 py-3 flex flex-col items-center justify-center gap-2 text-center transition-all"
            >
              {isFollowed && (
                <span
                  title="Following"
                  className="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-[var(--accent-brand)]/15 text-[var(--accent-brand)]"
                >
                  <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                </span>
              )}
              <BrandLogo
                slug={brand.slug}
                name={brand.name}
                accentColor={brand.accentColor}
                size="lg"
                className="shadow-xs group-hover:scale-105 transition-transform"
              />
              <span className="text-[11px] font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors line-clamp-1 w-full">
                {brand.name}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
