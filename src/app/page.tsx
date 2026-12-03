import React, { Suspense } from "react";
import { HomeFeed } from "@/components/HomeFeed";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";

export default function HomePage() {
  const initialFeed = {
    ...INITIAL_LIVE_FEED,
    items: (INITIAL_LIVE_FEED.items || []).slice(0, 48),
  };

  return (
    <Suspense
      fallback={
        <div
          data-loading-fallback="true"
          className="max-w-7xl mx-auto px-4 py-12 min-h-screen text-sm text-[var(--text-secondary)]"
        >
          Loading latest fast-food news and snack reviews...
        </div>
      }
    >
      <HomeFeed initialFeed={initialFeed} />
    </Suspense>
  );
}
