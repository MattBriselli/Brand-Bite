import type { Metadata } from "next";
import { GlobalDropsMap } from "@/components/GlobalDropsMap";
import { ARTICLES } from "@/data/articles";
import liveFeedData from "@/data/live-feed.json";
import type { LiveFeedPayload } from "@/data/live-feed-types";
import { buildSlimMapDrops } from "@/lib/global-drops";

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
  // Precompute slim country/timeline records on the server so the 2.4 MB live-feed.json
  // is never serialized into the client bundle.
  const drops = buildSlimMapDrops(ARTICLES, payload.items || []);
  return <GlobalDropsMap drops={drops} lastSyncedAt={payload.lastSyncedAt} />;
}
