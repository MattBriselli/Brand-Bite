import React from "react";
import type { Metadata } from "next";
import { SpecialsOnNow, type SpecialBrandDispatch } from "@/components/SpecialsOnNow";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { buildSpecialsSeoMetadata } from "@/lib/seo";

function getActiveSpecials() {
  const nowMs = Date.now();
  return WEEKLY_SPECIALS.filter((s) => {
    if (!s.expiresAt) return true;
    const exp = Date.parse(s.expiresAt);
    return !Number.isFinite(exp) || exp >= nowMs;
  });
}

export async function generateMetadata(): Promise<Metadata> {
  const activeSpecials = getActiveSpecials();
  const { title, description } = buildSpecialsSeoMetadata(
    activeSpecials,
    INITIAL_LIVE_FEED.lastSyncedAt
  );
  const heroImage =
    activeSpecials.find((s) => Boolean(s.image))?.image || "/brandbite-avatar.png";

  return {
    title,
    description,
    alternates: {
      canonical: "/specials",
    },
    openGraph: {
      title,
      description,
      url: "https://eatbrandbite.com/specials",
      siteName: "BrandBite",
      type: "website",
      images: [
        {
          url: heroImage,
          alt: title,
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

export default function SpecialsPage() {
  const nowMs = Date.now();
  const activeSpecials = getActiveSpecials();

  // Precompute only the fresh (< 7 day) latest headline for brands in WEEKLY_SPECIALS
  const specialSlugs = new Set(activeSpecials.map((s) => s.brandSlug));
  const cutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
  const latestByBrand: Record<string, SpecialBrandDispatch> = {};
  for (const item of INITIAL_LIVE_FEED.items || []) {
    if (!item.brandSlug || !specialSlugs.has(item.brandSlug) || latestByBrand[item.brandSlug]) {
      continue;
    }
    const ts = Date.parse(item.publishedAt);
    if (Number.isFinite(ts) && ts >= cutoff) {
      latestByBrand[item.brandSlug] = { title: item.title, url: item.url };
    }
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ItemList",
        name: "BrandBite Specials On Now — Weekly & Monthly Rotating Food Menus",
        url: "https://eatbrandbite.com/specials",
        numberOfItems: activeSpecials.length,
        itemListElement: activeSpecials.map((s, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: `${s.brand}: ${s.headline}`,
          description: s.flavors?.length
            ? `${s.flavors.join(", ")} — ${s.summary}`
            : s.summary,
          url: s.menuUrl,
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
            name: "Specials On Now",
            item: "https://eatbrandbite.com/specials",
          },
        ],
      },
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SpecialsOnNow
        latestByBrand={latestByBrand}
        lastSyncedAt={INITIAL_LIVE_FEED.lastSyncedAt}
      />
    </div>
  );
}
