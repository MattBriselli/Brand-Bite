import React from "react";
import type { Metadata } from "next";
import { HomeFeed } from "@/components/HomeFeed";
import {
  DealsPromoStrip,
  type DealPromoCodeItem,
  type EndingSoonDealItem,
} from "@/components/DealsPromoStrip";
import { BirthdayFreebiesGuide } from "@/components/BirthdayFreebiesGuide";
import { ARTICLES, BRANDS } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";
import { parseDealExpirationMs } from "@/lib/deal-expiration";
import { isStaleForPromotion } from "@/lib/timeliness";

export const metadata: Metadata = {
  title: "Fast-Food Deals, Freebies & Verified Promo Codes | BrandBite",
  description: `Live fast-food deals, BOGO offers, app freebies, and verified promo codes across McDonald's, Burger King, Domino's, Wendy's, Taco Bell, and ${BRANDS.length} chains — updated live.`,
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

export default function DealsPage() {
  const nowMs = Date.now();
  const allItems = INITIAL_LIVE_FEED.items || [];
  const dealItems = allItems
    .filter((item) => item.type === "Deal" && !isStaleForPromotion(item, nowMs))
    .slice(0, 48);
  const initialFeed = {
    ...INITIAL_LIVE_FEED,
    items: dealItems.length > 0 ? dealItems : allItems.slice(0, 48),
  };

  const seenCodes = new Set<string>();
  const seenDealIds = new Set<string>();
  const activeCodes: DealPromoCodeItem[] = [];
  const datedDeals: EndingSoonDealItem[] = [];

  for (const special of WEEKLY_SPECIALS) {
    const expiresAtMs = parseDealExpirationMs(special.expiresAt);
    if (expiresAtMs !== null && expiresAtMs < nowMs) continue;

    if (expiresAtMs !== null) {
      const dealId = `special-${special.id}`;
      if (!seenDealIds.has(dealId)) {
        seenDealIds.add(dealId);
        datedDeals.push({
          id: dealId,
          brand: special.brand,
          brandSlug: special.brandSlug,
          headline: special.headline,
          promoCode: special.promoCode?.trim() || undefined,
          image: special.image,
          href: special.menuUrl,
          isExternal: true,
          expiresAtMs,
        });
      }
    }

    if (!special.promoCode) continue;
    const clean = special.promoCode.trim();
    if (!clean || seenCodes.has(clean.toUpperCase())) continue;
    seenCodes.add(clean.toUpperCase());
    activeCodes.push({
      code: clean,
      brand: special.brand,
      brandSlug: special.brandSlug,
      label: special.headline,
      image: special.image,
      href: special.menuUrl,
      isExternal: true,
      expiresAtMs,
    });
  }

  for (const art of ARTICLES.slice(0, 24)) {
    const pubYear = Number((art.publishedAt || "").slice(0, 4)) || undefined;
    const rawEndDate = art.quickFacts?.endDate || art.ltoEndDate;
    const expiresAtMs = parseDealExpirationMs(rawEndDate, pubYear);
    if (expiresAtMs !== null && expiresAtMs < nowMs) continue;

    const structured = art.quickFacts?.promoCodes || [];
    const primaryCode =
      structured[0]?.code?.trim() ||
      (art.dealCode && !art.dealCode.includes("·") ? art.dealCode.trim() : undefined);

    if (expiresAtMs !== null) {
      const dealId = `article-${art.slug}`;
      if (!seenDealIds.has(dealId)) {
        seenDealIds.add(dealId);
        datedDeals.push({
          id: dealId,
          brand: art.brand,
          brandSlug: art.brandSlug,
          articleSlug: art.slug,
          headline: art.title,
          promoCode: primaryCode,
          image: art.image || undefined,
          href: `/reviews/${art.slug}`,
          isExternal: false,
          expiresAtMs,
        });
      }
    }

    for (const entry of structured) {
      const parts = entry.code
        .split(/[,;|·]+/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 3 && c.length <= 24 && !/\s{2,}/.test(c));
      for (const clean of parts) {
        if (seenCodes.has(clean.toUpperCase())) continue;
        seenCodes.add(clean.toUpperCase());
        activeCodes.push({
          code: clean,
          brand: entry.label || art.brand,
          brandSlug: art.brandSlug,
          articleSlug: art.slug,
          label: art.title,
          image: art.image || undefined,
          href: `/reviews/${art.slug}`,
          isExternal: false,
          expiresAtMs,
        });
      }
    }
    if (structured.length === 0 && art.dealCode) {
      const parts = art.dealCode
        .split(/[,;|·]+/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 3 && c.length <= 24 && !/\s{2,}/.test(c));
      for (const clean of parts) {
        if (seenCodes.has(clean.toUpperCase())) continue;
        seenCodes.add(clean.toUpperCase());
        activeCodes.push({
          code: clean,
          brand: art.brand,
          brandSlug: art.brandSlug,
          articleSlug: art.slug,
          label: art.title,
          image: art.image || undefined,
          href: `/reviews/${art.slug}`,
          isExternal: false,
          expiresAtMs,
        });
      }
    }
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Fast-Food Deals & Verified Promo Codes",
    url: "https://eatbrandbite.com/deals",
    description: `Live fast-food deals, BOGO offers, freebies, and verified promo codes tracked across ${BRANDS.length} national chains and snack brands.`,
    isPartOf: { "@id": "https://eatbrandbite.com/#website" },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <DealsPromoStrip
        codes={activeCodes}
        datedDeals={datedDeals}
        initialNowMs={nowMs}
      />

      <HomeFeed
        liveOnly
        initialFeed={initialFeed}
        initialType="Deal"
        pageTitle="Fast-Food Deals & Verified Promo Codes"
        pageSubtitle="Live drive-thru deals, BOGO promos, freebies, and active discount codes — updated live."
      />

      <BirthdayFreebiesGuide />
    </>
  );
}
