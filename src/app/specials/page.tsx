import React from "react";
import type { Metadata } from "next";
import { SpecialsOnNow, type SpecialBrandDispatch } from "@/components/SpecialsOnNow";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";

export const metadata: Metadata = {
  title: "Specials On Now — Weekly Rotating Cookies, Bagels & Ice Cream | BrandBite",
  description:
    "Track weekly rotating menus from Crumbl, PopUp Bagels, Trader Joe's, Insomnia Cookies, Dirty Dough, Salt & Straw, Jeni's, and Krispy Kreme — vote I Tried It or Want to Try and join the discussion.",
  alternates: {
    canonical: "/specials",
  },
  openGraph: {
    title: "Specials On Now — Weekly Rotating Cookies, Bagels & Ice Cream | BrandBite",
    description:
      "Glanceable tracker for weekly rotating menus from Crumbl, PopUp Bagels, Trader Joe's, Insomnia Cookies, Salt & Straw, and more.",
    url: "https://eatbrandbite.com/specials",
    siteName: "BrandBite",
    type: "website",
    images: [
      {
        url: "/brandbite-avatar.png",
        width: 1024,
        height: 1024,
        alt: "BrandBite Specials On Now",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Specials On Now — Weekly Rotating Drops | BrandBite",
    description:
      "Weekly cookie drops, rotating bagel schmears, and seasonal scoops on menus right now.",
    images: ["/brandbite-avatar.png"],
  },
};

export default function SpecialsPage() {
  const nowMs = Date.now();
  const activeSpecials = WEEKLY_SPECIALS.filter((s) => {
    if (!s.expiresAt) return true;
    const exp = Date.parse(s.expiresAt);
    return !Number.isFinite(exp) || exp >= nowMs;
  });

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
