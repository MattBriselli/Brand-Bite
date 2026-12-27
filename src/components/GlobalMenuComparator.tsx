"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  CheckCircle2,
  ExternalLink,
  Leaf,
  MapPinPlus,
  Send,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import {
  GLOBAL_MENU_COMPARISONS,
  QUICK_COMPARE_PRESETS,
  type CountryMenuItem,
} from "@/data/global-menu-comparisons";
import type { MapDropEntry } from "@/lib/global-drops";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";

const FEEDBACK_ENDPOINT = "https://api.eatbrandbite.com/feedback";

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

function formatVerifiedDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${months[monthIdx]} ${year}`;
}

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

  // Community tip form state ("Spot a Local Exclusive?")
  const [tipOpen, setTipOpen] = useState(false);
  const [tipBrand, setTipBrand] = useState("");
  const [tipCountry, setTipCountry] = useState("");
  const [tipItem, setTipItem] = useState("");
  const [tipNote, setTipNote] = useState("");
  const [tipWebsite, setTipWebsite] = useState("");
  const [tipSubmitting, setTipSubmitting] = useState(false);
  const [tipSent, setTipSent] = useState(false);
  const [tipError, setTipError] = useState<string | null>(null);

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
    let nextB =
      codes.includes(countryB) && countryB !== nextA
        ? countryB
        : codes[1] || codes[0];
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

  const handleOpenTip = () => {
    setTipOpen((open) => {
      const next = !open;
      if (next) {
        setTipBrand(activeChain.brandName);
        const preferredProfile =
          profileB.countryCode !== "US" ? profileB : profileA;
        setTipCountry(preferredProfile.countryName);
        setTipSent(false);
        setTipError(null);
      }
      return next;
    });
  };

  const handleSubmitTip = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = tipBrand.trim();
    const c = tipCountry.trim();
    const item = tipItem.trim();
    const note = tipNote.trim();
    if (!b || !c || item.length < 2) {
      setTipError("Please enter a brand, country, and the menu item you spotted.");
      return;
    }

    setTipSubmitting(true);
    setTipError(null);
    try {
      const composed = `[Global Menu Tip] ${b} (${c}) — ${item}${note ? ` | Note: ${note}` : ""}`;
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: "brand-request",
          message: composed,
          pagePath: "/map#menu-compare",
          website: tipWebsite.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setTipError(data?.error || "Couldn't submit right now — please try again.");
        return;
      }
      setTipSent(true);
      setTipItem("");
      setTipNote("");
    } catch {
      setTipError("Network hiccup — please try again in a moment.");
    } finally {
      setTipSubmitting(false);
    }
  };

  return (
    <section
      id="menu-compare"
      aria-labelledby="global-menu-compare-heading"
      className="scroll-mt-24 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-sm space-y-4 overflow-hidden"
    >
      {/* Header + Spot a Local Exclusive CTA */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--accent-brand)]/12 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
              <UtensilsCrossed className="w-3 h-3 shrink-0" aria-hidden="true" />
              Side-by-Side
            </span>
            <CopyableTitle
              as="h2"
              id="global-menu-compare-heading"
              anchor="menu-compare"
              className="text-lg sm:text-xl font-black text-[var(--text-primary)] tracking-tight"
            >
              Compare Menus Around the World
            </CopyableTitle>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {activeChain.tagline}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenTip}
          aria-expanded={tipOpen}
          className="inline-flex items-center gap-1.5 self-start shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-3.5 py-1.5 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <MapPinPlus className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
          Spot a Local Exclusive?
        </button>
      </div>

      {/* Expandable Community Tip Form */}
      {tipOpen && (
        <div className="rounded-2xl border border-[var(--accent-brand)]/35 bg-[var(--bg-muted-card)] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-black text-[var(--text-primary)]">
                Submit a Regional Exclusive or Menu Update
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Traveling or spotted a wild local item (or something that got discontinued)? Send it to the BrandBite desk!
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTipOpen(false)}
              aria-label="Close local exclusive tip form"
              className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {tipSent ? (
            <div className="rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              Thanks! Sent straight to the BrandBite desk — we verify official local menus and add top picks here.
            </div>
          ) : (
            <form onSubmit={handleSubmitTip} className="space-y-2.5">
              {/* Honeypot */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={tipWebsite}
                onChange={(e) => setTipWebsite(e.target.value)}
                className="hidden"
                aria-hidden="true"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={tipBrand}
                  onChange={(e) => setTipBrand(e.target.value)}
                  placeholder="Brand (e.g. McDonald's, Jollibee)"
                  required
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-brand)]"
                />
                <input
                  type="text"
                  value={tipCountry}
                  onChange={(e) => setTipCountry(e.target.value)}
                  placeholder="Country (e.g. Ireland, Brazil)"
                  required
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-brand)]"
                />
                <input
                  type="text"
                  value={tipItem}
                  onChange={(e) => setTipItem(e.target.value)}
                  placeholder="Item spotted (e.g. McPuff, Corn Pie)"
                  required
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-brand)]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={tipNote}
                  onChange={(e) => setTipNote(e.target.value)}
                  placeholder="Optional: quick taste note, dairy-free/oat-milk info, or official link"
                  className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-brand)]"
                />
                <button
                  type="submit"
                  disabled={tipSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:opacity-90 disabled:opacity-60 px-4 py-2 text-xs font-extrabold text-white transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {tipSubmitting ? "Sending…" : "Send Tip"}
                </button>
              </div>
              {tipError && (
                <p className="text-xs font-bold text-red-600 dark:text-red-400">
                  {tipError}
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {/* Chain Selector Tabs (Top 8 Global Chains) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {GLOBAL_MENU_COMPARISONS.map((chain) => (
          <button
            key={chain.brandSlug}
            type="button"
            aria-pressed={activeChain.brandSlug === chain.brandSlug}
            onClick={() => handleSelectChain(chain.brandSlug)}
            className={`inline-flex items-center gap-1.5 rounded-full pl-1.5 pr-3 py-1 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              activeChain.brandSlug === chain.brandSlug
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-2xs"
                : "bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-brand)]"
            }`}
          >
            <BrandLogo
              slug={chain.brandSlug}
              name={chain.brandName}
              size="xs"
              className="shrink-0"
            />
            <span>{chain.brandName}</span>
          </button>
        ))}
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
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-2xl border theme-band p-3">
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Country 1
          </span>
          <select
            aria-label="First country to compare"
            value={profileA.countryCode}
            onChange={(e) => setCountryA(e.target.value)}
            className="theme-input w-full rounded-xl border px-3 py-2 text-sm font-extrabold focus:outline-none cursor-pointer"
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
            className="theme-input w-full rounded-xl border px-3 py-2 text-sm font-extrabold focus:outline-none cursor-pointer"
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
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <a
                      href={profile.officialMenuUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] transition-colors whitespace-nowrap"
                    >
                      Official Menu
                      <ExternalLink className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                    </a>
                    <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                      Verified {formatVerifiedDate(profile.lastVerified)}
                    </span>
                  </div>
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
