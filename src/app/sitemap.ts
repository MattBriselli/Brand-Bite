import type { MetadataRoute } from "next";
import { ARTICLES, BRANDS } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";

export const dynamic = "force-static";

const SITE_URL = "https://eatbrandbite.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const nowMs = now.getTime();

  // Compute each brand's true latest timestamp + richness set so Google/AdSense only indexes
  // substantive brand hubs with original BrandBite content (Original article, active Special, or Menu Catalog).
  // Wire-only hubs stay noindex,follow so syndicated link lists aren't flagged as thin content.
  const latestByBrand = new Map<string, number>();
  const richBrands = new Set<string>();

  for (const catalog of Object.values(BRAND_CATALOGS)) {
    const ts = Date.parse(catalog.lastVerifiedAt);
    const nextTs = Number.isFinite(ts) ? ts : nowMs;
    const prev = latestByBrand.get(catalog.brandSlug) || 0;
    if (nextTs > prev) latestByBrand.set(catalog.brandSlug, nextTs);
    richBrands.add(catalog.brandSlug);
  }

  for (const item of INITIAL_LIVE_FEED.items || []) {
    const ts = Date.parse(item.publishedAt);
    if (!Number.isFinite(ts)) continue;
    const slugs = new Set([item.brandSlug, ...(item.crossoverBrandSlugs || [])].filter(Boolean));
    for (const slug of slugs) {
      const prev = latestByBrand.get(slug) || 0;
      if (ts > prev) latestByBrand.set(slug, ts);
    }
  }
  for (const art of ARTICLES) {
    const ts = Date.parse(art.publishedTimestamp || art.publishedAt);
    if (!Number.isFinite(ts)) continue;
    const slugs = new Set(
      [art.brandSlug, ...(art.tags || []), ...(art.crossoverBrandSlugs || [])].filter(Boolean)
    );
    for (const slug of slugs) {
      const prev = latestByBrand.get(slug) || 0;
      if (ts > prev) latestByBrand.set(slug, ts);
      richBrands.add(slug);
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
    richBrands.add(special.brandSlug);
  }

  // Only include brands with substantial coverage (thin/empty brand hubs stay noindex,follow).
  const brandRoutes: MetadataRoute.Sitemap = BRANDS.filter(
    (brand) => latestByBrand.has(brand.slug) && richBrands.has(brand.slug)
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
      url: `${SITE_URL}/deals`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/trackers`,
      lastModified: now,
      changeFrequency: "daily",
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
      url: `${SITE_URL}/map`,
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
      url: `${SITE_URL}/about`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/taste`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/newsletter`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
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
