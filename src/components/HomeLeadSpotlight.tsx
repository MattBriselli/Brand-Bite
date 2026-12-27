"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Radio } from "lucide-react";
import { ARTICLES, type Article } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import { getArticleContentTier } from "@/lib/content-tier";

interface HomeLeadSpotlightProps {
  leadEditorial: Article | null;
  leadWireDispatch: LiveFeedItem | null;
  leadHasImage: boolean;
  onImageBroken: (id: string) => void;
}

export function HomeLeadSpotlight({
  leadEditorial,
  leadWireDispatch,
  leadHasImage,
  onImageBroken,
}: HomeLeadSpotlightProps) {
  const router = useRouter();
  if (!leadEditorial && !leadWireDispatch) return null;

  return (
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
                onError={() => onImageBroken(leadEditorial.id)}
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
                onError={() => onImageBroken(leadWireDispatch.id)}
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
  );
}
