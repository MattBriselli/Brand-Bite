"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Globe2, Tag } from "lucide-react";
import { InlinePollsSection } from "@/components/InlinePollsSection";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";
import { ARTICLES } from "@/data/articles";
import { GLOBAL_MENU_COMPARISONS } from "@/data/global-menu-comparisons";
import { showCopyToast } from "@/components/CopyToastHost";

interface FeaturedCode {
  code: string;
  brand: string;
  brandSlug: string;
  headline: string;
  image?: string | null;
  href: string;
  isExternal: boolean;
}

export interface GlobalPhotoPreview {
  id: string;
  title: string;
  image: string;
  countryLabel?: string;
}

interface HomeInteractiveSplitProps {
  showPolls: boolean;
  globalPhotos?: GlobalPhotoPreview[];
}

/**
 * Magazine visual palette cleanser:
 * Breaks up multi-column card grids with a crisp 2-column asymmetric split:
 * Left = 1 live interactive poll (instant 1-tap engagement)
 * Right = 2 photo-backed destination doorways (Verified Promo Codes + Global Drops Map)
 */
export function HomeInteractiveSplit({
  showPolls,
  globalPhotos = [],
}: HomeInteractiveSplitProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [brokenDealImg, setBrokenDealImg] = useState(false);
  const [brokenGlobalIds, setBrokenGlobalIds] = useState<Set<string>>(() => new Set());

  const featuredCode = useMemo<FeaturedCode | null>(() => {
    const nowMs = Date.now();
    for (const s of WEEKLY_SPECIALS) {
      if (!s.promoCode) continue;
      if (s.expiresAt && Date.parse(s.expiresAt) < nowMs) continue;
      return {
        code: s.promoCode,
        brand: s.brand,
        brandSlug: s.brandSlug,
        headline: s.headline,
        image: s.image || null,
        href: "/deals",
        isExternal: false,
      };
    }
    for (const art of ARTICLES.slice(0, 20)) {
      const code = art.quickFacts?.promoCodes?.[0]?.code || art.dealCode;
      if (!code || /[,;|·]/.test(code)) continue;
      return {
        code: code.trim(),
        brand: art.brand,
        brandSlug: art.brandSlug,
        headline: art.title,
        image: art.image || null,
        href: `/reviews/${art.slug}`,
        isExternal: false,
      };
    }
    return null;
  }, []);

  const validGlobalPhotos = useMemo(
    () => globalPhotos.filter((p) => p.image && !brokenGlobalIds.has(p.id)).slice(0, 3),
    [globalPhotos, brokenGlobalIds]
  );

  const globalChains = useMemo(
    () => GLOBAL_MENU_COMPARISONS.slice(0, 4),
    []
  );

  const handleCopy = (code: string) => {
    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedCode(code);
    showCopyToast(`Copied code ${code}!`);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <section
      aria-label="Community poll, active promo codes, and global drops"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch"
    >
      {/* Left 7 cols: Single Focused Poll (zero competing poll walls) */}
      {showPolls && (
        <div data-track-section="poll_shelf" className="lg:col-span-7 flex flex-col">
          <InlinePollsSection
            sectionId="home-polls"
            limit={1}
            hideHeader
          />
        </div>
      )}

      {/* Right 5 cols: Two High-Contrast Destination Doorways */}
      <div
        className={`${
          showPolls ? "lg:col-span-5" : "lg:col-span-12"
        } flex flex-col gap-4 justify-between`}
      >
        {/* Doorway 1: Verified Promo Code / Deals Endcap */}
        <div
          id="verified-deal"
          data-track-section="verified_deal_shelf"
          className="scroll-mt-24 rounded-2xl border theme-band p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3.5 flex-1"
        >
          <div className="flex items-center justify-between gap-2">
            <CopyableTitle
              as="h2"
              anchor="verified-deal"
              className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]"
            >
              <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Verified Deal &amp; Promo Code
            </CopyableTitle>
            <Link
              href="/deals"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent-brand)] hover:underline whitespace-nowrap"
            >
              All Deals
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {featuredCode ? (
            <div className="flex items-center gap-3.5">
              {featuredCode.image && !brokenDealImg ? (
                <Link
                  href={featuredCode.href}
                  className="relative w-24 h-20 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)] shrink-0 shadow-xs group/dealimg"
                >
                  <img
                    src={featuredCode.image}
                    alt={`${featuredCode.brand} — ${featuredCode.headline}`}
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenDealImg(true)}
                    className="w-full h-full object-cover group-hover/dealimg:scale-105 transition-transform duration-300"
                  />
                </Link>
              ) : (
                <Link
                  href={`/brands/${featuredCode.brandSlug}`}
                  aria-label={`${featuredCode.brand} brand page`}
                  className="shrink-0"
                >
                  <BrandLogo
                    slug={featuredCode.brandSlug}
                    name={featuredCode.brand}
                    size="lg"
                    className="shadow-sm"
                  />
                </Link>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-extrabold text-[var(--text-secondary)] truncate">
                  {featuredCode.brand}
                </p>
                <Link
                  href={featuredCode.href}
                  className="text-sm font-black text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug block"
                >
                  {featuredCode.headline}
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-sm font-bold text-[var(--text-primary)]">
              Fresh fast-food value menus, BOGO offers &amp; verified promo codes updated live.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {featuredCode ? (
              <button
                type="button"
                onClick={() => handleCopy(featuredCode.code)}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[var(--accent-brand)]/60 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-black tracking-wider text-[var(--accent-brand)] transition-colors cursor-pointer"
              >
                <span>{featuredCode.code}</span>
                {copiedCode === featuredCode.code ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            ) : null}

            <Link
              href="/deals"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-strong)] hover:border-[var(--accent-brand)] px-3 py-1.5 text-xs font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors"
            >
              Browse All Deals &amp; Codes
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Doorway 2: Global Drops Map Teaser */}
        <div
          id="global-map"
          data-track-section="global_map_shelf"
          className="scroll-mt-24 group rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3 transition-all flex-1"
        >
          <div className="flex items-center justify-between gap-2">
            <CopyableTitle
              as="h2"
              anchor="global-map"
              className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]"
            >
              <Globe2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Global Menu Map
            </CopyableTitle>
            <Link
              href="/map"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent-brand)] hover:underline whitespace-nowrap"
            >
              Explore Map
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <Link href="/map" className="space-y-2.5 block">
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-black text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors leading-snug">
                See What Chains Serve Around the World
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-snug">
                Compare international exclusives in Japan, UK, Canada &amp; Australia side by side.
              </p>
            </div>

            {validGlobalPhotos.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5">
                {validGlobalPhotos.map((p) => (
                  <div
                    key={p.id}
                    className="relative h-16 sm:h-18 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
                  >
                    <img
                      src={p.image}
                      alt={p.title}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenGlobalIds((prev) => {
                          const next = new Set(prev);
                          next.add(p.id);
                          return next;
                        })
                      }
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {p.countryLabel && (
                      <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-extrabold text-white leading-none backdrop-blur-xs">
                        {p.countryLabel}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Link>

          <Link href="/map" className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center -space-x-1.5">
              {globalChains.map((chain) => (
                <BrandLogo
                  key={chain.brandSlug}
                  slug={chain.brandSlug}
                  name={chain.brandName}
                  size="sm"
                  className="ring-2 ring-[var(--bg-surface)]"
                />
              ))}
            </div>
            <span className="text-[11px] font-bold text-[var(--text-secondary)]">
              🇯🇵 🇬🇧 🇨🇦 🇦🇺 +{GLOBAL_MENU_COMPARISONS.length} chains
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
