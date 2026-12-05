import type { Metadata } from "next";
import { TasteProfilePageClient } from "@/components/TasteProfilePageClient";

export const metadata: Metadata = {
  title: "Taste Profiles & Taste Twins | BrandBite",
  description:
    "Explore your BrandBite Taste Profile, unlock your food archetype, track watched menu drops, and compare Taste Twin match scores with fellow tasters.",
  alternates: {
    canonical: "/taste",
  },
  openGraph: {
    title: "Taste Profiles & Taste Twins | BrandBite",
    description:
      "Unlock your BrandBite food archetype, save upcoming menu drops, and compare Taste Twin match scores with friends.",
    url: "https://eatbrandbite.com/taste",
    siteName: "BrandBite",
    type: "website",
    images: [{ url: "/brandbite-avatar.png", alt: "BrandBite Taste Profiles" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Taste Profiles & Taste Twins | BrandBite",
    description:
      "Unlock your BrandBite food archetype, save upcoming menu drops, and compare Taste Twin match scores with friends.",
    images: ["/brandbite-avatar.png"],
  },
};

export default function TasteProfilePage() {
  return <TasteProfilePageClient />;
}
