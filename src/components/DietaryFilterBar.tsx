"use client";

import React, { useState } from "react";
import { Check, Leaf, SlidersHorizontal, X } from "lucide-react";
import {
  DIETARY_OPTIONS,
  DIETARY_OPTION_MAP,
  type DietaryFilterId,
  useDietaryPreferences,
} from "@/lib/dietary-preferences";

interface DietaryPickerProps {
  /** Compact inline mode for page filter bars vs full drawer/profile grid */
  variant?: "drawer" | "inline";
  /** For inline mode: whether the page is actively filtering to ONLY matching items */
  filterActive?: boolean;
  /** For inline mode: callback when user toggles "Filter by my dietary picks" */
  onFilterActiveChange?: (next: boolean) => void;
  /** Optional count of items matching the active dietary prefs on this page */
  matchCount?: number;
}

export function DietaryPreferencesPicker({
  variant = "drawer",
  filterActive = false,
  onFilterActiveChange,
  matchCount,
}: DietaryPickerProps) {
  const { dietaryPrefs, hydrated, toggle, clear } = useDietaryPreferences();
  const [open, setOpen] = useState(false);

  const altMilks = DIETARY_OPTIONS.filter((o) => o.group === "alt-milk");
  const restrictions = DIETARY_OPTIONS.filter((o) => o.group === "restriction");

  if (variant === "drawer") {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Leaf className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span className="text-xs font-extrabold text-[var(--text-primary)]">
              Dietary &amp; Alt-Milk Filters
            </span>
          </div>
          {hydrated && dietaryPrefs.length > 0 && (
            <button
              type="button"
              onClick={() => clear()}
              className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] cursor-pointer"
            >
              Clear ({dietaryPrefs.length})
            </button>
          )}
        </div>
        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
          Pick your dietary restrictions or go-to alt milk — we&apos;ll flag matching drops, menu tracker picks, and deals across every page.
        </p>

        <div className="space-y-2">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Dietary Restrictions
          </div>
          <div className="flex flex-wrap gap-1.5">
            {restrictions.map((opt) => {
              const active = hydrated && dietaryPrefs.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-emerald-700 text-white shadow-xs"
                      : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-emerald-600"
                  }`}
                >
                  {active && <Check className="w-3 h-3" aria-hidden="true" />}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Alt-Milk Preferences
          </div>
          <div className="flex flex-wrap gap-1.5">
            {altMilks.map((opt) => {
              const active = hydrated && dietaryPrefs.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-emerald-700 text-white shadow-xs"
                      : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-emerald-600"
                  }`}
                >
                  {active && <Check className="w-3 h-3" aria-hidden="true" />}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Inline page filter bar variant
  const hasPrefs = hydrated && dietaryPrefs.length > 0;
  const activeSummary =
    dietaryPrefs.length === 1
      ? DIETARY_OPTION_MAP[dietaryPrefs[0]].shortLabel
      : `${dietaryPrefs.length} Dietary`;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {hasPrefs && onFilterActiveChange && (
        <button
          type="button"
          aria-pressed={filterActive}
          onClick={() => onFilterActiveChange(!filterActive)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
            filterActive
              ? "bg-emerald-700 text-white shadow-xs"
              : "border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20"
          }`}
        >
          <Leaf className="w-3 h-3" aria-hidden="true" />
          <span>{activeSummary}</span>
          {typeof matchCount === "number" && (
            <span className="opacity-80 tabular-nums">({matchCount})</span>
          )}
        </button>
      )}

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
          open
            ? "border-emerald-600 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300"
            : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-emerald-600"
        }`}
      >
        {hasPrefs ? (
          <>
            <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
            <span>Edit Dietary</span>
          </>
        ) : (
          <>
            <Leaf className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Dietary &amp; Alt-Milk</span>
          </>
        )}
      </button>

      {open && (
        <div className="w-full mt-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Leaf className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Your Dietary &amp; Alt-Milk Picks (saved across every page)
            </span>
            <div className="flex items-center gap-2">
              {hasPrefs && (
                <button
                  type="button"
                  onClick={() => {
                    clear();
                    onFilterActiveChange?.(false);
                  }}
                  className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear all
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close dietary picker"
                className="p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DIETARY_OPTIONS.map((opt) => {
              const active = hydrated && dietaryPrefs.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    const wasEmpty = dietaryPrefs.length === 0;
                    const willBeEmpty = active && dietaryPrefs.length === 1;
                    toggle(opt.id);
                    if (wasEmpty && onFilterActiveChange) {
                      onFilterActiveChange(true);
                    } else if (willBeEmpty && onFilterActiveChange) {
                      onFilterActiveChange(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-emerald-700 text-white"
                      : "border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-emerald-600"
                  }`}
                >
                  {active && <Check className="w-3 h-3" aria-hidden="true" />}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Renders crisp, scannable dietary match pills on cards, tracker rows, or article headers.
 * Highlights user-matched preferences in emerald green!
 */
export function DietaryMatchBadges({
  tags,
  userPrefs = [],
  onlyWhenUserMatches = false,
  maxBadges = 3,
}: {
  tags: DietaryFilterId[];
  userPrefs?: DietaryFilterId[];
  onlyWhenUserMatches?: boolean;
  maxBadges?: number;
}) {
  if (!tags.length) return null;

  const prefSet = new Set(userPrefs);
  const matched = tags.filter((t) => prefSet.has(t));

  if (onlyWhenUserMatches && matched.length === 0) return null;

  // Prefer displaying the user's matched prefs first, then specific alt-milk/GF/vegan tags
  const ordered = Array.from(
    new Set([
      ...matched,
      ...tags.filter((t) => t !== "dairy-free"),
      ...(tags.includes("dairy-free") ? (["dairy-free"] as DietaryFilterId[]) : []),
    ])
  ).slice(0, maxBadges);

  const toShow = onlyWhenUserMatches ? matched.slice(0, maxBadges) : ordered;
  if (toShow.length === 0) return null;

  return (
    <>
      {toShow.map((id) => {
        const isUserMatch = prefSet.has(id);
        const opt = DIETARY_OPTION_MAP[id];
        if (!opt) return null;
        return (
          <span
            key={id}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-tight ${
              isUserMatch
                ? "bg-emerald-700 text-white shadow-xs"
                : "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25"
            }`}
          >
            {isUserMatch ? (
              <Check className="w-2.5 h-2.5" aria-hidden="true" />
            ) : (
              <Leaf className="w-2.5 h-2.5" aria-hidden="true" />
            )}
            {opt.shortLabel}
          </span>
        );
      })}
    </>
  );
}
