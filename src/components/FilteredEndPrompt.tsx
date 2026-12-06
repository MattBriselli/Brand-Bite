"use client";

import React from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";

interface FilteredEndPromptProps {
  /** Number of items currently visible with filters active */
  shownCount: number;
  /** Total items available if filters are turned off */
  totalCount: number;
  /** Plural noun describing the items (e.g. "posts", "deals", "menu trackers", "brands") */
  itemNoun: string;
  /** Optional short description of the active filter(s), e.g. "Oat Milk" or "2 active filters" */
  filterLabel?: string;
  /** Callback to disable active filters */
  onReset: () => void;
}

function formatNoun(count: number, pluralNoun: string): string {
  if (count !== 1) return pluralNoun;
  if (pluralNoun.endsWith("ches") || pluralNoun.endsWith("shes")) {
    return pluralNoun.slice(0, -2);
  }
  if (pluralNoun.endsWith("s")) {
    return pluralNoun.slice(0, -1);
  }
  return pluralNoun;
}

export function FilteredEndPrompt({
  shownCount,
  totalCount,
  itemNoun,
  filterLabel,
  onReset,
}: FilteredEndPromptProps) {
  const hiddenCount = totalCount - shownCount;
  if (shownCount <= 0 || hiddenCount <= 0) return null;

  return (
    <div
      role="status"
      className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-brand)]/10 text-[var(--accent-brand)]">
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
            That&apos;s {shownCount === 1 ? "the only" : `all ${shownCount}`}{" "}
            {formatNoun(shownCount, itemNoun)} matching{" "}
            {filterLabel ? (
              <span className="text-[var(--accent-brand)]">{filterLabel}</span>
            ) : (
              "your active filters"
            )}
            .
          </p>
          <p className="text-[11px] sm:text-xs text-[var(--text-secondary)]">
            Want to turn off filters to browse{" "}
            <strong className="text-[var(--text-primary)]">
              {hiddenCount} more {formatNoun(hiddenCount, itemNoun)}
            </strong>
            ?
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onReset}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors shrink-0 cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        Show All ({totalCount})
      </button>
    </div>
  );
}
