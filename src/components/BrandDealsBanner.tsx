"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Tag,
} from "lucide-react";
import type { WeeklySpecial } from "@/data/weekly-specials";
import { showCopyToast } from "@/components/CopyToastHost";
import { OutboundLink } from "@/components/OutboundLink";
import { recordPromoCodeCopy } from "@/lib/telemetry";

export interface BrandPromoBadge {
  code: string;
  label?: string;
  articleSlug?: string;
  articleTitle?: string;
}

interface BrandDealsBannerProps {
  brandName: string;
  brandSlug?: string;
  activeSpecial?: WeeklySpecial | null;
  promoCodes: BrandPromoBadge[];
}

export function BrandDealsBanner({
  brandName,
  brandSlug,
  activeSpecial,
  promoCodes,
}: BrandDealsBannerProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!activeSpecial && promoCodes.length === 0) {
    return null;
  }

  const handleCopyCode = async (code: string, articleSlug?: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Fallback toast still confirms the code
    }
    recordPromoCodeCopy({
      brandSlug: brandSlug || "industry-wire",
      promoCode: code,
      articleSlug: articleSlug || "",
    });
    setCopiedCode(code);
    showCopyToast(`Copied promo code: ${code}`);
    window.setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2200);
  };

  return (
    <section
      aria-label={`${brandName} active specials and verified promo codes`}
      className="rounded-2xl border border-[var(--accent-brand)]/35 bg-[var(--bg-surface)] overflow-hidden shadow-xs"
    >
      <div className="bg-[var(--bg-subtle)]/75 border-b border-[var(--border-subtle)] px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
          <Flame className="w-3.5 h-3.5" aria-hidden="true" />
          {activeSpecial ? `On Menus Now • ${activeSpecial.cadence}` : `Verified ${brandName} Promo Codes`}
        </span>
        {activeSpecial?.windowLabel && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-secondary)]">
            <Clock className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
            {activeSpecial.windowLabel}
          </span>
        )}
      </div>

      <div className="p-5 sm:p-6 space-y-4">
        {activeSpecial && (
          <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-5">
            {activeSpecial.image && (
              <div className="shrink-0 w-full sm:w-44 aspect-[16/10] rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]">
                <img
                  src={activeSpecial.image}
                  alt={`${brandName} — ${activeSpecial.headline}`}
                  width={352}
                  height={220}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-2.5">
              <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)] leading-snug">
                {activeSpecial.headline}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {activeSpecial.summary}
              </p>

              {activeSpecial.flavors && activeSpecial.flavors.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {activeSpecial.flavors.map((flavor) => (
                    <span
                      key={flavor}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]"
                    >
                      {flavor}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {activeSpecial.goneByLabel ? (
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {activeSpecial.goneByLabel}
                  </p>
                ) : (
                  <span />
                )}

                <OutboundLink
                  href={activeSpecial.menuUrl}
                  surface="brand_hub"
                  brandSlug={
                    brandSlug ||
                    brandName
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "")
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors shrink-0"
                >
                  {activeSpecial.linkKind === "menu" ? "Check Live Menu" : `Visit ${brandName}`}
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </OutboundLink>
              </div>
            </div>
          </div>
        )}

        {promoCodes.length > 0 && (
          <div
            className={
              activeSpecial
                ? "pt-4 border-t border-[var(--border-subtle)] space-y-2.5"
                : "space-y-2.5"
            }
          >
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
              <Tag className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
              <span>Verified Promo {promoCodes.length === 1 ? "Code" : "Codes"} — Tap to Copy</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {promoCodes.map((entry) => {
                const isCopied = copiedCode === entry.code;
                return (
                  <div key={`${entry.code}-${entry.label || ""}`} className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(entry.code, entry.articleSlug)}
                      aria-label={`Copy promo code ${entry.code}`}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer ${
                        isCopied
                          ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                          : "border-[var(--accent-brand)]/45 bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] text-[var(--text-primary)]"
                      }`}
                    >
                      <code className="font-mono tracking-wider text-[var(--accent-brand)]">
                        {entry.code}
                      </code>
                      {entry.label && (
                        <span className="font-semibold text-[var(--text-secondary)]">
                          • {entry.label}
                        </span>
                      )}
                      {isCopied ? (
                        <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Copied!
                        </span>
                      ) : (
                        <Copy
                          className="w-3.5 h-3.5 text-[var(--text-secondary)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>

                    {entry.articleSlug && (
                      <Link
                        href={`/reviews/${entry.articleSlug}`}
                        className="text-xs font-bold text-[var(--accent-brand)] hover:underline"
                      >
                        Deal details →
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
