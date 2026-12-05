import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Tag, ExternalLink, Sparkles } from "lucide-react";
import { HomeFeed } from "@/components/HomeFeed";
import { OutboundLink } from "@/components/OutboundLink";
import { ARTICLES } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";

export const metadata: Metadata = {
  title: "Fast-Food Deals, Freebies & Verified Promo Codes | BrandBite",
  description:
    "Live fast-food deals, BOGO offers, app freebies, and verified promo codes across McDonald's, Burger King, Domino's, Wendy's, Taco Bell, and 168 chains — updated live.",
  alternates: {
    canonical: "/deals",
  },
  openGraph: {
    title: "Fast-Food Deals & Verified Promo Codes | BrandBite",
    description:
      "Live drive-thru deals, BOGO promos, freebies, and verified discount codes updated live.",
    url: "https://eatbrandbite.com/deals",
    siteName: "BrandBite",
    type: "website",
    images: [
      {
        url: "/brandbite-avatar.png",
        width: 1024,
        height: 1024,
        alt: "BrandBite Fast-Food Deals & Promo Codes",
      },
    ],
  },
};

interface ActiveCodeBadge {
  code: string;
  brand: string;
  brandSlug?: string;
  label: string;
  href: string;
  isExternal: boolean;
}

export default function DealsPage() {
  const allItems = INITIAL_LIVE_FEED.items || [];
  const dealItems = allItems.filter((item) => item.type === "Deal").slice(0, 48);
  const initialFeed = {
    ...INITIAL_LIVE_FEED,
    items: dealItems.length > 0 ? dealItems : allItems.slice(0, 48),
  };

  const nowMs = Date.now();
  const seenCodes = new Set<string>();
  const activeCodes: ActiveCodeBadge[] = [];

  for (const special of WEEKLY_SPECIALS) {
    if (!special.promoCode) continue;
    if (special.expiresAt) {
      const exp = Date.parse(special.expiresAt);
      if (Number.isFinite(exp) && exp < nowMs) continue;
    }
    const clean = special.promoCode.trim();
    if (!clean || seenCodes.has(clean.toUpperCase())) continue;
    seenCodes.add(clean.toUpperCase());
    activeCodes.push({
      code: clean,
      brand: special.brand,
      brandSlug: special.brandSlug,
      label: special.headline,
      href: special.menuUrl,
      isExternal: true,
    });
  }

  for (const art of ARTICLES.slice(0, 12)) {
    const structured = art.quickFacts?.promoCodes || [];
    for (const entry of structured) {
      const clean = entry.code.trim();
      if (!clean || seenCodes.has(clean.toUpperCase())) continue;
      seenCodes.add(clean.toUpperCase());
      activeCodes.push({
        code: clean,
        brand: entry.label || art.brand,
        label: art.title,
        href: `/reviews/${art.slug}`,
        isExternal: false,
      });
    }
    if (structured.length === 0 && art.dealCode) {
      const clean = art.dealCode.trim();
      if (clean && !clean.includes("·") && !seenCodes.has(clean.toUpperCase())) {
        seenCodes.add(clean.toUpperCase());
        activeCodes.push({
          code: clean,
          brand: art.brand,
          brandSlug: art.brandSlug,
          label: art.title,
          href: `/reviews/${art.slug}`,
          isExternal: false,
        });
      }
    }
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Fast-Food Deals & Verified Promo Codes",
    url: "https://eatbrandbite.com/deals",
    description:
      "Live fast-food deals, BOGO offers, freebies, and verified promo codes tracked across 168 national chains and snack brands.",
    isPartOf: { "@id": "https://eatbrandbite.com/#website" },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {activeCodes.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
          <section
            aria-labelledby="verified-codes-heading"
            className="rounded-2xl border border-amber-500/35 bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="verified-codes-heading"
                className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)] inline-flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                Verified Promo Codes ({activeCodes.length})
              </h2>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                Confirmed from official brand offers
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeCodes.slice(0, 6).map((item) => {
                const content = (
                  <div className="h-full rounded-xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-muted-card)] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors">
                    <div className="min-w-0">
                      <p className="text-xs font-black text-[var(--text-primary)] truncate">
                        {item.brand}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {item.label}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <code className="rounded-lg border border-dashed border-[var(--accent-brand)]/60 bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs font-extrabold text-[var(--accent-brand)]">
                        {item.code}
                      </code>
                      {item.isExternal && (
                        <ExternalLink
                          className="w-3.5 h-3.5 text-[var(--text-secondary)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                );

                return item.isExternal ? (
                  <OutboundLink
                    key={item.code}
                    href={item.href}
                    surface="deals"
                    brandSlug={item.brandSlug || item.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
                    itemSlug={item.code.toLowerCase()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block"
                  >
                    {content}
                  </OutboundLink>
                ) : (
                  <Link key={item.code} href={item.href} className="block">
                    {content}
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <HomeFeed
        liveOnly
        initialFeed={initialFeed}
        initialType="Deal"
        pageTitle="Fast-Food Deals & Verified Promo Codes"
        pageSubtitle="Live drive-thru deals, BOGO promos, freebies, and active discount codes — updated live."
      />
    </>
  );
}
