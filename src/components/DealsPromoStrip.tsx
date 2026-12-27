"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Sparkles,
  Tag,
} from "lucide-react";
import { OutboundLink } from "@/components/OutboundLink";
import { CopyableTitle } from "@/components/CopyableTitle";
import { BrandLogo } from "@/components/BrandLogo";
import { showCopyToast } from "@/components/CopyToastHost";
import { recordPromoCodeCopy } from "@/lib/telemetry";
import { getDealUrgency } from "@/lib/deal-expiration";

export interface DealPromoCodeItem {
  code: string;
  brand: string;
  brandSlug?: string;
  articleSlug?: string;
  label: string;
  image?: string;
  href: string;
  isExternal: boolean;
  expiresAtMs?: number | null;
}

export interface EndingSoonDealItem {
  id: string;
  brand: string;
  brandSlug?: string;
  articleSlug?: string;
  headline: string;
  promoCode?: string;
  image?: string;
  href: string;
  isExternal: boolean;
  expiresAtMs: number;
}

interface DealsPromoStripProps {
  codes: DealPromoCodeItem[];
  datedDeals: EndingSoonDealItem[];
  initialNowMs: number;
}

export function DealsPromoStrip({
  codes,
  datedDeals,
  initialNowMs,
}: DealsPromoStripProps) {
  const [nowMs, setNowMs] = useState<number>(initialNowMs);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [onlyEndingSoonCodes, setOnlyEndingSoonCodes] = useState<boolean>(false);
  const [showAllCodes, setShowAllCodes] = useState<boolean>(false);
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());

  // Sync with live browser clock on mount and every minute so countdowns stay accurate
  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const handleCopyCode = async (
    e: React.MouseEvent,
    code: string,
    brandSlug?: string,
    articleSlug?: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard fallback still surfaces the toast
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

  // Active promo codes sorted: Ending Soon first, then soonest expiry, then ongoing
  const activeCodes = useMemo(() => {
    return codes
      .map((item) => ({
        ...item,
        urgency: getDealUrgency(item.expiresAtMs, nowMs),
      }))
      .filter((item) => !item.urgency.isExpired)
      .sort((a, b) => {
        if (a.urgency.isEndingSoon !== b.urgency.isEndingSoon) {
          return a.urgency.isEndingSoon ? -1 : 1;
        }
        const aExp = a.expiresAtMs ?? Number.MAX_SAFE_INTEGER;
        const bExp = b.expiresAtMs ?? Number.MAX_SAFE_INTEGER;
        return aExp - bExp;
      });
  }, [codes, nowMs]);

  const endingSoonCodesCount = useMemo(
    () => activeCodes.filter((c) => c.urgency.isEndingSoon).length,
    [activeCodes]
  );

  // Deals (with or without promo codes) expiring within 48h
  const endingSoonDeals = useMemo(() => {
    return datedDeals
      .map((deal) => ({
        ...deal,
        urgency: getDealUrgency(deal.expiresAtMs, nowMs),
      }))
      .filter((deal) => !deal.urgency.isExpired && deal.urgency.isEndingSoon)
      .sort((a, b) => a.expiresAtMs - b.expiresAtMs);
  }, [datedDeals, nowMs]);

  const displayedCodes = useMemo(() => {
    const filtered =
      onlyEndingSoonCodes && endingSoonCodesCount > 0
        ? activeCodes.filter((c) => c.urgency.isEndingSoon)
        : activeCodes;
    return showAllCodes ? filtered : filtered.slice(0, 6);
  }, [activeCodes, onlyEndingSoonCodes, endingSoonCodesCount, showAllCodes]);

  const totalMatchingCodes =
    onlyEndingSoonCodes && endingSoonCodesCount > 0
      ? endingSoonCodesCount
      : activeCodes.length;

  if (endingSoonDeals.length === 0 && activeCodes.length === 0) {
    return null;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-3">
      {endingSoonDeals.length > 0 && (
        <section
          id="ending-soon"
          aria-labelledby="ending-soon-deals-heading"
          className="scroll-mt-24 rounded-2xl border border-rose-500/35 bg-gradient-to-r from-rose-500/[0.07] via-[var(--bg-surface)] to-amber-500/[0.06] p-4 sm:p-5 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CopyableTitle
              as="h2"
              id="ending-soon-deals-heading"
              anchor="ending-soon"
              className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5"
            >
              <Flame className="w-3.5 h-3.5 inline-block mr-1 -mt-0.5" aria-hidden="true" />
              Ending Soon · Next 48 Hours ({endingSoonDeals.length})
            </CopyableTitle>
            <span className="text-[11px] font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-rose-500" aria-hidden="true" />
              Live countdown — grab before they vanish
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {endingSoonDeals.slice(0, 6).map((deal) => {
              const isCopied = deal.promoCode && copiedCode === deal.promoCode;
              const slug =
                deal.brandSlug ||
                deal.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-");

              return (
                <div
                  key={deal.id}
                  className="rounded-xl border border-rose-500/25 hover:border-rose-500/60 bg-[var(--bg-surface)] px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors"
                >
                  {deal.image && !brokenImages.has(deal.id) ? (
                    <div className="w-12 h-11 rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)] shrink-0">
                      <img
                        src={deal.image}
                        alt={`${deal.brand} — ${deal.headline}`}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setBrokenImages((prev) => {
                            const next = new Set(prev);
                            next.add(deal.id);
                            return next;
                          })
                        }
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <BrandLogo slug={slug} name={deal.brand} size="sm" className="shrink-0" />
                  )}
                  {deal.isExternal ? (
                    <OutboundLink
                      href={deal.href}
                      surface="deals"
                      brandSlug={slug}
                      itemSlug={deal.id}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-w-0 flex-1 group"
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                          <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                          {deal.urgency.label}
                        </span>
                        <span className="text-xs font-black text-[var(--text-primary)] truncate group-hover:text-[var(--accent-brand)] transition-colors">
                          {deal.brand}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {deal.headline}
                      </p>
                    </OutboundLink>
                  ) : (
                    <Link
                      href={deal.href}
                      className="min-w-0 flex-1 group"
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                          <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                          {deal.urgency.label}
                        </span>
                        <span className="text-xs font-black text-[var(--text-primary)] truncate group-hover:text-[var(--accent-brand)] transition-colors">
                          {deal.brand}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {deal.headline}
                      </p>
                    </Link>
                  )}

                  {deal.promoCode ? (
                    <button
                      type="button"
                      onClick={(e) =>
                        handleCopyCode(
                          e,
                          deal.promoCode!,
                          deal.brandSlug,
                          deal.articleSlug
                        )
                      }
                      aria-label={`Copy promo code ${deal.promoCode}`}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 font-mono text-xs font-extrabold transition-colors cursor-pointer ${
                        isCopied
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
                      }`}
                    >
                      <span>{isCopied ? "Copied" : deal.promoCode}</span>
                      {isCopied ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  ) : deal.isExternal ? (
                    <OutboundLink
                      href={deal.href}
                      surface="deals"
                      brandSlug={slug}
                      itemSlug={deal.id}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--accent-brand)] transition-colors"
                    >
                      Get Deal
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </OutboundLink>
                  ) : (
                    <Link
                      href={deal.href}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--accent-brand)] transition-colors"
                    >
                      Details
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeCodes.length > 0 && (
        <section
          id="verified-codes"
          aria-labelledby="verified-codes-heading"
          className="scroll-mt-24 rounded-2xl border border-amber-500/35 bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CopyableTitle
                as="h2"
                id="verified-codes-heading"
                anchor="verified-codes"
                className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)] inline-flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5 inline-block mr-1 -mt-0.5" aria-hidden="true" />
                Verified Promo Codes ({activeCodes.length})
              </CopyableTitle>

              {endingSoonCodesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyEndingSoonCodes((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold transition-colors cursor-pointer ${
                    onlyEndingSoonCodes
                      ? "bg-rose-600 text-white"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25"
                  }`}
                >
                  <Clock className="w-3 h-3" aria-hidden="true" />
                  Ending Soon ({endingSoonCodesCount})
                </button>
              )}
            </div>

            <span className="text-[11px] font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
              <Sparkles
                className="w-3 h-3 text-[var(--accent-brand)]"
                aria-hidden="true"
              />
              Tap any code to copy instantly
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {displayedCodes.map((item) => {
              const isCopied = copiedCode === item.code;
              const slug =
                item.brandSlug ||
                item.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-");

              return (
                <div
                  key={item.code}
                  className={`h-full rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 overflow-hidden transition-colors ${
                    item.urgency.isEndingSoon
                      ? "border-rose-500/40 bg-rose-500/[0.04] hover:border-rose-500"
                      : "border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)]"
                  }`}
                >
                  {item.image && !brokenImages.has(`code-${item.code}`) ? (
                    <div className="w-12 h-11 rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)] shrink-0">
                      <img
                        src={item.image}
                        alt={`${item.brand} — ${item.label}`}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setBrokenImages((prev) => {
                            const next = new Set(prev);
                            next.add(`code-${item.code}`);
                            return next;
                          })
                        }
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <BrandLogo slug={slug} name={item.brand} size="sm" className="shrink-0" />
                  )}
                  {item.isExternal ? (
                    <OutboundLink
                      href={item.href}
                      surface="deals"
                      brandSlug={slug}
                      itemSlug={item.code.toLowerCase()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-w-0 flex-1 group"
                    >
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-black text-[var(--text-primary)] truncate group-hover:text-[var(--accent-brand)] transition-colors">
                          {item.brand}
                        </p>
                        <ExternalLink
                          className="w-3 h-3 shrink-0 text-[var(--text-secondary)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {item.label}
                      </p>
                      {item.urgency.label && (
                        <span
                          className={`mt-1 inline-flex items-center gap-1 text-[10px] font-extrabold ${
                            item.urgency.isEndingSoon
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-[var(--text-secondary)]"
                          }`}
                        >
                          <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                          {item.urgency.label}
                        </span>
                      )}
                    </OutboundLink>
                  ) : (
                    <Link href={item.href} className="min-w-0 flex-1 group">
                      <p className="text-xs font-black text-[var(--text-primary)] truncate group-hover:text-[var(--accent-brand)] transition-colors">
                        {item.brand}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {item.label}
                      </p>
                      {item.urgency.label && (
                        <span
                          className={`mt-1 inline-flex items-center gap-1 text-[10px] font-extrabold ${
                            item.urgency.isEndingSoon
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-[var(--text-secondary)]"
                          }`}
                        >
                          <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                          {item.urgency.label}
                        </span>
                      )}
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={(e) =>
                      handleCopyCode(e, item.code, item.brandSlug, item.articleSlug)
                    }
                    aria-label={`Copy promo code ${item.code}`}
                    className={`shrink-0 max-w-[52%] inline-flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 font-mono text-xs font-extrabold transition-colors cursor-pointer ${
                      isCopied
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "border-[var(--accent-brand)]/60 bg-[var(--bg-surface)] text-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/10"
                    }`}
                  >
                    <span className="truncate">{isCopied ? "Copied!" : item.code}</span>
                    {isCopied ? (
                      <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {totalMatchingCodes > 6 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAllCodes((prev) => !prev)}
                className="text-xs font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
              >
                {showAllCodes
                  ? "Show fewer codes"
                  : `Show all ${totalMatchingCodes} verified codes`}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
