"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  CalendarClock,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  MapPin,
  Search,
  Sparkles,
} from "lucide-react";
import {
  COUNTRY_BY_CODE,
  TRACKED_COUNTRIES,
  type DropTimeline,
  type MapDropEntry,
} from "@/lib/global-drops";
import {
  WORLD_MAP_COUNTRIES,
  WORLD_MAP_GRATICULE_D,
} from "@/data/world-map-paths";
import { GlobalMenuComparator } from "@/components/GlobalMenuComparator";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";

type MapRegionZoom = "world" | "americas" | "europe" | "asia-pacific";

const REGION_VIEWBOX: Record<
  MapRegionZoom,
  { label: string; viewBox: string; pinScale: number }
> = {
  world: { label: "🌍 World", viewBox: "0 0 1000 480", pinScale: 1 },
  americas: { label: "🌎 Americas", viewBox: "75 35 375 385", pinScale: 0.72 },
  europe: { label: "🌍 Europe", viewBox: "420 50 220 140", pinScale: 0.42 },
  "asia-pacific": { label: "🌏 Asia-Pacific", viewBox: "620 90 345 320", pinScale: 0.72 },
};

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
      "bg-stone-500/12 text-stone-700 dark:text-stone-400/15 dark:text-stone-300 border-stone-500/20",
    Icon: Clock,
  },
};

interface GlobalDropsMapProps {
  drops: MapDropEntry[];
  lastSyncedAt?: string;
}

export function GlobalDropsMap({ drops: allDrops, lastSyncedAt }: GlobalDropsMapProps) {
  const [selectedCountry, setSelectedCountry] = useState<string>("ALL");
  const [hoveredCountry, setHoveredCountry] = useState<{
    name: string;
    code?: string;
  } | null>(null);
  const [regionZoom, setRegionZoom] = useState<MapRegionZoom>("world");
  const [timelineFilter, setTimelineFilter] = useState<"all" | DropTimeline>("all");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(24);
  const [brokenDropImgs, setBrokenDropImgs] = useState<Set<string>>(() => new Set());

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

  const activeRegion = REGION_VIEWBOX[regionZoom];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Page Hero */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border theme-band px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            Global Drop Atlas
          </div>
          <CopyableTitle
            as="h1"
            href="/map"
            className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight"
          >
            Fast Food &amp; Snack Drops Around the World
          </CopyableTitle>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
            Click any highlighted country or pin to explore current launches, upcoming releases, and past archive drops across{" "}
            <strong className="text-[var(--text-primary)]">{activeCountries.length} countries</strong> — or compare regional menus side-by-side.
          </p>
        </div>

        <a
          href="#menu-compare"
          className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors whitespace-nowrap"
        >
          Compare Menus
          <ArrowDownRight className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
        </a>
      </header>

      {/* Interactive World Map Card */}
      <section
        id="world-map"
        aria-label="Interactive global drops map"
        className="scroll-mt-20 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-sm space-y-4 overflow-hidden"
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

        {/* Natural Earth 110m Interactive Vector World Map */}
        <div className="relative rounded-2xl border border-[var(--border-subtle)] bg-[#0b1526] overflow-hidden">
          {/* Region Zoom Bar + Hover HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#09111f] border-b border-slate-800/90">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Zoom map region">
              {(Object.keys(REGION_VIEWBOX) as MapRegionZoom[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={regionZoom === key}
                  onClick={() => setRegionZoom(key)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    regionZoom === key
                      ? "bg-amber-400 text-slate-950"
                      : "bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white"
                  }`}
                >
                  {REGION_VIEWBOX[key].label}
                </button>
              ))}
            </div>

            <div className="text-[11px] font-semibold text-slate-300 min-h-[16px]">
              {hoveredCountry ? (
                hoveredCountry.code ? (
                  <span className="text-amber-300">
                    {COUNTRY_BY_CODE[hoveredCountry.code]?.flag}{" "}
                    {COUNTRY_BY_CODE[hoveredCountry.code]?.name} —{" "}
                    {countsByCountry[hoveredCountry.code] || 0} tracked drop
                    {(countsByCountry[hoveredCountry.code] || 0) === 1 ? "" : "s"} (click to filter)
                  </span>
                ) : (
                  <span className="text-slate-400">{hoveredCountry.name}</span>
                )
              ) : (
                <span className="text-slate-400">
                  Hover or tap any highlighted country · Natural Earth cartography
                </span>
              )}
            </div>
          </div>

          <svg
            viewBox={activeRegion.viewBox}
            className="w-full aspect-[1000/480] block select-none"
            role="img"
            aria-label="Interactive Natural Earth world map showing fast food and snack drops by country"
            onMouseLeave={() => setHoveredCountry(null)}
          >
            <defs>
              <radialGradient id="bb-map-ocean" cx="50%" cy="45%" r="72%">
                <stop offset="0%" stopColor="#14243e" />
                <stop offset="100%" stopColor="#08101e" />
              </radialGradient>
            </defs>
            <rect x="0" y="0" width="1000" height="480" fill="url(#bb-map-ocean)" />

            {/* Curved Natural Earth 30° latitude/longitude graticule */}
            <path
              d={WORLD_MAP_GRATICULE_D}
              fill="none"
              stroke="#243857"
              strokeWidth={0.55 * activeRegion.pinScale}
              opacity="0.55"
            />

            {/* Real Natural Earth 110m Country Polygons & National Borders */}
            <g strokeLinejoin="round" strokeLinecap="round">
              {WORLD_MAP_COUNTRIES.map((geo) => {
                const code = geo.code;
                const count = code ? countsByCountry[code] || 0 : 0;
                const isTracked = Boolean(code);
                const isSelected = Boolean(code && selectedCountry === code);
                const isIntlSelected = Boolean(
                  selectedCountry === "INTL" && code && code !== "US" && count > 0
                );
                const isHovered = hoveredCountry?.name === geo.name;

                let fill = "#1b2b44";
                let stroke = "#0d1729";
                if (isSelected) {
                  fill = "#eab308";
                  stroke = "#fef08a";
                } else if (isIntlSelected) {
                  fill = "#d97706";
                  stroke = "#fde68a";
                } else if (isTracked && count > 0) {
                  fill =
                    code === "US"
                      ? isHovered
                        ? "#e11d48"
                        : "#9f1239"
                      : isHovered
                        ? "#f59e0b"
                        : "#2a4670";
                  stroke = isHovered ? "#fbbf24" : "#4b6fa3";
                } else if (isHovered) {
                  fill = "#263b5c";
                  stroke = "#476693";
                }

                return (
                  <path
                    key={geo.id}
                    d={geo.d}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={(isSelected || isHovered ? 1.15 : 0.65) * activeRegion.pinScale}
                    className={
                      isTracked
                        ? "cursor-pointer transition-colors duration-150"
                        : "transition-colors duration-150"
                    }
                    onMouseEnter={() => setHoveredCountry({ name: geo.name, code })}
                    onClick={
                      code
                        ? () => handleSelectCountry(isSelected ? "ALL" : code)
                        : undefined
                    }
                  >
                    <title>
                      {code
                        ? `${COUNTRY_BY_CODE[code]?.name || geo.name}: ${count} drops`
                        : geo.name}
                    </title>
                  </path>
                );
              })}
            </g>

            {/* Interactive Country Drop Pins */}
            {TRACKED_COUNTRIES.map((country) => {
              const count = countsByCountry[country.code] || 0;
              const isSelected = selectedCountry === country.code;
              const isHovered = hoveredCountry?.code === country.code;
              const isDimmed =
                (selectedCountry !== "ALL" &&
                  selectedCountry !== "INTL" &&
                  !isSelected) ||
                (selectedCountry === "INTL" && country.code === "US") ||
                count === 0;
              const baseRadius = count >= 100 ? 13.5 : count >= 15 ? 11 : count > 0 ? 9 : 5.5;
              const radius = baseRadius * activeRegion.pinScale;

              return (
                <g
                  key={country.code}
                  transform={`translate(${country.x}, ${country.y})`}
                  onClick={() => handleSelectCountry(isSelected ? "ALL" : country.code)}
                  onMouseEnter={() =>
                    setHoveredCountry({ name: country.name, code: country.code })
                  }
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
                  {(isSelected || isHovered) && (
                    <circle
                      r={radius + 6 * activeRegion.pinScale}
                      fill="none"
                      stroke="#facc15"
                      strokeWidth={2 * activeRegion.pinScale}
                      opacity="0.95"
                    />
                  )}
                  {count > 0 && !isDimmed && (
                    <circle
                      r={radius + 3.5 * activeRegion.pinScale}
                      fill={country.code === "US" ? "var(--accent-brand-bright, #ff385c)" : "#facc15"}
                      opacity="0.28"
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
                            ? "var(--accent-brand-bright, #ff385c)"
                            : "#f59e0b"
                    }
                    stroke="#08101e"
                    strokeWidth={1.6 * activeRegion.pinScale}
                    opacity={isDimmed ? 0.35 : 1}
                  />
                  {count > 0 && (
                    <text
                      y={3 * activeRegion.pinScale}
                      textAnchor="middle"
                      fontSize={(count >= 100 ? 7.8 : 8.8) * activeRegion.pinScale}
                      fontWeight="800"
                      fill={isSelected ? "#0f172a" : "#ffffff"}
                    >
                      {count >= 1000 ? `${(count / 1000).toFixed(1)}k` : count}
                    </text>
                  )}
                  {(regionZoom !== "world" || isSelected || isHovered) && count > 0 && (
                    <text
                      y={radius + 9.5 * activeRegion.pinScale}
                      textAnchor="middle"
                      fontSize={7.8 * activeRegion.pinScale}
                      fontWeight="800"
                      fill="#f8fafc"
                      stroke="#08101e"
                      strokeWidth={2.4 * activeRegion.pinScale}
                      paintOrder="stroke"
                    >
                      {country.code}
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
            <span className="text-slate-400">
              Click any country shape, pin, or region zoom button
            </span>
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

      {/* Side-by-Side Global Menu Comparisons */}
      <GlobalMenuComparator
        drops={allDrops}
        lastSyncedAt={lastSyncedAt}
        onSelectCountryOnMap={(code) => {
          handleSelectCountry(code);
          if (typeof document !== "undefined") {
            const el = document.getElementById("world-map");
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "start" });
            } else if (typeof window !== "undefined") {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }
        }}
      />

      {/* Search + Results Grid */}
      <section id="worldwide-drops" className="scroll-mt-24 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CopyableTitle
            as="h2"
            anchor="worldwide-drops"
            className="text-lg sm:text-xl font-black text-[var(--text-primary)]"
          >
            {selectedCountry === "ALL"
              ? "Worldwide Drops"
              : selectedCountry === "INTL"
                ? "International Exclusives"
                : `${COUNTRY_BY_CODE[selectedCountry]?.flag} ${COUNTRY_BY_CODE[selectedCountry]?.name} Drops`}{" "}
            <span className="text-sm font-bold text-[var(--text-secondary)]">
              ({filteredDrops.length})
            </span>
          </CopyableTitle>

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
                      {drop.image && !brokenDropImgs.has(drop.id) ? (
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-[var(--bg-subtle)] shrink-0 border border-[var(--border-subtle)]">
                          <img
                            src={drop.image}
                            alt={drop.title}
                            loading="lazy"
                            decoding="async"
                            onError={() =>
                              setBrokenDropImgs((prev) => {
                                const next = new Set(prev);
                                next.add(drop.id);
                                return next;
                              })
                            }
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <BrandLogo
                          slug={drop.brandSlug}
                          name={drop.brand}
                          size="md"
                          className="shrink-0"
                        />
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
