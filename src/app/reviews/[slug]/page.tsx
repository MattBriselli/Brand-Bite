import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock } from "lucide-react";
import { ARTICLES } from "@/data/articles";
import { ReviewArticleView } from "@/components/ReviewArticleView";
import { buildArticleMetaDescription, buildArticleSeoTitle } from "@/lib/seo";
import { isStaleForPromotion } from "@/lib/timeliness";

interface ReviewDetailPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  if (ARTICLES.length === 0) {
    // Required placeholder param for Next.js static export while ARTICLES is empty; marked noindex.
    return [{ slug: "coming-soon" }];
  }
  return ARTICLES.map((article) => ({
    slug: article.slug,
  }));
}

export async function generateMetadata({
  params,
}: ReviewDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = ARTICLES.find((a) => a.slug === slug);

  if (!article) {
    return {
      title: "Original Reviews Coming Soon | BrandBite",
      robots: { index: false, follow: true },
    };
  }

  const previewImage = article.image || "/brandbite-avatar.png";
  const seoTitle = buildArticleSeoTitle(article);
  const seoDescription = buildArticleMetaDescription(article);
  const publishedTime = article.publishedTimestamp || `${article.publishedAt}T12:00:00.000Z`;

  return {
    title: seoTitle,
    description: seoDescription,
    alternates: {
      canonical: `/reviews/${article.slug}`,
    },
    openGraph: {
      title: article.seoTitle || article.title,
      description: seoDescription,
      url: `https://eatbrandbite.com/reviews/${article.slug}`,
      siteName: "BrandBite",
      type: "article",
      publishedTime,
      images: [
        {
          url: previewImage,
          alt: article.imageAlt || article.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: article.seoTitle || article.title,
      description: seoDescription,
      images: [previewImage],
    },
  };
}

export default async function ReviewDetailPage({ params }: ReviewDetailPageProps) {
  const { slug } = await params;
  const article = ARTICLES.find((a) => a.slug === slug);

  if (!article) {
    if (slug === "coming-soon" && ARTICLES.length === 0) {
      return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
          <section className="rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 sm:p-10 space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Coming Soon
            </span>
            <h1 className="section-headline font-black text-[var(--text-primary)]">
              First Original BrandBite Reviews Are Coming Soon
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Every review is tasted and photographed first-hand by EatBrandBite. Check out our scoring rubric or browse 160+ live fast-food &amp; snack dispatches.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                href="/reviews"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--accent-brand-hover)] transition-colors"
              >
                See Our 10-Point Verdict Scale
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      );
    }
    notFound();
  }

  const orderedArticles = [...ARTICLES].sort((a, b) =>
    (b.publishedTimestamp || b.publishedAt).localeCompare(
      a.publishedTimestamp || a.publishedAt
    )
  );
  const currentIndex = orderedArticles.findIndex((a) => a.slug === article.slug);

  const toNavCard = (candidate: (typeof ARTICLES)[number]) => ({
    slug: candidate.slug,
    title: candidate.title,
    subtitle: candidate.subtitle || candidate.excerpt,
    brand: candidate.brand,
    brandSlug: candidate.brandSlug,
    crossoverBrandSlugs: candidate.crossoverBrandSlugs,
    tags: candidate.tags,
    type: candidate.type,
    publishedDateFormatted: candidate.publishedDateFormatted,
    image: candidate.image,
    imageAlt: candidate.imageAlt,
    rating: candidate.review?.rating,
    verdict: candidate.review?.verdict,
  });

  const newerArticle =
    currentIndex > 0 ? toNavCard(orderedArticles[currentIndex - 1]) : null;
  const olderArticle =
    currentIndex >= 0 && currentIndex < orderedArticles.length - 1
      ? toNavCard(orderedArticles[currentIndex + 1])
      : null;

  const nowMs = Date.now();
  const relatedArticles = orderedArticles
    .filter((a) => a.slug !== article.slug && !isStaleForPromotion(a, nowMs))
    .map((candidate) => {
      let score = 0;
      if (candidate.brandSlug === article.brandSlug) score += 6;
      if (candidate.category === article.category) score += 3;
      const sharedTags = candidate.tags.filter((t) => article.tags.includes(t)).length;
      score += sharedTags * 2;
      const candMs = Date.parse(candidate.publishedTimestamp || candidate.publishedAt);
      const ageDays = Number.isFinite(candMs)
        ? Math.max(0, (nowMs - candMs) / (24 * 60 * 60 * 1000))
        : 999;
      if (ageDays <= 7) score += 5;
      else if (ageDays <= 21) score += 2;
      else if (ageDays > 45) score -= 4;
      return { candidate, score };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.candidate.publishedTimestamp || b.candidate.publishedAt).localeCompare(
        a.candidate.publishedTimestamp || a.candidate.publishedAt
      );
    })
    .slice(0, 12)
    .map(({ candidate }) => toNavCard(candidate));

  return (
    <ReviewArticleView
      article={article}
      relatedArticles={relatedArticles}
      newerArticle={newerArticle}
      olderArticle={olderArticle}
      articlePosition={
        currentIndex >= 0
          ? { index: currentIndex + 1, total: orderedArticles.length }
          : undefined
      }
    />
  );
}
