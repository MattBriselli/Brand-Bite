"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ExternalLink,
  Leaf,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import {
  GLOBAL_MENU_COMPARISONS,
  QUICK_COMPARE_PRESETS,
  type CountryMenuItem,
} from "@/data/global-menu-comparisons";
import type { MapDropEntry } from "@/lib/global-drops";

const CATEGORY_PILL: Record<CountryMenuItem["category"], string> = {
  Signature:
    "bg-red-600/12 text-red-700 dark:bg-red-400/15 dark:text-red-300 border-red-600/20",
  "Sides & Dips":
    "bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border-amber-600/20",
  "Sweets & Drinks":
    "bg-pink-600/12 text-pink-700 dark:bg-pink-400/15 dark:text-pink-300 border-pink-600/20",
  Breakfast:
    "bg-orange-600/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300 border-orange-600/20",
  "Plant-Based":
    "bg-emerald-600/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 border-emerald-600/20",
};

interface GlobalMenuComparatorProps {
  drops: MapDropEntry[];
  onSelectCountryOnMap?: (countryCode: string) => void;
}

export function GlobalMenuComparator({
  drops,
  onSelectCountryOnMap,
}: GlobalMenuComparatorProps) {
  const [brandSlug, setBrandSlug] = useState<string>("mcdonalds");
  const [countryA, setCountryA] = useState<string>("US");
  const [countryB, setCountryB] = useState<string>("IE");

  const activeChain = useMemo(
    () =>
      GLOBAL_MENU_COMPARISONS.find((c) => c.brandSlug === brandSlug) ||
      GLOBAL_MENU_COMPARISONS[0],
    [brandSlug]
  );

  const profileA = useMemo(
    () =>
      activeChain.countries.find((c) => c.countryCode === countryA) ||
      activeChain.countries[0],
    [activeChain, countryA]
  );

  const profileB = useMemo(
    () =>
      activeChain.countries.find((c) => c.countryCode === countryB) ||
      activeChain.countries[1] ||
      activeChain.countries[0],
    [activeChain, countryB]
  );

  const handleSelectChain = (nextSlug: string) => {
    setBrandSlug(nextSlug);
    const nextChain = GLOBAL_MENU_COMPARISONS.find((c) => c.brandSlug === nextSlug);
    if (!nextChain) return;
    const codes = nextChain.countries.map((c) => c.countryCode);
    const nextA = codes.includes(countryA) ? countryA : codes[0];
    let nextB = codes.includes(countryB) && countryB !== nextA ? countryB : codes[1] || codes[0];
    if (nextB === nextA && codes.length > 1) {
      nextB = codes.find((c) => c !== nextA) || codes[0];
    }
    setCountryA(nextA);
    setCountryB(nextB);
  };

  const handleSwap = () => {
    const prevA = profileA.countryCode;
    const prevB = profileB.countryCode;
    setCountryA(prevB);
    setCountryB(prevA);
  };

  const getRecentDrops = (code: string) =>
    drops
      .filter((d) => d.brandSlug === activeChain.brandSlug && d.countryCode === code)
      .slice(0, 2);

  return (
    <section
      id="menu-compare"
      aria-labelledby="global-menu-compare-heading"
      className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-sm space-y-4 overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent-brand)]/12 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
              <UtensilsCrossed className="w-3 h-3 shrink-0" aria-hidden="true" />
              Side-by-Side
            </span>
            <h2
              id="global-menu-compare-heading"
              className="text-lg sm:text-xl font-black text-[var(--text-primary)] tracking-tight"
            >
              Compare Menus Around the World
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {activeChain.tagline}
          </p>
        </div>

        {/* Chain Selector Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {GLOBAL_MENU_COMPARISONS.map((chain) => (
            <button
              key={chain.brandSlug}
              type="button"
              aria-pressed={activeChain.brandSlug === chain.brandSlug}
              onClick={() => handleSelectChain(chain.brandSlug)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                activeChain.brandSlug === chain.brandSlug
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                  : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {chain.brandName}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Compare Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_COMPARE_PRESETS.map((preset) => {
          const active =
            activeChain.brandSlug === preset.brandSlug &&
            profileA.countryCode === preset.countryA &&
            profileB.countryCode === preset.countryB;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setBrandSlug(preset.brandSlug);
                setCountryA(preset.countryA);
                setCountryB(preset.countryB);
              }}
              className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                active
                  ? "border-[var(--accent-brand)] bg-[var(--accent-brand)]/10 text-[var(--accent-brand)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Country A vs Country B Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3">
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Country 1
          </span>
          <select
            aria-label="First country to compare"
            value={profileA.countryCode}
            onChange={(e) => setCountryA(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-extrabold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-brand)]"
          >
            {activeChain.countries.map((c) => (
              <option key={c.countryCode} value={c.countryCode}>
                {c.flag} {c.countryName}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={handleSwap}
          aria-label="Swap compared countries"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-3 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer sm:mt-4"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
          <span className="sm:hidden">Swap Countries</span>
        </button>

        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Country 2
          </span>
          <select
            aria-label="Second country to compare"
            value={profileB.countryCode}
            onChange={(e) => setCountryB(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-extrabold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-brand)]"
          >
            {activeChain.countries.map((c) => (
              <option key={c.countryCode} value={c.countryCode}>
                {c.flag} {c.countryName}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Side-by-Side Menu Comparison Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[profileA, profileB].map((profile, colIdx) => {
          const recentLive = getRecentDrops(profile.countryCode);
          return (
            <div
              key={`${profile.countryCode}-${colIdx}`}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-4 flex flex-col justify-between gap-3.5 min-w-0"
            >
              <div className="space-y-3">
                {/* Column Header */}
                <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-black text-[var(--text-primary)]">
                      {profile.flag} {activeChain.brandName} {profile.countryName}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                      {profile.vibe}
                    </p>
                  </div>
                  <a
                    href={profile.officialMenuUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition-colors whitespace-nowrap"
                  >
                    Official Menu
                    <ExternalLink className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                  </a>
                </div>

                {/* Regional Exclusives List */}
                <ul className="space-y-2">
                  {profile.exclusives.map((item) => (
                    <li
                      key={item.name}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${CATEGORY_PILL[item.category]}`}
                        >
                          {item.category}
                        </span>
                        {item.seasonal && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-600/12 dark:bg-indigo-400/15 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                            <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                            Seasonal
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-extrabold text-[var(--text-primary)] leading-snug">
                        {item.name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] leading-snug">
                        {item.note}
                      </p>
                    </li>
                  ))}
                </ul>

                {/* Dairy-Free / Plant-Based Watch */}
                <div className="rounded-xl border border-emerald-600/25 bg-emerald-600/[0.06] px-3 py-2 text-xs text-[var(--text-secondary)] flex items-start gap-2">
                  <Leaf
                    className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-[var(--text-primary)]">Plant-Based / Oat-Milk Watch:</strong>{" "}
                    {profile.plantBasedNote}
                  </span>
                </div>
              </div>

              {/* Recent Live Drops for this Chain + Country (if any) */}
              {recentLive.length > 0 && (
                <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      Recent {profile.countryName} Drops on BrandBite
                    </span>
                    {onSelectCountryOnMap && (
                      <button
                        type="button"
                        onClick={() => onSelectCountryOnMap(profile.countryCode)}
                        className="text-[11px] font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
                      >
                        Filter map →
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    {recentLive.map((d) =>
                      d.isExternal ? (
                        <a
                          key={d.id}
                          href={d.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-brand)] truncate"
                        >
                          • {d.title}
                        </a>
                      ) : (
                        <Link
                          key={d.id}
                          href={d.href}
                          className="block text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-brand)] truncate"
                        >
                          • {d.title}
                        </Link>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
