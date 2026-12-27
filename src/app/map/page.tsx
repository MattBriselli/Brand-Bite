import type { Metadata } from "next";
import { GlobalDropsMap } from "@/components/GlobalDropsMap";
import liveFeedData from "@/data/live-feed.json";
import type { LiveFeedPayload } from "@/data/live-feed-types";

export const metadata: Metadata = {
  title: "Global Drops Map — Fast Food & Snack Releases by Country | BrandBite",
  description:
    "Explore current, upcoming, and past fast-food menus and packaged snack drops around the world — from Japan and Canada to the UK, Australia, and the US.",
  alternates: {
    canonical: "/map",
  },
};

export default function GlobalMapPage() {
  const payload = liveFeedData as unknown as LiveFeedPayload;
  return <GlobalDropsMap liveItems={payload.items || []} />;
}
