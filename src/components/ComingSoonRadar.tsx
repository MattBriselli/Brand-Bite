"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  FlaskConical,
  History,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";
import { ARTICLES, type Article } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import {
  articleToRadarRecord,
  classifyRadarKind,
  cleanRadarDisplayTitle,
  findLaunchedFollowUp,
  formatShortMonthYear,
  liveItemToRadarRecord,
  pickJustLandedNote,
  type RadarKind,
  type RadarSourceRecord,
} from "@/lib/radar-lifecycle";
import {
  makeRatingKey,
  toggleWatchFlavor,
  useWatchlist,
} from "@/lib/taste-profile";

type RadarTab = "all" | RadarKind | "just-landed";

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

interface JustLandedEntry {
  id: string;
  launchRecord: RadarSourceRecord;
  earlierRecord: RadarSourceRecord;
  earlierDatePhrase: string;
}

function normalizeDedupKey(brandSlug: string, title: string): string {
  const words = cleanRadarDisplayTitle(title)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 3 &&
        ![
          "2026",
          "2027",
          "new",
          "with",
          "from",
          "just",
          "spotted",
          "review",
          "details",
          "flavor",
          "release",
          "info",
        ].includes(w)
    )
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
  /** Number of cards shown before expanding (defaults to 6; pass 3 for a clean 1-row homepage shelf) */
  defaultLimit?: number;
}

export function ComingSoonRadar({ liveItems, defaultLimit = 6 }: ComingSoonRadarProps) {
  const { watchlist } = useWatchlist();
  const [filter, setFilter] = useState<RadarTab>("all");
  const [expanded, setExpanded] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());

  const { entries, justLanded } = useMemo(() => {
    const nowMs = Date.now();
    const cutoffMs = nowMs - 35 * 24 * 60 * 60 * 1000;
    const landedWindowMs = nowMs - 21 * 24 * 60 * 60 * 1000;

    const allRecords: RadarSourceRecord[] = [
      ...(ARTICLES as Article[]).map(articleToRadarRecord),
      ...liveItems
        .filter((i) => Boolean(i?.title && i?.brandSlug && i.brandSlug !== "industry-wire"))
        .map(liveItemToRadarRecord),
    ];

    const out: RadarEntry[] = [];
    const landed: JustLandedEntry[] = [];
    const seenKeys = new Set<string>();
    const seenLandedKeys = new Set<string>();

    for (const rec of allRecords) {
      if (!rec.brandSlug || rec.brandSlug === "industry-wire") continue;
      if (rec.publishedMs && rec.publishedMs < cutoffMs) continue;

      const kind = classifyRadarKind(rec.title, rec.summary, rec.publishedMs, nowMs);
      if (!kind) continue;

      // Auto-retire Coming Soon items the moment a newer launched story exists for the same drop!
      if (kind === "coming-soon") {
        const launchFollowUp = findLaunchedFollowUp(rec, allRecords);
        if (launchFollowUp) {
          if (launchFollowUp.publishedMs >= landedWindowMs) {
            const landedKey = normalizeDedupKey(rec.brandSlug, launchFollowUp.title);
            if (!seenLandedKeys.has(landedKey)) {
              seenLandedKeys.add(landedKey);
              landed.push({
                id: `landed:${launchFollowUp.id}`,
                launchRecord: launchFollowUp,
                earlierRecord: rec,
                earlierDatePhrase: formatShortMonthYear(rec.publishedMs),
              });
            }
          }
          // Strictly pull down from Coming Soon — zero launched products allowed!
          continue;
        }
      }

      const dedup = normalizeDedupKey(rec.brandSlug, rec.title);
      if (seenKeys.has(dedup)) continue;
      seenKeys.add(dedup);

      const catalogId = `radar-${rec.brandSlug}`;
      out.push({
        id: rec.id,
        watchKey: makeRatingKey(catalogId, rec.watchSlug),
        watchSlug: rec.watchSlug,
        catalogId,
        kind,
        title: rec.title,
        brand: rec.brand,
        brandSlug: rec.brandSlug,
        dateLabel: rec.dateLabel,
        publishedMs: rec.publishedMs,
        image: rec.image,
        href: rec.href,
        isExternal: rec.isExternal,
        sourceLabel: rec.sourceLabel,
        isOriginal: rec.isOriginal,
      });
    }

    // Originals first, then photo-backed drops ahead of logo-only stubs, then newest first
    const hasUsablePhoto = (img: string | null) =>
      Boolean(img && !/s\.w\.org\/images\/core\/emoji/i.test(img));
    out.sort((a, b) => {
      if (a.isOriginal !== b.isOriginal) return a.isOriginal ? -1 : 1;
      const aPhoto = hasUsablePhoto(a.image);
      const bPhoto = hasUsablePhoto(b.image);
      if (aPhoto !== bPhoto) return aPhoto ? -1 : 1;
      return b.publishedMs - a.publishedMs;
    });

    landed.sort((a, b) => b.launchRecord.publishedMs - a.launchRecord.publishedMs);

    return { entries: out.slice(0, 18), justLanded: landed.slice(0, 6) };
  }, [liveItems]);

  const counts = useMemo(() => {
    const c = { "coming-soon": 0, spotted: 0, "test-market": 0 };
    for (const e of entries) c[e.kind]++;
    return c;
  }, [entries]);

  const filtered = useMemo(() => {
    if (filter === "all") return entries;
    if (filter === "just-landed") return [];
    return entries.filter((e) => e.kind === filter);
  }, [entries, filter]);

  if (entries.length === 0 && justLanded.length === 0) return null;

  const visible = expanded ? filtered : filtered.slice(0, defaultLimit);

  return (
    <section
      id="coming-soon"
      aria-labelledby="coming-soon-radar-heading"
      className="scroll-mt-24 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs space-y-4 overflow-hidden"
    >
      {/* Header + Filter Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-indigo-600/12 dark:bg-indigo-400/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              <CalendarClock className="w-3 h-3 shrink-0" aria-hidden="true" />
              Early Radar
            </span>
            <CopyableTitle
              as="h2"
              id="coming-soon-radar-heading"
              anchor="coming-soon"
              className="text-base sm:text-lg font-black text-[var(--text-primary)] tracking-tight leading-snug"
            >
              Coming Soon &amp; Early Sightings
            </CopyableTitle>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Unlaunched drops auto-retire the moment they hit stores — tap Notify Me to save any release to your watchlist.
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
          {justLanded.length > 0 && (
            <button
              type="button"
              onClick={() => setFilter("just-landed")}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                filter === "just-landed"
                  ? "bg-emerald-700 text-white"
                  : "bg-emerald-600/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/20"
              }`}
            >
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              Just Landed ({justLanded.length})
            </button>
          )}
        </div>
      </div>

      {/* Just Landed View (paired launch story + "As we reported on [Date]" link) */}
      {filter === "just-landed" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {justLanded.map((pair) => {
            const launch = pair.launchRecord;
            const earlier = pair.earlierRecord;
            const launchPhoto =
              launch.image &&
              !brokenImages.has(pair.id) &&
              !/s\.w\.org\/images\/core\/emoji/i.test(launch.image)
                ? launch.image
                : null;
            return (
              <article
                key={pair.id}
                className="group rounded-2xl border border-emerald-600/25 bg-[var(--bg-muted-card)] flex flex-col justify-between min-w-0 overflow-hidden"
              >
                {launchPhoto && (
                  <div className="h-32 sm:h-36 w-full overflow-hidden bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] shrink-0">
                    <img
                      src={launchPhoto}
                      alt={launch.title}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenImages((prev) => {
                          const next = new Set(prev);
                          next.add(pair.id);
                          return next;
                        })
                      }
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                )}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <Link
                      href={`/brands/${launch.brandSlug}`}
                      aria-label={`${launch.brand} brand page`}
                      className="shrink-0 group/logo"
                    >
                      <BrandLogo
                        slug={launch.brandSlug}
                        name={launch.brand}
                        size={launchPhoto ? "md" : "xl"}
                        className="shadow-sm ring-1 ring-black/5 group-hover/logo:scale-105 transition-transform"
                      />
                    </Link>
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-600/12 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                        Now Available
                      </span>
                      <Link
                        href={`/brands/${launch.brandSlug}`}
                        className="block text-xs font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors truncate"
                      >
                        {launch.brand}
                      </Link>
                    </div>
                  </div>
                  {launch.isExternal ? (
                    <a
                      href={launch.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug block"
                    >
                      {launch.title}
                      <ExternalLink
                        className="inline-block w-3 h-3 ml-1 -mt-0.5 text-[var(--text-secondary)]"
                        aria-hidden="true"
                      />
                    </a>
                  ) : (
                    <Link
                      href={launch.href}
                      className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug block"
                    >
                      {launch.title}
                    </Link>
                  )}
                </div>

                {/* Varied, modest callback link to the earlier preview */}
                <div className="pt-2 border-t border-[var(--border-subtle)]/80 text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
                  <History className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-snug">
                    {pickJustLandedNote(pair.id, pair.earlierDatePhrase)}{" "}
                    {earlier.isExternal ? (
                      <a
                        href={earlier.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[var(--accent-brand)] hover:underline"
                      >
                        {earlier.title}
                      </a>
                    ) : (
                      <Link
                        href={earlier.href}
                        className="font-bold text-[var(--accent-brand)] hover:underline"
                      >
                        {earlier.title}
                      </Link>
                    )}
                  </span>
                </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <>
          {/* Active Early-Radar Cards Grid (Zero Already-Launched Products) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {visible.map((entry) => {
              const meta = KIND_META[entry.kind];
              const StatusIcon = meta.Icon;
              const isWatching = Boolean(watchlist[entry.watchKey]);
              const hasPhoto = Boolean(
                entry.image &&
                  !brokenImages.has(entry.id) &&
                  !/s\.w\.org\/images\/core\/emoji/i.test(entry.image)
              );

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
                  className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug block"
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
                  className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug block"
                >
                  {entry.title}
                </Link>
              );

              return (
                <article
                  key={entry.id}
                  data-radar-card={entry.id}
                  className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] flex flex-col justify-between hover:border-[var(--accent-brand)]/60 transition-colors min-w-0 overflow-hidden shadow-2xs"
                >
                  {hasPhoto && entry.image ? (
                    <div className="h-32 sm:h-36 w-full overflow-hidden bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] shrink-0">
                      <img
                        src={entry.image}
                        alt={entry.title}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setBrokenImages((prev) => {
                            const next = new Set(prev);
                            next.add(entry.id);
                            return next;
                          })
                        }
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  ) : (
                    <Link
                      href={`/brands/${entry.brandSlug}`}
                      aria-label={`${entry.brand} brand page`}
                      className="h-32 sm:h-36 w-full overflow-hidden bg-gradient-to-br from-[var(--bg-subtle)] via-[var(--bg-surface)] to-[var(--bg-muted-card)] border-b border-[var(--border-subtle)] flex items-center justify-center p-4 shrink-0 group/banner"
                    >
                      <BrandLogo
                        slug={entry.brandSlug}
                        name={entry.brand}
                        size="xl"
                        className="!w-20 !h-20 sm:!w-24 sm:!h-24 !p-2 shadow-md ring-1 ring-black/8 group-hover/banner:scale-105 transition-transform"
                      />
                    </Link>
                  )}

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3 min-w-0">
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        {hasPhoto && (
                          <Link
                            href={`/brands/${entry.brandSlug}`}
                            aria-label={`${entry.brand} brand page`}
                            className="shrink-0 group/logo"
                          >
                            <BrandLogo
                              slug={entry.brandSlug}
                              name={entry.brand}
                              size="xl"
                              className="shadow-sm ring-1 ring-black/5 group-hover/logo:scale-105 transition-transform"
                            />
                          </Link>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${meta.pillClass}`}
                          >
                            <StatusIcon className="w-2.5 h-2.5" aria-hidden="true" />
                            {meta.label}
                          </span>
                          <Link
                            href={`/brands/${entry.brandSlug}`}
                            className="block text-xs font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors truncate"
                          >
                            {entry.brand}
                          </Link>
                        </div>
                      </div>
                      {TitleLink}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/70">
                      <div className="flex items-center gap-1 min-w-0 text-[11px] text-[var(--text-secondary)]">
                        <span className="truncate">
                          {entry.isOriginal ? "Original" : entry.sourceLabel}
                        </span>
                        <span aria-hidden="true" className="shrink-0">
                          ·
                        </span>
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
                  </div>
                </article>
              );
            })}
          </div>

          {filtered.length > defaultLimit && (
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
        </>
      )}
    </section>
  );
}
