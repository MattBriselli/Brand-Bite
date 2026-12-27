"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  FlaskConical,
  Sparkles,
} from "lucide-react";
import { ARTICLES, type Article } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import {
  makeRatingKey,
  toggleWatchFlavor,
  useWatchlist,
} from "@/lib/taste-profile";

type RadarKind = "coming-soon" | "spotted" | "test-market";

interface RadarEntry {
  id: string;
  watchKey: string;
  watchSlug: string;
  catalogId: string;
  kind: RadarKind;
  title: string;
  brand: string;
  brandSlug: string;
  dateLabel: string;
  publishedMs: number;
  image: string | null;
  href: string;
  isExternal: boolean;
  sourceLabel: string;
  isOriginal: boolean;
}

const EXCLUDE_NON_DROP_RE =
  /\b(?:won['’]?t\s+buy|discontinu|closing|closed|worst|recall|lawsuit|boycott|biggest\s+changes|things\s+to\s+know|ranked|best\s+items\s+to\s+buy|history\s+of|why\s+we)\b/i;

const TEST_MARKET_RE =
  /\b(?:test\s+market|testing\s+new|testing\s+[a-z0-9'’\-\s]{2,28}\s+at\b|select\s+(?:test\s+)?locations|regional\s+test|pilot\s+menu)\b/i;

const SPOTTED_RE =
  /\b(?:spotted\s+(?:at|in|on)\b|^spotted\s*:|just\s+spotted|found\s+at\s+(?:walmart|target|costco|kroger|aldi|trader\s+joe|7-eleven|publix|meijer|amazon))\b/i;

const COMING_SOON_RE =
  /\b(?:2027\b|coming\s+soon|heading\s+to\s+stores|arriving\s+(?:in\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|fall|winter|soon|early)|launching\s+(?:in\s+)?(?:january|february|2027)|set\s+to\s+(?:debut|launch|arrive|drop)|preview|early\s+2027|january\s+2027|january\s+finds|kicks\s+off\s+2027|new\s+year\s+menu)\b/i;

function classifyRadarKind(title: string, summary = ""): RadarKind | null {
  const cleanTitle = title.replace(/\s+-\s+[^-]+$/, "").trim();
  if (EXCLUDE_NON_DROP_RE.test(cleanTitle)) return null;
  const combined = `${cleanTitle} ${summary.slice(0, 220)}`;
  if (TEST_MARKET_RE.test(combined)) return "test-market";
  if (SPOTTED_RE.test(cleanTitle)) return "spotted";
  if (COMING_SOON_RE.test(cleanTitle)) return "coming-soon";
  return null;
}

function cleanDisplayTitle(title: string): string {
  return title
    .replace(/^SPOTTED:\s*/i, "")
    .replace(/\s+-\s+[^-]+$/, "")
    .trim();
}

function normalizeDedupKey(brandSlug: string, title: string): string {
  const words = cleanDisplayTitle(title)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !["2026", "2027", "new", "with", "from", "just", "spotted", "review", "details", "flavor", "release", "info"].includes(w))
    .slice(0, 3)
    .join("-");
  return `${brandSlug}:${words}`;
}

const KIND_META: Record<
  RadarKind,
  { label: string; pillClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  "coming-soon": {
    label: "Coming Soon",
    pillClass:
      "bg-indigo-600/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300 border-indigo-600/20",
    Icon: CalendarClock,
  },
  spotted: {
    label: "Spotted on Shelves",
    pillClass:
      "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 border-emerald-600/20",
    Icon: Eye,
  },
  "test-market": {
    label: "Test Market",
    pillClass:
      "bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border-amber-600/20",
    Icon: FlaskConical,
  },
};

interface ComingSoonRadarProps {
  liveItems: LiveFeedItem[];
}

export function ComingSoonRadar({ liveItems }: ComingSoonRadarProps) {
  const { watchlist } = useWatchlist();
  const [filter, setFilter] = useState<"all" | RadarKind>("all");
  const [expanded, setExpanded] = useState(false);

  const entries = useMemo<RadarEntry[]>(() => {
    const out: RadarEntry[] = [];
    const seenKeys = new Set<string>();
    const cutoffMs = Date.now() - 35 * 24 * 60 * 60 * 1000;

    // 1. Prioritize BrandBite Originals first
    for (const article of ARTICLES as Article[]) {
      const kind = classifyRadarKind(article.title, article.excerpt);
      if (!kind) continue;
      const publishedMs = Date.parse(article.publishedTimestamp || article.publishedAt) || 0;
      if (publishedMs && publishedMs < cutoffMs) continue;
      const dedup = normalizeDedupKey(article.brandSlug, article.title);
      if (seenKeys.has(dedup)) continue;
      seenKeys.add(dedup);

      const catalogId = `radar-${article.brandSlug}`;
      const watchSlug = article.slug.toLowerCase();
      out.push({
        id: `orig:${article.slug}`,
        watchKey: makeRatingKey(catalogId, watchSlug),
        watchSlug,
        catalogId,
        kind,
        title: cleanDisplayTitle(article.title),
        brand: article.brand,
        brandSlug: article.brandSlug,
        dateLabel: article.publishedDateFormatted || article.publishedAt,
        publishedMs,
        image: article.image || null,
        href: `/reviews/${article.slug}`,
        isExternal: false,
        sourceLabel: "BrandBite Original",
        isOriginal: true,
      });
    }

    // 2. Pull vetted Live Wire early sightings, test markets & upcoming drops
    for (const item of liveItems) {
      if (!item?.title || !item?.brandSlug || item.brandSlug === "industry-wire") continue;
      const publishedMs = Date.parse(item.publishedAt) || 0;
      if (publishedMs && publishedMs < cutoffMs) continue;
      const kind = classifyRadarKind(item.title, item.excerpt || "");
      if (!kind) continue;
      const dedup = normalizeDedupKey(item.brandSlug, item.title);
      if (seenKeys.has(dedup)) continue;
      seenKeys.add(dedup);

      const catalogId = `radar-${item.brandSlug}`;
      const watchSlug = item.id.toLowerCase();
      out.push({
        id: `live:${item.id}`,
        watchKey: makeRatingKey(catalogId, watchSlug),
        watchSlug,
        catalogId,
        kind,
        title: cleanDisplayTitle(item.title),
        brand: item.brand,
        brandSlug: item.brandSlug,
        dateLabel: item.publishedFormatted,
        publishedMs,
        image: item.image || null,
        href: item.url,
        isExternal: true,
        sourceLabel: item.sourceName,
        isOriginal: false,
      });
    }

    // Originals first, then newest first
    out.sort((a, b) => {
      if (a.isOriginal !== b.isOriginal) return a.isOriginal ? -1 : 1;
      return b.publishedMs - a.publishedMs;
    });

    return out.slice(0, 18);
  }, [liveItems]);

  const counts = useMemo(() => {
    const c = { "coming-soon": 0, spotted: 0, "test-market": 0 };
    for (const e of entries) c[e.kind]++;
    return c;
  }, [entries]);

  const filtered = useMemo(() => {
    if (filter === "all") return entries;
    return entries.filter((e) => e.kind === filter);
  }, [entries, filter]);

  if (entries.length === 0) return null;

  const visible = expanded ? filtered : filtered.slice(0, 6);

  return (
    <section
      aria-labelledby="coming-soon-radar-heading"
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs space-y-4 overflow-hidden"
    >
      {/* Header + Filter Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-indigo-600/12 dark:bg-indigo-400/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              Early Radar
            </span>
            <h2
              id="coming-soon-radar-heading"
              className="text-base sm:text-lg font-black text-[var(--text-primary)] tracking-tight leading-snug"
            >
              Coming Soon &amp; Early Sightings
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Upcoming drops, shelf sightings &amp; test-market menus — tap Notify Me to save any release to your watchlist.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
              filter === "all"
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            All ({entries.length})
          </button>
          {(["coming-soon", "spotted", "test-market"] as RadarKind[]).map((k) => {
            if (counts[k] === 0) return null;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  filter === k
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {KIND_META[k].label} ({counts[k]})
              </button>
            );
          })}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visible.map((entry) => {
          const meta = KIND_META[entry.kind];
          const StatusIcon = meta.Icon;
          const isWatching = Boolean(watchlist[entry.watchKey]);

          const handleToggleWatch = (e: React.MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWatchFlavor({
              catalogId: entry.catalogId,
              flavorSlug: entry.watchSlug,
              name: entry.title,
              brand: entry.brand,
              brandSlug: entry.brandSlug,
              status: "upcoming",
              windowLabel: meta.label,
            });
          };

          const TitleLink = entry.isExternal ? (
            <a
              href={entry.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug"
            >
              {entry.title}
              <ExternalLink
                className="inline-block w-3 h-3 ml-1 -mt-0.5 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
            </a>
          ) : (
            <Link
              href={entry.href}
              className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug"
            >
              {entry.title}
            </Link>
          );

          return (
            <article
              key={entry.id}
              className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3 flex flex-col justify-between gap-2.5 hover:border-[var(--border-strong)] transition-colors min-w-0 overflow-hidden"
            >
              <div className="flex items-start gap-3 min-w-0">
                {entry.image && (
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-[var(--bg-subtle)] shrink-0 border border-[var(--border-subtle)]">
                    <img
                      src={entry.image}
                      alt={entry.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${meta.pillClass}`}
                    >
                      <StatusIcon className="w-2.5 h-2.5" aria-hidden="true" />
                      {meta.label}
                    </span>
                    <span className="text-[11px] font-bold text-[var(--text-secondary)] truncate">
                      {entry.brand}
                    </span>
                  </div>
                  {TitleLink}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]/70">
                <div className="flex items-center gap-1 min-w-0 text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">{entry.isOriginal ? "Original" : entry.sourceLabel}</span>
                  <span aria-hidden="true" className="shrink-0">·</span>
                  <span className="shrink-0 whitespace-nowrap">{entry.dateLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleWatch}
                  aria-pressed={isWatching}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    isWatching
                      ? "bg-[var(--accent-brand)] text-white"
                      : "bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent-brand)]"
                  }`}
                >
                  {isWatching ? (
                    <>
                      <BellRing className="w-3 h-3" aria-hidden="true" />
                      Watching
                    </>
                  ) : (
                    <>
                      <Bell className="w-3 h-3" aria-hidden="true" />
                      Notify Me
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length > 6 && (
        <div className="flex justify-center pt-0.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--border-strong)] px-4 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {expanded ? (
              <>
                Show fewer
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                Show all {filtered.length} upcoming &amp; spotted drops
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
}
