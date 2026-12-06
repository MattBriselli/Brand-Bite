import type { Metadata } from "next";
import { MenuTrackersHub } from "@/components/MenuTrackersHub";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";

const TRACKER_COUNT = Object.keys(BRAND_CATALOGS).length;

export const metadata: Metadata = {
  title:
    "Interactive Menu Trackers — Starbucks, Dunkin', Crumbl, Ben & Jerry's & More | BrandBite",
  description: `Track, rate 1–5★, and get drop alerts for ${TRACKER_COUNT} interactive brand menus including Starbucks, Dunkin', Dutch Bros, Crumbl, Ben & Jerry's, Aldi, Costco, Trader Joe's, PopUp Bagels, Levain, Salt & Straw, Jeni's, and Insomnia Cookies.`,
  alternates: {
    canonical: "/trackers",
  },
  openGraph: {
    title: "Interactive Menu Trackers | BrandBite",
    description: `Rate what you've tried 1–5★, filter oat-milk, almond-milk, dairy-free, vegan & gluten-free picks, and watch upcoming drops across ${TRACKER_COUNT} tracked menus.`,
    url: "https://eatbrandbite.com/trackers",
    siteName: "BrandBite",
    type: "website",
    images: [
      { url: "/brandbite-avatar.png", alt: "BrandBite Interactive Menu Trackers" },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Interactive Menu Trackers | BrandBite",
    description: `Rate what you've tried 1–5★, filter alt-milk & dietary picks, and watch upcoming drops across ${TRACKER_COUNT} tracked menus.`,
    images: ["/brandbite-avatar.png"],
  },
};

export default function TrackersPage() {
  const catalogs = Object.values(BRAND_CATALOGS);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Interactive Menu Trackers",
    url: "https://eatbrandbite.com/trackers",
    description: `Track, rate 1–5★, and filter dietary & alt-milk options across ${catalogs.length} live brand menus.`,
    isPartOf: { "@id": "https://eatbrandbite.com/#website" },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: catalogs.length,
      itemListElement: catalogs.map((cat, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: `${cat.brandName} — ${cat.title}`,
        url: `https://eatbrandbite.com/brands/${cat.brandSlug}#menu-tracker`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <MenuTrackersHub />
    </>
  );
}
