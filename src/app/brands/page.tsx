import React from "react";
import type { Metadata } from "next";
import {
  BrandsDirectoryClient,
  type BrandWireSummary,
} from "@/components/BrandsDirectoryClient";
import { BRANDS } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";

export const metadata: Metadata = {
  title: `Fast Food Chains & Snack Brands A–Z (${BRANDS.length} Brands List) | BrandBite`,
  description: `Complete A–Z list of ${BRANDS.length} fast-food chains, coffee shops, bakeries, and snack brands — browse by letter (A–Z) for live new menu drops, deals, and specials.`,
  alternates: {
    canonical: "/brands",
  },
  openGraph: {
    title: `Fast Food Chains & Snack Brands A–Z (${BRANDS.length} Brands List) | BrandBite`,
    description: `Complete A–Z list of ${BRANDS.length} fast-food chains, coffee shops, bakeries, and snack brands — browse by letter (A–Z) for live menu drops and deals.`,
    url: "https://eatbrandbite.com/brands",
    siteName: "BrandBite",
    type: "website",
    images: [
      {
        url: "/brandbite-avatar.png",
        width: 1024,
        height: 1024,
        alt: "BrandBite Brands A–Z Directory",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `Fast Food Chains & Snack Brands A–Z (${BRANDS.length} Brands List) | BrandBite`,
    description: `Complete A–Z list of ${BRANDS.length} fast-food chains, coffee shops, bakeries, and snack brands tracked live on BrandBite.`,
    images: ["/brandbite-avatar.png"],
  },
};

export default function BrandsPage() {
  // Precompute slim per-brand wire summaries on the server so the 941 KB live-feed.json
  // is never bundled into the /brands client JS chunk.
  // Primary brand dispatches are prioritized ahead of crossover/secondary mentions so
  // brand cards never borrow another brand's product photo.
  const wireByBrand: Record<string, BrandWireSummary> = {};
  const crossoverBackfillByBrand: Record<string, BrandWireSummary["topWireItems"]> = {};
  for (const item of INITIAL_LIVE_FEED.items || []) {
    const slugs = new Set<string>([
      item.brandSlug,
      ...(item.crossoverBrandSlugs || []),
    ]);
    const ts = Date.parse(item.publishedAt);
    const slim = {
      id: item.id,
      title: item.title,
      excerpt: item.excerpt ? item.excerpt.slice(0, 140) : "",
      url: item.url,
      publishedAt: item.publishedAt,
      publishedFormatted: item.publishedFormatted,
      category: item.category,
      image: item.image,
      sourceName: item.sourceName,
      sourceBadgeColor: item.sourceBadgeColor,
    };
    for (const slug of slugs) {
      if (!slug) continue;
      let summary = wireByBrand[slug];
      if (!summary) {
        summary = { totalWireCount: 0, latestWireTs: null, topWireItems: [] };
        wireByBrand[slug] = summary;
      }
      summary.totalWireCount += 1;
      if (Number.isFinite(ts) && (summary.latestWireTs === null || ts > summary.latestWireTs)) {
        summary.latestWireTs = ts;
      }
      if (slug === item.brandSlug) {
        if (summary.topWireItems.length < 6) {
          summary.topWireItems.push(slim);
        }
      } else {
        if (!crossoverBackfillByBrand[slug]) crossoverBackfillByBrand[slug] = [];
        if (crossoverBackfillByBrand[slug].length < 6) {
          crossoverBackfillByBrand[slug].push(slim);
        }
      }
    }
  }
  for (const [slug, extras] of Object.entries(crossoverBackfillByBrand)) {
    const summary = wireByBrand[slug];
    if (!summary) continue;
    for (const extra of extras) {
      if (summary.topWireItems.length >= 6) break;
      summary.topWireItems.push(extra);
    }
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: "BrandBite Brands A–Z Directory",
        description: `Directory of ${BRANDS.length} fast-food chains, coffee shops, bakeries, grocery favorites, and packaged snack makers tracked live on BrandBite.`,
        url: "https://eatbrandbite.com/brands",
        isPartOf: { "@id": "https://eatbrandbite.com/#website" },
      },
      {
        "@type": "ItemList",
        name: `Tracked Food & Snack Brands (${BRANDS.length})`,
        numberOfItems: BRANDS.length,
        itemListElement: BRANDS.slice(0, 50).map((b, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: b.name,
          url: `https://eatbrandbite.com/brands/${b.slug}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: "https://eatbrandbite.com/",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Brands A–Z",
            item: "https://eatbrandbite.com/brands",
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <BrandsDirectoryClient
        wireByBrand={wireByBrand}
        lastSyncedAt={INITIAL_LIVE_FEED.lastSyncedAt}
      />
    </>
  );
}
