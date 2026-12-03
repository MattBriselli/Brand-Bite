import React, { Suspense } from "react";
import type { Metadata } from "next";
import { BrandsDirectoryClient } from "@/components/BrandsDirectoryClient";
import { BRANDS } from "@/data/articles";

export const metadata: Metadata = {
  title: "Brands A–Z Directory | Hundreds of Fast Food & Snack Chains | BrandBite",
  description:
    "Browse hundreds of fast-food chains, coffee shops, grocery favorites, and packaged snack makers tracked live on BrandBite.",
  alternates: {
    canonical: "/brands",
  },
  openGraph: {
    title: "Brands A–Z Directory | Hundreds of Fast Food & Snack Chains | BrandBite",
    description:
      "Browse hundreds of fast-food chains, coffee shops, grocery favorites, and packaged snack makers tracked live on BrandBite.",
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
    title: "Brands A–Z Directory | Hundreds of Fast Food & Snack Chains | BrandBite",
    description:
      "Browse hundreds of fast-food chains, coffee shops, grocery favorites, and packaged snack makers tracked live on BrandBite.",
    images: ["/brandbite-avatar.png"],
  },
};

export default function BrandsPage() {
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
      <Suspense
        fallback={
          <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[var(--text-secondary)]">
            Loading Brands A–Z Directory...
          </div>
        }
      >
        <BrandsDirectoryClient />
      </Suspense>
    </>
  );
}
