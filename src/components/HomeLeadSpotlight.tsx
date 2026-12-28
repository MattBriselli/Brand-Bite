"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Flame, Radio, Star } from "lucide-react";
import { ARTICLES, type Article } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";
import { getArticleContentTier } from "@/lib/content-tier";

export interface FrontPageRailItem {
  id: string;
  brand: string;
  brandSlug: string;
  title: string;
  image?: string | null;
  recencyLabel: string;
  badgeLabel?: string;
  isOriginal: boolean;
  onSelect: () => void;
}

interface HomeLeadSpotlightProps {
  leadEditorial: Article | null;
  leadWireDispatch: LiveFeedItem | null;
  leadHasImage: boolean;
  onImageBroken: (id: string) => void;
  railItems?: FrontPageRailItem[];
  railHeading?: string;
  railEyebrow?: string;
  isPersonalizedRail?: boolean;
}

/**
 * Newspaper Broadsheet Front Page (Zone 1 — Above the Fold):
 * - Left 8 cols: ONE undisputed Center of Visual Impact (CVI) with dominant food art + headline.
 * - Right 4 cols: Tight 4-item "Today's Top Bites" rail anchored by crisp BrandLogos.
 * Follows Poynter EyeTrack & Hick's Law: 1 dominant visual anchor + 4 clean secondary entry points.
 */
export function HomeLeadSpotlight({
  leadEditorial,
  leadWireDispatch,
  leadHasImage,
  onImageBroken,
  railItems = [],
  railHeading = "Today's Top Bites",
  railEyebrow = "Front Page Wire",
  isPersonalizedRail = false,
}: HomeLeadSpotlightProps) {
  const router = useRouter();
  if (!leadEditorial && !leadWireDispatch) return null;

  const hasRail = railItems.length > 0;

  return (
    <section
      aria-labelledby="hero-section-label"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch"
    >
      {/* Left 8 cols: Dominant Centerpiece (CVI) */}
      <div className={hasRail ? "lg:col-span-8 flex flex-col" : "lg:col-span-12 flex flex-col"}>
        {leadEditorial ? (
          <article
            onClick={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest("a, button")) return;
              if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
              router.push(`/reviews/${leadEditorial.slug}`);
            }}
            className="group flex-1 rounded-3xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)]/60 bg-[var(--bg-surface)] overflow-hidden shadow-sm flex flex-col cursor-pointer transition-all"
          >
            {leadHasImage && leadEditorial.image && (
              <Link
                href={`/reviews/${leadEditorial.slug}`}
                className="relative w-full h-56 sm:h-72 lg:h-[320px] shrink-0 overflow-hidden bg-[var(--bg-subtle)] block border-b border-[var(--border-subtle)]"
              >
                <img
                  src={leadEditorial.image}
                  alt={leadEditorial.imageAlt}
                  width={960}
                  height={540}
                  decoding="async"
                  fetchPriority="high"
                  onError={() => onImageBroken(leadEditorial.id)}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                  aria-hidden="true"
                />
                {/* Crisp floating BrandLogo + Tier pill on photo */}
                <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                  {(() => {
                    const heroTier = getArticleContentTier(leadEditorial);
                    return (
                      <span
                        id="hero-section-label"
                        className={`rounded-lg px-2.5 py-1 text-[11px] uppercase tracking-wider font-extrabold shadow-sm ${heroTier.pillClasses}`}
                      >
                        {heroTier.shortLabel}
                      </span>
                    );
                  })()}
                  {leadEditorial.review && (
                    <span className="rounded-lg bg-black/75 text-white backdrop-blur-xs px-2.5 py-1 text-[11px] font-extrabold tabular-nums shadow-sm">
                      {leadEditorial.review.rating.toFixed(1)}/10 • {leadEditorial.review.verdict}
                    </span>
                  )}
                </div>
                <div className="absolute bottom-3.5 left-3.5 flex items-center gap-2.5">
                  <BrandLogo
                    slug={leadEditorial.brandSlug}
                    name={leadEditorial.brand}
                    size="md"
                    className="shadow-md ring-2 ring-white/80"
                  />
                  <span className="rounded-full bg-black/70 text-white backdrop-blur-xs px-2.5 py-0.5 text-xs font-extrabold">
                    {leadEditorial.brand}
                  </span>
                </div>
              </Link>
            )}

            <div className="p-5 sm:p-6 flex-1 min-w-0 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                {!leadHasImage && (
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
                    <span className="text-[var(--text-secondary)] font-semibold">
                      {leadEditorial.publishedDateFormatted}
                    </span>
                  </div>
                )}

                <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight leading-[1.15]">
                  <Link
                    href={`/reviews/${leadEditorial.slug}`}
                    className="group-hover:text-[var(--accent-brand)] transition-colors"
                  >
                    {leadEditorial.title}
                  </Link>
                </h1>

                <p className="text-sm sm:text-[15px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed max-w-2xl">
                  {leadEditorial.tldr || leadEditorial.excerpt}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]/70">
                <div className="flex items-center gap-3">
                  <Link
                    href={`/reviews/${leadEditorial.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] px-4 py-2 text-xs sm:text-sm font-extrabold text-[var(--pill-active-text)] hover:bg-[var(--accent-brand-hover)] transition-colors shadow-xs"
                  >
                    Read Full Guide
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {leadEditorial.publishedDateFormatted}
                  </span>
                </div>

                <Link
                  href="/reviews"
                  className="text-xs font-extrabold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors"
                >
                  All Originals ({ARTICLES.length}) →
                </Link>
              </div>
            </div>
          </article>
        ) : leadWireDispatch ? (
          <article className="group flex-1 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-sm flex flex-col">
            {leadHasImage && leadWireDispatch.image && (
              <a
                href={leadWireDispatch.url}
                target="_blank"
                rel="noopener noreferrer"
                className="relative w-full h-56 sm:h-72 lg:h-[320px] shrink-0 overflow-hidden bg-[var(--bg-subtle)] block border-b border-[var(--border-subtle)]"
              >
                <img
                  src={leadWireDispatch.image}
                  alt={`${leadWireDispatch.brand} — ${leadWireDispatch.title}`}
                  width={960}
                  height={540}
                  decoding="async"
                  fetchPriority="high"
                  onError={() => onImageBroken(leadWireDispatch.id)}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                />
              </a>
            )}
            <div className="p-5 sm:p-6 flex-1 min-w-0 flex flex-col justify-between gap-4">
              <div className="space-y-2">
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

                <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight leading-[1.15]">
                  <a
                    href={leadWireDispatch.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[var(--accent-brand)] transition-colors"
                  >
                    {leadWireDispatch.title}
                  </a>
                </h1>

                <p className="text-sm text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                  {leadWireDispatch.excerpt}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]/70">
                <a
                  href={leadWireDispatch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] px-4 py-2 text-xs sm:text-sm font-extrabold text-[var(--pill-active-text)] hover:bg-[var(--accent-brand-hover)] transition-colors"
                >
                  Read at {leadWireDispatch.sourceName}
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </article>
        ) : null}
      </div>

      {/* Right 4 cols: Scannable Broadsheet Rail ("Today's Top Bites") */}
      {hasRail && (
        <aside
          id="top-bites"
          data-track-section="top_bites_rail"
          aria-labelledby="front-page-rail-heading"
          className="scroll-mt-24 lg:col-span-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--accent-brand)] inline-flex items-center gap-1">
                  {isPersonalizedRail ? (
                    <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                  ) : (
                    <Flame className="w-3 h-3" aria-hidden="true" />
                  )}
                  {railEyebrow}
                </p>
                <CopyableTitle
                  as="h2"
                  id="front-page-rail-heading"
                  anchor="top-bites"
                  className="text-base font-black text-[var(--text-primary)] tracking-tight"
                >
                  {railHeading}
                </CopyableTitle>
              </div>
              <Link
                href="/live"
                className="text-[11px] font-extrabold text-[var(--accent-brand)] hover:underline whitespace-nowrap"
              >
                Live Wire →
              </Link>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]/80">
              {railItems.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onSelect}
                  className="group w-full text-left py-2.5 first:pt-1 last:pb-1 flex items-center gap-3 cursor-pointer"
                >
                  {item.image ? (
                    <div className="relative w-20 h-16 rounded-xl overflow-hidden bg-[var(--bg-subtle)] border border-[var(--border-subtle)] shrink-0 shadow-2xs">
                      <img
                        src={item.image}
                        alt={`${item.brand} — ${item.title}`}
                        loading="lazy"
                        decoding="async"
                        onError={() => onImageBroken(item.id)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  ) : (
                    <BrandLogo
                      slug={item.brandSlug}
                      name={item.brand}
                      size="md"
                      className="shrink-0 shadow-2xs group-hover:scale-105 transition-transform"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold">
                      <span className="text-[var(--accent-brand)] uppercase tracking-wide truncate">
                        {item.brand}
                      </span>
                      <span className="text-[var(--text-secondary)] shrink-0 whitespace-nowrap">
                        {item.badgeLabel || item.recencyLabel}
                      </span>
                    </div>
                    <p className="text-[13px] font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug">
                      {item.title}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <Link
            href="/live"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-3.5 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors"
          >
            Browse Full Live Wire
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </aside>
      )}
    </section>
  );
}
