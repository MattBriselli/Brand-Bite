import type { Article, ArticleType } from "@/data/articles";
import type { LiveFeedItem } from "@/data/live-feed-types";
import type { CommunitySighting } from "@/lib/sightings";

export const HOME_FOLLOW_STARTERS = [
  { slug: "ben-and-jerrys", name: "Ben & Jerry's" },
  { slug: "mcdonalds", name: "McDonald's" },
  { slug: "taco-bell", name: "Taco Bell" },
  { slug: "trader-joes", name: "Trader Joe's" },
  { slug: "starbucks", name: "Starbucks" },
  { slug: "crumbl", name: "Crumbl" },
  { slug: "dunkin", name: "Dunkin'" },
  { slug: "chick-fil-a", name: "Chick-fil-A" },
];

export type FeedMode = "unified" | "wire" | "editorial";
export type TimeRange = "all" | "week" | "day";
export type FeedSortMode = "for-you" | "latest" | "trending" | "brand-asc";

export interface UnifiedCardItem {
  kind: "editorial" | "wire" | "sighting";
  id: string;
  title: string;
  href: string;
  isExternal: boolean;
  type: ArticleType;
  brand: string;
  brandSlug: string;
  category: Article["category"];
  publishedAt: string;
  publishedFormatted: string;
  image: string | null;
  imageAlt: string;
  excerpt: string;
  sourceId: string;
  sourceName: string;
  sourceBadgeColor: string;
  isCrossover?: boolean;
  crossoverBrands?: string[];
  crossoverBrandSlugs?: string[];
  editorialArticle?: Article;
  wireItem?: LiveFeedItem;
  sightingItem?: CommunitySighting;
}

export const HOME_FILTERS_STORAGE_KEY = "brandbite:home-filters";

export function formatRelativeRecency(
  publishedAt: string,
  referenceNowMs: number,
  fallback: string
): { short: string; full: string; isRecent: boolean } {
  const ts = Date.parse(publishedAt);
  if (!Number.isFinite(ts) || !referenceNowMs) {
    return { short: fallback, full: fallback, isRecent: false };
  }
  const diffMs = Math.max(0, referenceNowMs - ts);
  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 60) {
    if (diffMins <= 1) {
      return { short: "Just now", full: "Just now", isRecent: true };
    }
    return { short: `${diffMins}m ago`, full: `${diffMins} min ago`, isRecent: true };
  }
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 48) {
    return {
      short: `${diffHours}h ago`,
      full: `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`,
      isRecent: diffHours < 24,
    };
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return {
      short: `${diffDays}d ago`,
      full: `${diffDays} ${diffDays === 1 ? "day" : "days"} ago`,
      isRecent: false,
    };
  }
  return { short: fallback, full: fallback, isRecent: false };
}
