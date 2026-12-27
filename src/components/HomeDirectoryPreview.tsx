"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import type { BrandInfo } from "@/data/articles";
import { trackBrandFilter } from "@/lib/analytics";

interface HomeDirectoryPreviewProps {
  availableLetters: string[];
  selectedLetter: string;
  onSelectLetter: (letter: string) => void;
  visibleBrands: BrandInfo[];
  brandCountsMap: Map<string, number>;
  selectedBrandSlug: string;
  onFilterBrand: (slug: string) => void;
}

export function HomeDirectoryPreview({
  availableLetters,
  selectedLetter,
  onSelectLetter,
  visibleBrands,
  brandCountsMap,
  selectedBrandSlug,
  onFilterBrand,
}: HomeDirectoryPreviewProps) {
  return (
    <section
      id="brands-directory"
      aria-labelledby="brands-directory-heading"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent-brand)] flex items-center gap-1.5">
            <Building2 className="w-4 h-4" aria-hidden="true" />
            Index of Chains &amp; Snack Makers
          </span>
          <h2
            id="brands-directory-heading"
            className="section-headline font-black text-[var(--text-primary)] mt-1"
          >
            A–Z Brand &amp; Chain Directory
          </h2>
        </div>
        <Link
          href="/brands"
          className="text-sm font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
        >
          Open Full Directory Page
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Alphabet Filter Strip */}
      <div className="tag-list" role="group" aria-label="Filter brands by first letter">
        {availableLetters.map((letter) => {
          const active = selectedLetter === letter;
          return (
            <button
              key={letter}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectLetter(letter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                  : "bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:opacity-85"
              }`}
            >
              {letter === "ACTIVE"
                ? "Most Active (20)"
                : letter === "ALL"
                  ? "All Brands"
                  : letter}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {visibleBrands.map((brand) => {
          const count = brandCountsMap.get(brand.slug) || 0;
          const isSelected = selectedBrandSlug === brand.slug;
          return (
            <div
              key={brand.slug}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                isSelected
                  ? "border-[var(--accent-brand)] bg-[var(--bg-subtle)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    {brand.segment}
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                    {count} live {count === 1 ? "post" : "posts"}
                  </span>
                </div>
                <h3 className="text-base font-black text-[var(--text-primary)] mt-1">
                  {brand.name}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                  {brand.signatureItem}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    trackBrandFilter(brand.slug);
                    onFilterBrand(brand.slug);
                    document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="text-xs font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
                >
                  {count > 0 ? `Filter ${brand.name} (${count})` : `Check ${brand.name}`}
                </button>
                <Link
                  href={`/brands/${brand.slug}`}
                  className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Brand Page →
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
