import type { MetadataRoute } from "next";
import { ARTICLES, BRANDS } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";

export const dynamic = "force-static";

const SITE_URL = "https://eatbrandbite.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const nowMs = now.getTime();

  // Compute each brand's true latest dispatch/article/special timestamp so Google gets accurate
  // freshness signals and we only index brand hubs that actually have live coverage.
  const latestByBrand = new Map<string, number>();
  for (const item of INITIAL_LIVE_FEED.items || []) {
    const ts = Date.parse(item.publishedAt);
    if (!Number.isFinite(ts)) continue;
    const slugs = [item.brandSlug, ...(item.crossoverBrandSlugs || [])].filter(Boolean);
    for (const slug of slugs) {
      const prev = latestByBrand.get(slug) || 0;
      if (ts > prev) latestByBrand.set(slug, ts);
    }
  }
  for (const art of ARTICLES) {
    const ts = Date.parse(art.publishedTimestamp || art.publishedAt);
    if (!Number.isFinite(ts)) continue;
    const slugs = [art.brandSlug, ...(art.crossoverBrandSlugs || [])].filter(Boolean);
    for (const slug of slugs) {
      const prev = latestByBrand.get(slug) || 0;
      if (ts > prev) latestByBrand.set(slug, ts);
    }
  }
  for (const special of WEEKLY_SPECIALS) {
    if (special.expiresAt) {
      const exp = Date.parse(special.expiresAt);
      if (Number.isFinite(exp) && exp < nowMs) continue;
    }
    const ts = Date.parse(special.verifiedAt);
    const prev = latestByBrand.get(special.brandSlug) || 0;
    const nextTs = Number.isFinite(ts) ? ts : nowMs;
    if (nextTs > prev) latestByBrand.set(special.brandSlug, nextTs);
  }

  // Only include brands with active dispatches, original articles, or rotating weekly specials
  // (empty brand hubs are marked noindex,follow until live coverage lands).
  const brandRoutes: MetadataRoute.Sitemap = BRANDS.filter((brand) =>
    latestByBrand.has(brand.slug)
  ).map((brand) => {
    const latestTs = latestByBrand.get(brand.slug)!;
    return {
      url: `${SITE_URL}/brands/${brand.slug}`,
      lastModified: new Date(latestTs),
      changeFrequency: "daily",
      priority: 0.8,
    };
  });

  const reviewRoutes: MetadataRoute.Sitemap = ARTICLES.map((article) => ({
    url: `${SITE_URL}/reviews/${article.slug}`,
    lastModified: new Date(article.publishedTimestamp || article.publishedAt),
    changeFrequency: "monthly",
    priority: 0.9,
  }));

  return [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/live`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/specials`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/polls`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/crossovers`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/reviews`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/brands`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/press`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/privacy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    ...reviewRoutes,
    ...brandRoutes,
  ];
}
