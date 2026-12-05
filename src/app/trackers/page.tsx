import type { Metadata } from "next";
import { MenuTrackersHub } from "@/components/MenuTrackersHub";

export const metadata: Metadata = {
  title: "Interactive Menu Trackers — Crumbl, Ben & Jerry's, Aldi & More | BrandBite",
  description:
    "Track, rate 1–5★, and get drop alerts for 10 interactive brand menus including Crumbl, Ben & Jerry's, Aldi, Costco, Trader Joe's, PopUp Bagels, Levain, Salt & Straw, Jeni's, and Insomnia Cookies.",
  alternates: {
    canonical: "/trackers",
  },
  openGraph: {
    title: "Interactive Menu Trackers | BrandBite",
    description:
      "Rate what you've tried 1–5★, filter oat-milk & dairy-free picks, and watch upcoming flavors for drop alerts across 10 tracked menus.",
    url: "https://eatbrandbite.com/trackers",
    siteName: "BrandBite",
    type: "website",
    images: [{ url: "/brandbite-avatar.png", alt: "BrandBite Interactive Menu Trackers" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Interactive Menu Trackers | BrandBite",
    description:
      "Rate what you've tried 1–5★, filter oat-milk & dairy-free picks, and watch upcoming flavors across 10 tracked menus.",
    images: ["/brandbite-avatar.png"],
  },
};

export default function TrackersPage() {
  return <MenuTrackersHub />;
}
