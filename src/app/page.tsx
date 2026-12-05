import React from "react";
import type { Metadata } from "next";
import { HomeFeed } from "@/components/HomeFeed";
import { ARTICLES, BRANDS } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { formatMonthYear } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const leadEditorial = ARTICLES.find((a) => Boolean(a.image)) || ARTICLES[0] || null;
  const heroImage = leadEditorial?.image || "/brandbite-avatar.png";
  const heroAlt =
    leadEditorial?.imageAlt ||
    "BrandBite — Live Fast Food Menu Drops, Deals & Weekly Specials";
  const monthYear = formatMonthYear(INITIAL_LIVE_FEED.lastSyncedAt);
  const title = `BrandBite — Live Fast Food Menu Drops, Deals & Weekly Specials (${monthYear})`;
  const description = `Track live fast-food drops, verified promo codes, weekly specials, polls & crossovers across ${BRANDS.length} brands — follow favorites for instant drop alerts.`;

  return {
    title,
    description,
    alternates: {
      canonical: "/",
    },
    openGraph: {
      title,
      description,
      url: "https://eatbrandbite.com",
      siteName: "BrandBite",
      type: "website",
      images: [
        {
          url: heroImage,
          alt: heroAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [heroImage],
    },
  };
}

export default function HomePage() {
  const initialFeed = {
    ...INITIAL_LIVE_FEED,
    items: (INITIAL_LIVE_FEED.items || []).slice(0, 48),
  };

  const featuredOriginals = ARTICLES.slice(0, 8);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: "BrandBite — Live Fast Food Menu Drops, Deals & Weekly Specials",
        url: "https://eatbrandbite.com/",
        description: `Live fast-food menu news, original food guides, weekly specials, verified promo codes, and snack launches across ${BRANDS.length} brands.`,
        isPartOf: { "@id": "https://eatbrandbite.com/#website" },
      },
      {
        "@type": "ItemList",
        name: "Latest BrandBite Originals",
        numberOfItems: featuredOriginals.length,
        itemListElement: featuredOriginals.map((art, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: art.title,
          url: `https://eatbrandbite.com/reviews/${art.slug}`,
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HomeFeed initialFeed={initialFeed} />
    </>
  );
}
