import type { MetadataRoute } from "next";
import { ARTICLES, BRANDS } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";

export const dynamic = "force-static";

const SITE_URL = "https://eatbrandbite.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  // Compute each brand's true latest dispatch/article timestamp so Google gets accurate freshness signals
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
    const ts = Date.parse(art.publishedAt);
    if (!Number.isFinite(ts)) continue;
    const slugs = [art.brandSlug, ...(art.crossoverBrandSlugs || [])].filter(Boolean);
    for (const slug of slugs) {
      const prev = latestByBrand.get(slug) || 0;
      if (ts > prev) latestByBrand.set(slug, ts);
    }
  }

  const brandRoutes: MetadataRoute.Sitemap = BRANDS.map((brand) => {
    const latestTs = latestByBrand.get(brand.slug);
    return {
      url: `${SITE_URL}/brands/${brand.slug}`,
      lastModified: latestTs ? new Date(latestTs) : now,
      changeFrequency: "daily",
      priority: 0.8,
    };
  });

  const reviewRoutes: MetadataRoute.Sitemap = ARTICLES.map((article) => ({
    url: `${SITE_URL}/reviews/${article.slug}`,
    lastModified: new Date(article.publishedAt),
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
