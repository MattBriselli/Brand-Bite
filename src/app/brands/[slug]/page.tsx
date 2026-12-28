import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ARTICLES, BRANDS } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { WEEKLY_SPECIALS } from "@/data/weekly-specials";
import { getBrandCatalog } from "@/data/brand-catalogs";
import { buildBrandSeoMetadata } from "@/lib/seo";
import { ArticleComments } from "@/components/ArticleComments";
import { BrandLogo } from "@/components/BrandLogo";
import { CopyableTitle } from "@/components/CopyableTitle";
import { BrandCatalogSection } from "@/components/BrandCatalogSection";
import { BrandDispatchesClient } from "@/components/BrandDispatchesClient";
import {
  BrandDealsBanner,
  type BrandPromoBadge,
} from "@/components/BrandDealsBanner";
import { InlinePollsSection } from "@/components/InlinePollsSection";
import { WeeklyBiteSignup } from "@/components/WeeklyBiteSignup";
import { FollowBrandButton } from "@/components/FollowBrandButton";
import { getArticleContentTier } from "@/lib/content-tier";
import { isStaleForPromotion } from "@/lib/timeliness";
import { verdictBadgeClasses } from "@/lib/verdict";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Flame,
  MapPin,
  Sparkles,
} from "lucide-react";

interface BrandDetailPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return BRANDS.map((brand) => ({
    slug: brand.slug,
  }));
}

export async function generateMetadata({
  params,
}: BrandDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const brand = BRANDS.find((b) => b.slug === slug);
  if (!brand) {
    return { title: "Brand Not Found | BrandBite" };
  }

  const wireItems = (INITIAL_LIVE_FEED.items || [])
    .filter(
      (item) =>
        item.brandSlug === brand.slug ||
        (item.crossoverBrandSlugs?.includes(brand.slug) ?? false)
    )
    .sort((a, b) => {
      const aPrimary = a.brandSlug === brand.slug ? 1 : 0;
      const bPrimary = b.brandSlug === brand.slug ? 1 : 0;
      if (aPrimary !== bPrimary) return bPrimary - aPrimary;
      return b.publishedAt.localeCompare(a.publishedAt);
    });
  const brandReviews = ARTICLES.filter(
    (art) =>
      art.brandSlug === brand.slug ||
      art.tags.includes(brand.slug) ||
      (art.crossoverBrandSlugs?.includes(brand.slug) ?? false)
  ).sort((a, b) => {
    const aPrimary = a.brandSlug === brand.slug ? 1 : 0;
    const bPrimary = b.brandSlug === brand.slug ? 1 : 0;
    if (aPrimary !== bPrimary) return bPrimary - aPrimary;
    return (b.publishedTimestamp || b.publishedAt).localeCompare(
      a.publishedTimestamp || a.publishedAt
    );
  });
  const nowMs = Date.now();
  const activeSpecial = WEEKLY_SPECIALS.find((s) => {
    if (s.brandSlug !== brand.slug) return false;
    if (!s.expiresAt) return true;
    const exp = Date.parse(s.expiresAt);
    return !Number.isFinite(exp) || exp >= nowMs;
  });
  const brandCatalog = getBrandCatalog(brand.slug);

  const hasSubstantiveCoverage =
    brandReviews.length > 0 ||
    Boolean(activeSpecial) ||
    Boolean(brandCatalog);

  const latestWireImage =
    activeSpecial?.image ||
    brandReviews.find((art) => Boolean(art.image))?.image ||
    brandCatalog?.heroImage ||
    wireItems.find((item) => Boolean(item.image))?.image;
  const previewImage = latestWireImage || "/brandbite-avatar.png";

  const { title, description } = buildBrandSeoMetadata({
    brand,
    wireItems,
    brandReviews,
    activeSpecial,
    brandCatalog,
    fallbackSyncDate: INITIAL_LIVE_FEED.lastSyncedAt,
  });

  return {
    title,
    description,
    ...(!hasSubstantiveCoverage
      ? {
          robots: {
            index: false,
            follow: true,
          },
        }
      : {}),
    alternates: {
      canonical: `/brands/${brand.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://eatbrandbite.com/brands/${brand.slug}`,
      siteName: "BrandBite",
      type: "website",
      images: [
        {
          url: previewImage,
          alt: `${brand.name} menu drops and limited-time items on BrandBite`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [previewImage],
    },
  };
}

export default async function BrandDetailPage({ params }: BrandDetailPageProps) {
  const { slug } = await params;
  const brand = BRANDS.find((b) => b.slug === slug);

  if (!brand) {
    notFound();
  }

  const wireItems = (INITIAL_LIVE_FEED.items || [])
    .filter(
      (item) =>
        item.brandSlug === brand.slug ||
        (item.crossoverBrandSlugs?.includes(brand.slug) ?? false)
    )
    .sort((a, b) => {
      const aPrimary = a.brandSlug === brand.slug ? 1 : 0;
      const bPrimary = b.brandSlug === brand.slug ? 1 : 0;
      if (aPrimary !== bPrimary) return bPrimary - aPrimary;
      return b.publishedAt.localeCompare(a.publishedAt);
    });
  const brandReviews = ARTICLES.filter(
    (art) =>
      art.brandSlug === brand.slug ||
      art.tags.includes(brand.slug) ||
      (art.crossoverBrandSlugs?.includes(brand.slug) ?? false)
  ).sort((a, b) => {
    const aPrimary = a.brandSlug === brand.slug ? 1 : 0;
    const bPrimary = b.brandSlug === brand.slug ? 1 : 0;
    if (aPrimary !== bPrimary) return bPrimary - aPrimary;
    return (b.publishedTimestamp || b.publishedAt).localeCompare(
      a.publishedTimestamp || a.publishedAt
    );
  });

  const nowMs = Date.now();
  const activeSpecial = WEEKLY_SPECIALS.find((s) => {
    if (s.brandSlug !== brand.slug) return false;
    if (!s.expiresAt) return true;
    const exp = Date.parse(s.expiresAt);
    return !Number.isFinite(exp) || exp >= nowMs;
  });
  const brandCatalog = getBrandCatalog(brand.slug);

  // Collect verified promo codes for this brand from active specials & recent articles
  const brandPromoCodes: BrandPromoBadge[] = [];
  const seenPromoCodes = new Set<string>();
  const normalizedBrandName = brand.name.toLowerCase();

  if (activeSpecial?.promoCode) {
    const code = activeSpecial.promoCode.trim();
    if (code && !seenPromoCodes.has(code.toUpperCase())) {
      seenPromoCodes.add(code.toUpperCase());
      brandPromoCodes.push({
        code,
        label: activeSpecial.headline,
      });
    }
  }

  for (const art of ARTICLES) {
    if (isStaleForPromotion(art, nowMs)) continue;
    const structured = art.quickFacts?.promoCodes || [];
    for (const entry of structured) {
      const labelLower = (entry.label || "").toLowerCase();
      const matchesBrand =
        art.brandSlug === brand.slug ||
        (labelLower.length > 0 && labelLower.includes(normalizedBrandName));
      if (!matchesBrand) continue;
      const code = entry.code.trim();
      if (code && !seenPromoCodes.has(code.toUpperCase())) {
        seenPromoCodes.add(code.toUpperCase());
        brandPromoCodes.push({
          code,
          label: entry.label,
          articleSlug: art.slug,
          articleTitle: art.title,
        });
      }
    }

    if (
      structured.length === 0 &&
      art.brandSlug === brand.slug &&
      art.quickFacts?.promoCode
    ) {
      const code = art.quickFacts.promoCode.trim();
      if (code && !code.includes("·") && !seenPromoCodes.has(code.toUpperCase())) {
        seenPromoCodes.add(code.toUpperCase());
        brandPromoCodes.push({
          code,
          articleSlug: art.slug,
          articleTitle: art.title,
        });
      }
    }
  }

  const seoMeta = buildBrandSeoMetadata({
    brand,
    wireItems,
    brandReviews,
    activeSpecial,
    brandCatalog,
    fallbackSyncDate: INITIAL_LIVE_FEED.lastSyncedAt,
  });

  const brandJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: seoMeta.title.replace(/\s*\|\s*BrandBite$/, ""),
        description: seoMeta.description,
        url: `https://eatbrandbite.com/brands/${brand.slug}`,
        ...(seoMeta.latestIso ? { dateModified: seoMeta.latestIso } : {}),
        about: {
          "@type": "Organization",
          name: brand.name,
        },
        isPartOf: { "@id": "https://eatbrandbite.com/#website" },
      },
      ...(brandCatalog && brandCatalog.items.length > 0
        ? [
            {
              "@type": "Menu",
              name: `${brand.name} — ${brandCatalog.title}`,
              description: brandCatalog.subtitle,
              url: `https://eatbrandbite.com/brands/${brand.slug}#menu-tracker`,
              hasMenuSection: [
                {
                  "@type": "MenuSection",
                  name: `${brand.name} Tracked Menu Lineup`,
                  hasMenuItem: brandCatalog.items.map((item) => ({
                    "@type": "MenuItem",
                    name: item.name,
                    description: item.summary,
                    ...(item.dairyFree || item.oatMilk
                      ? { suitableForDiet: "https://schema.org/VeganDiet" }
                      : {}),
                  })),
                },
              ],
            },
          ]
        : []),
      ...(wireItems.length > 0 || brandReviews.length > 0
        ? [
            {
              "@type": "ItemList",
              name: `Latest ${brand.name} Menu Drops & News`,
              numberOfItems: Math.min(10, brandReviews.length + wireItems.length),
              itemListElement: [
                ...brandReviews.slice(0, 4).map((art) => ({
                  name: art.title,
                  url: `https://eatbrandbite.com/reviews/${art.slug}`,
                })),
                ...wireItems.slice(0, 6).map((item) => ({
                  name: item.title,
                  url: item.url,
                })),
              ]
                .slice(0, 10)
                .map((entry, idx) => ({
                  "@type": "ListItem",
                  position: idx + 1,
                  name: entry.name,
                  url: entry.url,
                })),
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: "https://eatbrandbite.com/",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Brands A–Z",
            item: "https://eatbrandbite.com/brands",
          },
          {
            "@type": "ListItem",
            position: 3,
            name: brand.name,
            item: `https://eatbrandbite.com/brands/${brand.slug}`,
          },
        ],
      },
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(brandJsonLd) }}
      />
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]"
      >
        <Link
          href="/brands"
          className="hover:text-[var(--accent-brand)] inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          All Brands A–Z
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[var(--text-primary)]">{brand.name}</span>
      </nav>

      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[var(--bg-subtle)] text-[var(--text-primary)]">
            {brand.segment}
          </span>
          <span className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
            Headquarters: <strong className="text-[var(--text-primary)]">{brand.headquarters}</strong>
          </span>
        </div>

        <div className="flex items-center gap-4">
          <BrandLogo
            slug={brand.slug}
            name={brand.name}
            accentColor={brand.accentColor}
            size="lg"
          />
          <CopyableTitle
            as="h1"
            href={`/brands/${brand.slug}`}
            className="hero-headline font-black text-[var(--text-primary)]"
          >
            {brand.name} Menu News &amp; Limited-Time Drops
          </CopyableTitle>
        </div>

        <p className="text-base text-[var(--text-secondary)] max-w-3xl leading-relaxed">
          {brand.description}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border-subtle)]">
          <div className="text-xs text-[var(--text-secondary)]">
            <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
              Known For:
            </span>{" "}
            {brand.signatureItem}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <FollowBrandButton
              brandSlug={brand.slug}
              brandName={brand.name}
              size="md"
            />
            <Link
              href={`/live?brand=${brand.slug}`}
              rel="nofollow"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] px-4 py-2 text-xs font-bold text-[var(--pill-active-text)] hover:opacity-90 transition-opacity"
            >
              Filter {brand.name} in Full Live Wire
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Active Specials & Verified Promo Codes for this Brand */}
      <BrandDealsBanner
        brandName={brand.name}
        brandSlug={brand.slug}
        activeSpecial={activeSpecial}
        promoCodes={brandPromoCodes}
      />

      {/* Interactive Ratable Product & Ongoing Drop Catalog (when configured for this brand) */}
      {brandCatalog && (
        <BrandCatalogSection
          catalog={brandCatalog}
          lastSyncedAt={INITIAL_LIVE_FEED.lastSyncedAt}
        />
      )}

      {/* Original BrandBite Coverage elevated above Wire Dispatches when available */}
      {brandReviews.length > 0 && (
        <section id="brand-originals" aria-labelledby="brand-reviews-heading" className="scroll-mt-24 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <CopyableTitle
              as="h2"
              id="brand-reviews-heading"
              anchor="brand-originals"
              className="section-headline font-black text-[var(--text-primary)]"
            >
              BrandBite Original {brand.name} Stories ({brandReviews.length})
            </CopyableTitle>
            <Link
              href="/reviews"
              className="text-xs font-bold text-[var(--accent-brand)] hover:underline"
            >
              All BrandBite Originals →
            </Link>
          </div>
          <div className="card-grid">
            {brandReviews.map((art) => (
              <article
                key={art.id}
                className={`card ${art.image ? "has-image" : ""}`}
              >
                {art.image && (
                  <img
                    src={art.image}
                    alt={art.imageAlt}
                    width={800}
                    height={500}
                    loading="lazy"
                  />
                )}
                <header className="px-5 pt-4 pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(() => {
                        const tier = getArticleContentTier(art);
                        return (
                          <span
                            className={`px-2 py-0.5 rounded-md font-extrabold text-[11px] whitespace-nowrap ${tier.pillClasses}`}
                          >
                            {tier.shortLabel}
                          </span>
                        );
                      })()}
                      {art.review && (
                        <span
                          className={`px-2 py-0.5 rounded-md font-extrabold text-[11px] ${verdictBadgeClasses(
                            art.review.verdict
                          )}`}
                        >
                          {art.review.rating.toFixed(1)}/10 • {art.review.verdict}
                        </span>
                      )}
                    </div>
                    <time
                      dateTime={art.publishedAt}
                      className="text-[var(--text-secondary)] font-medium"
                    >
                      {art.publishedDateFormatted}
                    </time>
                  </div>
                  <h3 className="text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                    <Link
                      href={`/reviews/${art.slug}`}
                      className="card-link hover:text-[var(--accent-brand)] transition-colors"
                    >
                      {art.title}
                    </Link>
                  </h3>
                </header>
                <div className="px-5 py-2">
                  <p className="snippet text-sm text-[var(--text-secondary)] leading-relaxed">
                    {art.excerpt}
                  </p>
                </div>
                <footer className="px-5 py-3.5 mt-2 border-t border-[var(--border-subtle)] bg-[var(--bg-muted-card)] flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--text-primary)]">
                    {art.review?.pricePaid || brand.name}
                  </span>
                  <Link
                    href={`/reviews/${art.slug}`}
                    className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
                  >
                    {art.review ? "Read Full Verdict" : "Read Story"}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </footer>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Live Wire Dispatches for this Brand */}
      <section aria-labelledby="brand-live-wire-heading" className="space-y-5">
        <BrandDispatchesClient
          brandSlug={brand.slug}
          brandName={brand.name}
          items={wireItems}
        />
      </section>

      {/* Reader Discussion for this Brand */}
      <ArticleComments articleSlug={`brand-${brand.slug}`} />

      {/* Taste Test Rubric Callout (when no Original exists for this brand yet) */}
      {brandReviews.length === 0 && (
        <section className="rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Coming Soon
            </span>
            <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
              Original {brand.name} Taste Tests &amp; Verdicts
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              First-hand {brand.name} orders, real table photos, price paid, and honest Must Buy / Skip It calls — zero calorie counting, just whether it tastes great.
            </p>
          </div>
          <Link
            href="/reviews"
            className="rounded-xl bg-[var(--accent-brand)] px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:opacity-90 transition-opacity"
          >
            See Our 10-Point Rubric
          </Link>
        </section>
      )}

      {/* Active Weekly Polls & Matchups (unvoted & brand-relevant first) */}
      <InlinePollsSection
        brandSlug={brand.slug}
        heading="Weekly Polls & Community Matchups"
        subtitle="Vote live before you go — instant results, no sign-in required."
      />

      {/* Brand-Tailored Newsletter Drop Alert CTA */}
      <WeeklyBiteSignup
        placement="brand_page"
        compact
        surface="light"
        brandName={brand.name}
      />
    </div>
  );
}
