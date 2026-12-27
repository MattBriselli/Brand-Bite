"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  MapPin,
  Search,
  Sparkles,
} from "lucide-react";
import { ARTICLES, type Article } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import {
  COUNTRY_BY_CODE,
  TRACKED_COUNTRIES,
  detectDropCountry,
  detectDropTimeline,
  type DropTimeline,
} from "@/lib/global-drops";

interface MapDropEntry {
  id: string;
  countryCode: string;
  timeline: DropTimeline;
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

const TIMELINE_META: Record<
  DropTimeline,
  { label: string; pillClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  current: {
    label: "Current",
    pillClass:
      "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 border-emerald-600/20",
    Icon: Flame,
  },
  upcoming: {
    label: "Upcoming",
    pillClass:
      "bg-indigo-600/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300 border-indigo-600/20",
    Icon: CalendarClock,
  },
  past: {
    label: "Past Archive",
    pillClass:
      "bg-stone-500/12 text-stone-700 dark:bg-stone-400/15 dark:text-stone-300 border-stone-500/20",
    Icon: Clock,
  },
};

interface GlobalDropsMapProps {
  liveItems: LiveFeedItem[];
}

export function GlobalDropsMap({ liveItems }: GlobalDropsMapProps) {
  const [selectedCountry, setSelectedCountry] = useState<string>("ALL");
  const [timelineFilter, setTimelineFilter] = useState<"all" | DropTimeline>("all");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(24);

  const allDrops = useMemo<MapDropEntry[]>(() => {
    const out: MapDropEntry[] = [];
    const seen = new Set<string>();
    const nowMs = Date.now();

    for (const article of ARTICLES as Article[]) {
      const publishedMs = Date.parse(article.publishedTimestamp || article.publishedAt) || 0;
      const countryCode = detectDropCountry(article.title, article.excerpt);
      const timeline = detectDropTimeline(article.title, article.excerpt, publishedMs, nowMs);
      const key = `orig:${article.slug}`;
      seen.add(key);
      out.push({
        id: key,
        countryCode,
        timeline,
        title: article.title,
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

    for (const item of liveItems) {
      if (!item?.title) continue;
      const publishedMs = Date.parse(item.publishedAt) || 0;
      const countryCode = detectDropCountry(item.title, item.excerpt || "");
      const timeline = detectDropTimeline(item.title, item.excerpt || "", publishedMs, nowMs);
      const cleanTitle = item.title.replace(/\s+-\s+[^-]+$/, "").trim();
      const key = `${countryCode}:${cleanTitle.toLowerCase().slice(0, 48)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `live:${item.id}`,
        countryCode,
        timeline,
        title: cleanTitle,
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

    out.sort((a, b) => {
      if (a.isOriginal !== b.isOriginal) return a.isOriginal ? -1 : 1;
      return b.publishedMs - a.publishedMs;
    });

    return out;
  }, [liveItems]);

  const timelineScopedDrops = useMemo(() => {
    if (timelineFilter === "all") return allDrops;
    return allDrops.filter((d) => d.timeline === timelineFilter);
  }, [allDrops, timelineFilter]);

  const countsByCountry = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of timelineScopedDrops) {
      counts[d.countryCode] = (counts[d.countryCode] || 0) + 1;
    }
    return counts;
  }, [timelineScopedDrops]);

  const timelineCounts = useMemo(() => {
    const base =
      selectedCountry === "ALL"
        ? allDrops
        : selectedCountry === "INTL"
          ? allDrops.filter((d) => d.countryCode !== "US")
          : allDrops.filter((d) => d.countryCode === selectedCountry);
    const c = { all: base.length, current: 0, upcoming: 0, past: 0 };
    for (const d of base) c[d.timeline]++;
    return c;
  }, [allDrops, selectedCountry]);

  const internationalTotal = useMemo(
    () => timelineScopedDrops.filter((d) => d.countryCode !== "US").length,
    [timelineScopedDrops]
  );

  const filteredDrops = useMemo(() => {
    let list = timelineScopedDrops;
    if (selectedCountry === "INTL") {
      list = list.filter((d) => d.countryCode !== "US");
    } else if (selectedCountry !== "ALL") {
      list = list.filter((d) => d.countryCode === selectedCountry);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.brand.toLowerCase().includes(q) ||
          (COUNTRY_BY_CODE[d.countryCode]?.name || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [timelineScopedDrops, selectedCountry, query]);

  const activeCountries = useMemo(
    () =>
      TRACKED_COUNTRIES.filter((c) => (countsByCountry[c.code] || 0) > 0).sort(
        (a, b) => (countsByCountry[b.code] || 0) - (countsByCountry[a.code] || 0)
      ),
    [countsByCountry]
  );

  const handleSelectCountry = (code: string) => {
    setSelectedCountry(code);
    setVisibleCount(24);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Page Hero */}
      <header className="space-y-2.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600/12 dark:bg-indigo-400/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
          Global Drop Atlas
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight">
          Fast Food &amp; Snack Drops Around the World
        </h1>
        <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
          Tap any country on the map to explore current launches, upcoming releases, and past archive drops across{" "}
          <strong className="text-[var(--text-primary)]">{activeCountries.length} countries</strong>.
        </p>
      </header>

      {/* Interactive World Map Card */}
      <section
        aria-label="Interactive global drops map"
        className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-sm space-y-4 overflow-hidden"
      >
        {/* Timeline Filter Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter by timeline">
            {(
              [
                { id: "all", label: `All (${timelineCounts.all})` },
                { id: "current", label: `Current (${timelineCounts.current})` },
                { id: "upcoming", label: `Upcoming (${timelineCounts.upcoming})` },
                { id: "past", label: `Past (${timelineCounts.past})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={timelineFilter === tab.id}
                onClick={() => {
                  setTimelineFilter(tab.id);
                  setVisibleCount(24);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                  timelineFilter === tab.id
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={selectedCountry === "INTL"}
            onClick={() => handleSelectCountry(selectedCountry === "INTL" ? "ALL" : "INTL")}
            className={`inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              selectedCountry === "INTL"
                ? "bg-[var(--accent-brand)] text-white"
                : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            International Exclusives ({internationalTotal})
          </button>
        </div>

        {/* Stylized Interactive World Map SVG */}
        <div className="relative rounded-2xl border border-[var(--border-subtle)] bg-[#0c1424] overflow-hidden">
          <svg
            viewBox="0 0 1000 480"
            className="w-full h-auto block select-none"
            role="img"
            aria-label="World map showing fast food and snack drops by country"
          >
            <defs>
              <radialGradient id="bb-map-ocean" cx="50%" cy="45%" r="70%">
                <stop offset="0%" stopColor="#16233b" />
                <stop offset="100%" stopColor="#0a101d" />
              </radialGradient>
            </defs>
            <rect width="1000" height="480" fill="url(#bb-map-ocean)" />

            {/* Subtle latitude/longitude grid */}
            <g stroke="#22324d" strokeWidth="0.7" opacity="0.55">
              <line x1="0" y1="120" x2="1000" y2="120" />
              <line x1="0" y1="240" x2="1000" y2="240" />
              <line x1="0" y1="360" x2="1000" y2="360" />
              <line x1="250" y1="0" x2="250" y2="480" />
              <line x1="500" y1="0" x2="500" y2="480" />
              <line x1="750" y1="0" x2="750" y2="480" />
            </g>

            {/* Clean stylized continent silhouettes */}
            <g fill="#1e2f4b" stroke="#31496e" strokeWidth="1.2" strokeLinejoin="round">
              {/* North America */}
              <path d="M72,96 L152,66 L262,68 L314,98 L302,138 L272,158 L266,188 L234,218 L216,248 L194,252 L176,222 L152,196 L132,162 L92,138 Z" />
              {/* Greenland */}
              <path d="M332,42 L396,38 L412,72 L374,98 L342,84 Z" />
              {/* South America */}
              <path d="M248,266 L296,262 L352,292 L374,332 L346,388 L312,434 L288,430 L274,368 L252,318 Z" />
              {/* Europe */}
              <path d="M452,148 L466,118 L496,92 L548,88 L586,104 L574,148 L536,168 L494,174 L462,172 Z" />
              {/* Africa */}
              <path d="M462,194 L536,192 L584,224 L604,268 L576,348 L536,396 L502,382 L486,318 L448,256 Z" />
              {/* Asia */}
              <path d="M582,102 L688,78 L818,86 L892,118 L866,162 L836,204 L792,238 L742,248 L708,266 L678,236 L632,214 L584,182 Z" />
              {/* Japan & Philippines */}
              <path d="M846,154 L868,164 L860,196 L842,188 Z" />
              <path d="M808,238 L826,244 L824,268 L806,262 Z" />
              {/* Australia */}
              <path d="M786,328 L862,316 L902,348 L892,398 L836,408 L788,382 Z" />
            </g>

            {/* Interactive Country Pins */}
            {TRACKED_COUNTRIES.map((country) => {
              const count = countsByCountry[country.code] || 0;
              const isSelected = selectedCountry === country.code;
              const isDimmed =
                (selectedCountry !== "ALL" &&
                  selectedCountry !== "INTL" &&
                  !isSelected) ||
                (selectedCountry === "INTL" && country.code === "US") ||
                count === 0;
              const radius = count >= 100 ? 15 : count >= 15 ? 12 : count > 0 ? 10 : 6;

              return (
                <g
                  key={country.code}
                  transform={`translate(${country.x}, ${country.y})`}
                  onClick={() => handleSelectCountry(isSelected ? "ALL" : country.code)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`${country.name}: ${count} drops`}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectCountry(isSelected ? "ALL" : country.code);
                    }
                  }}
                >
                  {isSelected && (
                    <circle
                      r={radius + 9}
                      fill="none"
                      stroke="#facc15"
                      strokeWidth="2.5"
                      opacity="0.9"
                    />
                  )}
                  {count > 0 && !isDimmed && (
                    <circle
                      r={radius + 4}
                      fill={country.code === "US" ? "#ef4444" : "#facc15"}
                      opacity="0.22"
                    />
                  )}
                  <circle
                    r={radius}
                    fill={
                      isSelected
                        ? "#facc15"
                        : count === 0
                          ? "#475569"
                          : country.code === "US"
                            ? "#dc2626"
                            : "#f59e0b"
                    }
                    stroke="#0c1424"
                    strokeWidth="2"
                    opacity={isDimmed ? 0.35 : 1}
                  />
                  {count > 0 && (
                    <text
                      y="3.5"
                      textAnchor="middle"
                      fontSize={count >= 100 ? "8.5" : "9.5"}
                      fontWeight="800"
                      fill={isSelected ? "#0f172a" : "#ffffff"}
                    >
                      {count >= 1000 ? `${(count / 1000).toFixed(1)}k` : count}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Compact Map Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#09101d] border-t border-slate-800 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <MapPin className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              {selectedCountry === "ALL"
                ? "Showing all countries worldwide"
                : selectedCountry === "INTL"
                  ? "Showing all international exclusives (outside US)"
                  : `Filtered to ${COUNTRY_BY_CODE[selectedCountry]?.flag} ${COUNTRY_BY_CODE[selectedCountry]?.name}`}
            </span>
            <span className="text-slate-400">Tap any pin or country chip below to filter</span>
          </div>
        </div>

        {/* Country Selector Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSelectCountry("ALL")}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              selectedCountry === "ALL"
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            🌍 All ({timelineScopedDrops.length})
          </button>
          {activeCountries.map((country) => (
            <button
              key={country.code}
              type="button"
              onClick={() =>
                handleSelectCountry(selectedCountry === country.code ? "ALL" : country.code)
              }
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                selectedCountry === country.code
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                  : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {country.flag} {country.name} ({countsByCountry[country.code]})
            </button>
          ))}
        </div>
      </section>

      {/* Search + Results Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
            {selectedCountry === "ALL"
              ? "Worldwide Drops"
              : selectedCountry === "INTL"
                ? "International Exclusives"
                : `${COUNTRY_BY_CODE[selectedCountry]?.flag} ${COUNTRY_BY_CODE[selectedCountry]?.name} Drops`}{" "}
            <span className="text-sm font-bold text-[var(--text-secondary)]">
              ({filteredDrops.length})
            </span>
          </h2>

          <div className="relative w-full sm:w-72">
            <Search
              className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(24);
              }}
              placeholder="Search brand, flavor, or country…"
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-brand)]"
            />
          </div>
        </div>

        {filteredDrops.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
            <p className="text-sm font-extrabold text-[var(--text-primary)]">
              No drops match that filter yet
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Try switching the timeline tab to All or selecting another country.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredDrops.slice(0, visibleCount).map((drop) => {
                const country = COUNTRY_BY_CODE[drop.countryCode] || COUNTRY_BY_CODE.US;
                const tMeta = TIMELINE_META[drop.timeline];
                const StatusIcon = tMeta.Icon;

                return (
                  <article
                    key={drop.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-2.5 hover:border-[var(--border-strong)] transition-colors min-w-0 overflow-hidden"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {drop.image && (
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-[var(--bg-subtle)] shrink-0 border border-[var(--border-subtle)]">
                          <img
                            src={drop.image}
                            alt={drop.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {country.flag}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${tMeta.pillClass}`}
                          >
                            <StatusIcon className="w-2.5 h-2.5" aria-hidden="true" />
                            {tMeta.label}
                          </span>
                          <span className="text-[11px] font-bold text-[var(--text-secondary)] truncate">
                            {drop.brand}
                          </span>
                        </div>

                        {drop.isExternal ? (
                          <a
                            href={drop.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug block"
                          >
                            {drop.title}
                            <ExternalLink
                              className="inline-block w-3 h-3 ml-1 -mt-0.5 text-[var(--text-secondary)]"
                              aria-hidden="true"
                            />
                          </a>
                        ) : (
                          <Link
                            href={drop.href}
                            className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug block"
                          >
                            {drop.title}
                          </Link>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]/70">
                      <span className="truncate">{drop.sourceLabel}</span>
                      <span className="shrink-0">{drop.dateLabel}</span>
                    </div>
                  </article>
                );
              })}
            </div>

            {filteredDrops.length > visibleCount && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + 24)}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-5 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Load more drops ({filteredDrops.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
