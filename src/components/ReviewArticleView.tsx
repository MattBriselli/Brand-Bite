"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  MapPin,
  Receipt,
  Sparkles,
  Star,
  Tag,
  XCircle,
} from "lucide-react";
import type { Article, PromoCodeEntry } from "@/data/articles";
import { buildArticleMetaDescription } from "@/lib/seo";
import { verdictBadgeClasses } from "@/lib/verdict";
import { trackReviewRead } from "@/lib/analytics";
import { ArticleComments } from "@/components/ArticleComments";
import { InlinePollsSection } from "@/components/InlinePollsSection";
import { CopyableTitle } from "@/components/CopyableTitle";
import { showCopyToast } from "@/components/CopyToastHost";
import {
  AUTH_CHANGED_EVENT,
  clearGoogleSession,
  readGoogleSession,
  signInWithGoogleEmailOnly,
  type GoogleUserSession,
} from "@/lib/google-auth";
import { fetchUpvotes, toggleUpvote } from "@/lib/upvotes";
import { recordCardView } from "@/lib/trending";

export interface RelatedArticleCard {
  slug: string;
  title: string;
  brand: string;
  type: Article["type"];
  publishedDateFormatted: string;
  image?: string | null;
  imageAlt?: string;
  rating?: number;
  verdict?: NonNullable<Article["review"]>["verdict"];
}

interface ReviewArticleViewProps {
  article: Article;
  relatedArticles?: RelatedArticleCard[];
}

async function copyPromoCode(code: string) {
  const cleanCode = code.trim();
  if (!cleanCode) return;
  try {
    await navigator.clipboard.writeText(cleanCode);
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = cleanCode;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    } catch {
      // Ignore clipboard fallback errors
    }
  }
  showCopyToast(`Copied promo code ${cleanCode}!`);
}

function parsePromoCodes(
  structured?: PromoCodeEntry[],
  rawCode?: string
): PromoCodeEntry[] {
  if (Array.isArray(structured) && structured.length > 0) {
    return structured.filter((entry) => Boolean(entry.code?.trim()));
  }
  if (!rawCode?.trim()) return [];

  return rawCode
    .split(/\s*[·•|;]\s*/)
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map((segment) => {
      const match = segment.match(/^([A-Za-z0-9_-]+)\s*\(([^)]+)\)$/);
      if (match) {
        return { code: match[1].trim(), label: match[2].trim() };
      }
      return { code: segment };
    });
}

function renderRichParagraph(
  text: string,
  copiedCode: string | null,
  onCopy: (code: string) => void
): React.ReactNode[] {
  // Supports inline markdown links [label](https://...), clickable promo codes `CODE`, and **bold** spans
  const tokenRegex = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    if (match[1] && match[2]) {
      parts.push(
        <a
          key={`link-${keyIdx++}`}
          href={match[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-[var(--accent-brand)] underline underline-offset-4 hover:opacity-80 transition-opacity"
        >
          {match[1]}
        </a>
      );
    } else if (match[3]) {
      const codeText = match[3];
      const isCopied = copiedCode === codeText;
      parts.push(
        <button
          key={`code-${keyIdx++}`}
          type="button"
          onClick={() => onCopy(codeText)}
          title={`Click to copy ${codeText}`}
          className={`mx-0.5 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-sm font-extrabold tracking-wide transition-colors cursor-pointer align-baseline ${
            isCopied
              ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-[var(--accent-brand)]/40 bg-[var(--bg-subtle)] text-[var(--accent-brand)] hover:border-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/10"
          }`}
        >
          <span>{codeText}</span>
          {isCopied ? (
            <Check className="w-3 h-3" aria-hidden="true" />
          ) : (
            <Copy className="w-3 h-3 opacity-70" aria-hidden="true" />
          )}
        </button>
      );
    } else if (match[4]) {
      parts.push(
        <strong
          key={`bold-${keyIdx++}`}
          className="font-extrabold text-[var(--text-primary)]"
        >
          {match[4]}
        </strong>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function ReviewArticleView({
  article,
  relatedArticles = [],
}: ReviewArticleViewProps) {
  const [googleUser, setGoogleUser] = useState<GoogleUserSession | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [upvoteCount, setUpvoteCount] = useState(0);
  const [hasUpvoted, setHasUpvoted] = useState(false);
  const [upvoting, setUpvoting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopyPromo = (code: string) => {
    void copyPromoCode(code);
    setCopiedCode(code);
    window.setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2000);
  };

  useEffect(() => {
    setGoogleUser(readGoogleSession());
    setAuthHydrated(true);
    const onAuthChanged = (e: Event) => {
      const custom = e as CustomEvent<GoogleUserSession | null>;
      setGoogleUser(custom.detail ?? readGoogleSession());
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, []);

  useEffect(() => {
    if (!authHydrated) return;
    let active = true;
    const key = article.id.toLowerCase();
    fetchUpvotes(googleUser?.idToken).then(({ counts, userUpvoted }) => {
      if (!active) return;
      setUpvoteCount(counts[key] || 0);
      setHasUpvoted(userUpvoted.has(key));
    });
    return () => {
      active = false;
    };
  }, [authHydrated, article.id, googleUser?.idToken]);

  useEffect(() => {
    if (!authHydrated || !article?.id) return;
    recordCardView({
      itemId: article.id,
      cardTitle: article.title,
      brandSlug: article.brandSlug,
      brandName: article.brand,
      cardType: "review",
      idToken: googleUser?.idToken,
    });
  }, [authHydrated, article?.id, article?.title, article?.brandSlug, article?.brand, googleUser?.idToken]);

  const handleToggleUpvote = async () => {
    if (upvoting) return;
    let activeSession = googleUser;
    if (!activeSession) {
      const res = await signInWithGoogleEmailOnly({
        actionLabel: "upvote this article",
      });
      if (!res.ok) return;
      activeSession = res.session;
      setGoogleUser(res.session);
    }
    setUpvoting(true);
    try {
      const res = await toggleUpvote(article.id, activeSession.idToken);
      if (!res.ok) {
        if (res.status === 401) {
          clearGoogleSession();
          setGoogleUser(null);
        }
        return;
      }
      setUpvoteCount(res.count);
      setHasUpvoted(res.upvoted);
    } finally {
      setUpvoting(false);
    }
  };

  useEffect(() => {
    trackReviewRead({
      slug: article.slug,
      brandSlug: article.brandSlug,
      rating: article.review?.rating,
      verdict: article.review?.verdict,
    });
  }, [article.slug, article.brandSlug, article.review?.rating, article.review?.verdict]);

  const articleImageUrl = article.image
    ? article.image.startsWith("http")
      ? article.image
      : `https://eatbrandbite.com${article.image}`
    : "https://eatbrandbite.com/brandbite-avatar.png";

  const canonicalUrl = `https://eatbrandbite.com/reviews/${article.slug}`;
  const publishedIso = article.publishedTimestamp || `${article.publishedAt}T12:00:00Z`;
  const cleanDescription = buildArticleMetaDescription(article);

  const quickFactsPromoCodes = parsePromoCodes(
    article.quickFacts?.promoCodes,
    article.quickFacts?.promoCode || article.dealCode
  );
  const quickFacts = {
    launchDate: article.quickFacts?.launchDate,
    endDate: article.quickFacts?.endDate || article.ltoEndDate,
    price: article.quickFacts?.price || article.review?.pricePaid,
    promoCode: article.quickFacts?.promoCode || article.dealCode,
    whereToGet: article.quickFacts?.whereToGet || article.review?.availability,
  };
  const hasQuickFacts = Boolean(
    !article.review &&
      (quickFacts.launchDate ||
        quickFacts.endDate ||
        quickFacts.price ||
        quickFactsPromoCodes.length > 0 ||
        quickFacts.whereToGet)
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      article.review
        ? {
            "@type": "Review",
            name: article.title,
            headline: article.title,
            description: cleanDescription,
            datePublished: publishedIso,
            dateModified: publishedIso,
            url: canonicalUrl,
            image: {
              "@type": "ImageObject",
              url: articleImageUrl,
            },
            author: {
              "@type": "Person",
              name: article.author || "Matt",
            },
            publisher: {
              "@type": "Organization",
              name: "BrandBite",
              url: "https://eatbrandbite.com",
              logo: {
                "@type": "ImageObject",
                url: "https://eatbrandbite.com/brandbite-avatar.png",
              },
            },
            itemReviewed: {
              "@type": "Product",
              name: article.title,
              brand: {
                "@type": "Brand",
                name: article.brand,
              },
            },
            reviewRating: {
              "@type": "Rating",
              ratingValue: article.review.rating,
              bestRating: 10,
              worstRating: 1,
            },
          }
        : {
            "@type": "NewsArticle",
            headline: article.title,
            description: cleanDescription,
            datePublished: publishedIso,
            dateModified: publishedIso,
            mainEntityOfPage: canonicalUrl,
            url: canonicalUrl,
            image: [
              {
                "@type": "ImageObject",
                url: articleImageUrl,
              },
            ],
            articleSection: article.category,
            keywords: article.tags.join(", "),
            isAccessibleForFree: true,
            wordCount: article.body
              .join(" ")
              .trim()
              .split(/\s+/)
              .filter(Boolean).length,
            ...(article.brand && article.brand !== "BrandBite"
              ? {
                  about: {
                    "@type": "Brand",
                    name: article.brand,
                  },
                }
              : {}),
            ...(article.crossoverBrands && article.crossoverBrands.length > 0
              ? {
                  mentions: article.crossoverBrands.map((name) => ({
                    "@type": "Brand",
                    name,
                  })),
                }
              : {}),
            author: {
              "@type": "Organization",
              name: article.author || "BrandBite Desk",
              url: "https://eatbrandbite.com/press",
            },
            publisher: {
              "@type": "Organization",
              name: "BrandBite",
              url: "https://eatbrandbite.com",
              logo: {
                "@type": "ImageObject",
                url: "https://eatbrandbite.com/brandbite-avatar.png",
              },
            },
          },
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
            name: "Originals & Reviews",
            item: "https://eatbrandbite.com/reviews",
          },
          {
            "@type": "ListItem",
            position: 3,
            name: article.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}

      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]"
      >
        <Link href="/" className="hover:text-[var(--accent-brand)]">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          href="/reviews"
          className="hover:text-[var(--accent-brand)] inline-flex items-center gap-1"
        >
          Original Reviews
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          href={`/brands/${article.brandSlug}`}
          className="hover:text-[var(--accent-brand)]"
        >
          {article.brand}
        </Link>
      </nav>

      <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-clip shadow-xs">
        {article.image && (
          <img
            src={article.image}
            alt={article.imageAlt}
            width={1200}
            height={750}
            fetchPriority="high"
            className="w-full aspect-[16/10] object-cover border-b border-[var(--border-subtle)]"
          />
        )}

        <div className="p-6 sm:p-10 space-y-8">
          <header className="space-y-4 border-b border-[var(--border-subtle)] pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--accent-brand)] px-2.5 py-1 text-white uppercase tracking-wider">
                  BrandBite Original {article.type}
                </span>
                {article.isCrossover && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-fuchsia-600 to-violet-600 px-2.5 py-1 text-white uppercase tracking-wider">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Crossover
                  </span>
                )}
                <Link
                  href={`/brands/${article.brandSlug}`}
                  className="rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-primary)] hover:opacity-85 transition-opacity"
                >
                  {article.brand}
                </Link>
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)] font-semibold">
                  <Flame
                    className="w-3.5 h-3.5 text-[var(--accent-brand)]"
                    aria-hidden="true"
                  />
                  {article.category}
                </span>
                <span className="text-[var(--text-secondary)] font-medium">
                  • {article.publishedDateFormatted} • By {article.author}
                </span>
              </div>

              <button
                type="button"
                disabled={upvoting}
                aria-pressed={hasUpvoted}
                onClick={handleToggleUpvote}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-60 ${
                  hasUpvoted
                    ? "bg-[var(--accent-brand)] text-white shadow-xs"
                    : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                }`}
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{hasUpvoted ? "Upvoted" : "Upvote"}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                    hasUpvoted
                      ? "bg-white/20 text-white"
                      : "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  }`}
                >
                  {upvoteCount}
                </span>
              </button>
            </div>

            <CopyableTitle
              as="h1"
              href={`/reviews/${article.slug}`}
              className="hero-headline font-black text-[var(--text-primary)]"
            >
              {article.title}
            </CopyableTitle>

            {article.subtitle && (
              <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
                {article.subtitle}
              </p>
            )}
          </header>

          {/* Front-loaded Quick Facts (Price, Dates, Promo Code, Where to Get It) */}
          {hasQuickFacts && (
            <section
              aria-label="Quick Facts"
              className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-4 sm:p-5 space-y-3"
            >
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                At a Glance
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                {quickFactsPromoCodes.map((entry) => {
                  const isCopied = copiedCode === entry.code;
                  return (
                    <div key={`${entry.code}-${entry.label || ""}`}>
                      <button
                        type="button"
                        onClick={() => handleCopyPromo(entry.code)}
                        title={`Click to copy promo code ${entry.code}`}
                        className={`group/promo w-full h-full flex items-start justify-between gap-3 rounded-xl bg-[var(--bg-surface)] border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                          isCopied
                            ? "border-emerald-500/70 shadow-xs"
                            : "border-[var(--border-subtle)] hover:border-[var(--accent-brand)] hover:shadow-xs"
                        }`}
                      >
                        <span className="flex items-start gap-2 min-w-0">
                          <Tag
                            className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            <span className="block text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                              {entry.label
                                ? `Verified Promo Code · ${entry.label}`
                                : "Verified Promo Code"}
                            </span>
                            <span className="mt-1 flex items-center gap-2 flex-wrap">
                              <code className="inline-block rounded-md border border-[var(--accent-brand)]/40 bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-sm font-extrabold tracking-wide text-[var(--accent-brand)] group-hover/promo:bg-[var(--accent-brand)]/10 transition-colors">
                                {entry.code}
                              </code>
                              <span
                                className={`text-[11px] font-bold transition-colors ${
                                  isCopied
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-[var(--text-secondary)] group-hover/promo:text-[var(--accent-brand)]"
                                }`}
                              >
                                {isCopied ? "Copied!" : "Tap to copy"}
                              </span>
                            </span>
                          </span>
                        </span>
                        {isCopied ? (
                          <Check
                            className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy
                            className="w-4 h-4 text-[var(--text-secondary)] group-hover/promo:text-[var(--accent-brand)] shrink-0 mt-0.5 transition-colors"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  );
                })}
                {quickFacts.price && (
                  <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                    <Receipt className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                        Price / Offer
                      </dt>
                      <dd className="font-bold text-[var(--text-primary)] mt-0.5">
                        {quickFacts.price}
                      </dd>
                    </div>
                  </div>
                )}
                {(quickFacts.launchDate || quickFacts.endDate) && (
                  <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                    <Calendar className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                        {quickFacts.endDate && !quickFacts.launchDate ? "Ends" : "Dates"}
                      </dt>
                      <dd className="font-bold text-[var(--text-primary)] mt-0.5">
                        {[
                          quickFacts.launchDate ? `Starts ${quickFacts.launchDate}` : null,
                          quickFacts.endDate ? `Ends ${quickFacts.endDate}` : null,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </dd>
                    </div>
                  </div>
                )}
                {quickFacts.whereToGet && (
                  <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                    <MapPin className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                        Where to Get It
                      </dt>
                      <dd className="font-bold text-[var(--text-primary)] mt-0.5">
                        {quickFacts.whereToGet}
                      </dd>
                    </div>
                  </div>
                )}
              </dl>
            </section>
          )}

          {/* 10-Point Craveability Scorecard (Zero Calorie Counting) */}
          {article.review && (
            <section
              aria-label="Craveability Verdict Scorecard"
              className="rounded-2xl border-2 border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="rounded-2xl bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] px-4 py-3 text-center min-w-[84px]">
                    <span className="block text-2xl sm:text-3xl font-black leading-none">
                      {article.review.rating.toFixed(1)}
                    </span>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider opacity-80 mt-1">
                      Out of 10
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${verdictBadgeClasses(
                        article.review.verdict
                      )}`}
                    >
                      <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      {article.review.verdict}
                    </span>
                    <p className="text-xs text-[var(--text-secondary)] font-medium">
                      First-Hand BrandBite Craveability Verdict
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 text-[var(--text-primary)]">
                    <Receipt
                      className="w-3.5 h-3.5 text-[var(--accent-brand)]"
                      aria-hidden="true"
                    />
                    Price Paid: <strong>{article.review.pricePaid}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 text-[var(--text-primary)]">
                    <MapPin
                      className="w-3.5 h-3.5 text-[var(--accent-brand)]"
                      aria-hidden="true"
                    />
                    {article.review.availability}
                  </span>
                </div>
              </div>

              {(article.review.pros.length > 0 ||
                article.review.cons.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      What Hits
                    </h2>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-primary)]">
                      {article.review.pros.map((pro, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-emerald-500 font-bold">+</span>
                          <span>{pro}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-red-500 flex items-center gap-1.5">
                      <XCircle className="w-4 h-4" aria-hidden="true" />
                      What Misses
                    </h2>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-primary)]">
                      {article.review.cons.map((con, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-red-500 font-bold">–</span>
                          <span>{con}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Editorial Body */}
          <div className="space-y-5 text-base text-[var(--text-primary)] leading-relaxed">
            {article.body.map((paragraph, idx) => (
              <p key={idx}>
                {renderRichParagraph(paragraph, copiedCode, handleCopyPromo)}
              </p>
            ))}
          </div>

          {article.tags.length > 0 && (
            <footer className="pt-6 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
              <div className="tag-list">
                {article.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              <Link
                href={`/brands/${article.brandSlug}`}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--accent-brand)] hover:underline"
              >
                More {article.brand} Coverage
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </footer>
          )}
        </div>
      </article>

      <div className="flex items-center justify-between gap-4">
        <Link
          href="/reviews"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          All Original Reviews
        </Link>
        <Link
          href="/#feed"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent-brand)] hover:underline"
        >
          Browse Live Fast-Food Wire
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      {relatedArticles.length > 0 && (
        <section aria-labelledby="keep-reading-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
            <h2
              id="keep-reading-heading"
              className="text-lg sm:text-xl font-black text-[var(--text-primary)] inline-flex items-center gap-2"
            >
              <Sparkles
                className="w-4 h-4 text-[var(--accent-brand)] shrink-0"
                aria-hidden="true"
              />
              <span>Keep Reading — More BrandBite Originals</span>
            </h2>
            <Link
              href="/reviews"
              className="text-xs font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
            >
              All Originals
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedArticles.map((rel) => (
              <Link
                key={rel.slug}
                href={`/reviews/${rel.slug}`}
                className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-xs hover:border-[var(--border-strong)] hover:-translate-y-0.5 transition-all flex flex-col"
              >
                {rel.image && (
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-muted-card)]">
                    <img
                      src={rel.image}
                      alt={rel.imageAlt || rel.title}
                      width={480}
                      height={300}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                )}
                <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      {rel.verdict && typeof rel.rating === "number" ? (
                        <span
                          className={`px-1.5 py-0.5 rounded font-extrabold ${verdictBadgeClasses(
                            rel.verdict
                          )}`}
                        >
                          {rel.rating.toFixed(1)}/10 • {rel.verdict}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                          {rel.type === "Limited-Time Offer" ? "Limited Time" : rel.type}
                        </span>
                      )}
                      <span className="text-[var(--text-secondary)] font-medium">
                        {rel.publishedDateFormatted}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors leading-snug line-clamp-3">
                      {rel.title}
                    </h3>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                    <span className="font-bold text-[var(--text-secondary)] truncate">
                      {rel.brand}
                    </span>
                    <span className="font-bold text-[var(--accent-brand)] inline-flex items-center gap-0.5 shrink-0">
                      Read
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <ArticleComments articleSlug={article.slug} />

      <InlinePollsSection
        brandSlug={article.brandSlug}
        heading="Vote in This Week’s BrandBite Polls"
        subtitle="Weigh in on the latest drops and matchups — live results, no sign-in needed."
      />
    </div>
  );
}
