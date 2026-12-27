"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Flame,
  History,
  Leaf,
  ListChecks,
  MapPin,
  Receipt,
  Sparkles,
  Star,
  Tag,
  X,
  XCircle,
} from "lucide-react";
import { ARTICLES, type Article, type PromoCodeEntry } from "@/data/articles";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";
import { getArticleContentTier } from "@/lib/content-tier";
import {
  findArticleLifecycleLinks,
  pickEarlierCallbackPhrase,
  pickLaunchUpdatePhrase,
} from "@/lib/radar-lifecycle";
import { buildArticleMetaDescription } from "@/lib/seo";
import { verdictBadgeClasses } from "@/lib/verdict";
import { trackReviewRead } from "@/lib/analytics";
import { ArticleComments } from "@/components/ArticleComments";
import { BrandLogo } from "@/components/BrandLogo";
import { InlinePollsSection } from "@/components/InlinePollsSection";
import { InlineArticleEngagement } from "@/components/InlineArticleEngagement";
import { CopyableTitle } from "@/components/CopyableTitle";
import { FollowBrandButton } from "@/components/FollowBrandButton";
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
import { useCardSwipe } from "@/lib/useCardSwipe";
import { recordPromoCodeCopy } from "@/lib/telemetry";
import { matchesFollowedBrand, usePersonalization } from "@/lib/personalization";
import { extractSpottedStores } from "@/lib/store-spotted";
import { openSightingModal } from "@/lib/sightings";
import {
  detectDietaryHeadsUp,
  getTextDietaryTags,
  useDietaryPreferences,
} from "@/lib/dietary-preferences";
import { DietaryMatchBadges } from "@/components/DietaryFilterBar";

const READ_ORIGINALS_KEY = "brandbite:read-originals-v1";

export interface RelatedArticleCard {
  slug: string;
  title: string;
  subtitle?: string;
  brand: string;
  brandSlug?: string;
  crossoverBrandSlugs?: string[];
  tags?: string[];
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
  newerArticle?: RelatedArticleCard | null;
  olderArticle?: RelatedArticleCard | null;
  articlePosition?: { index: number; total: number };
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
          {renderRichParagraph(match[4], copiedCode, onCopy)}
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
  newerArticle = null,
  olderArticle = null,
  articlePosition,
}: ReviewArticleViewProps) {
  const router = useRouter();
  const [googleUser, setGoogleUser] = useState<GoogleUserSession | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [upvoteCount, setUpvoteCount] = useState(0);
  const [hasUpvoted, setHasUpvoted] = useState(false);
  const [upvoting, setUpvoting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [readSlugs, setReadSlugs] = useState<Set<string>>(() => new Set());
  const [showFloatingNext, setShowFloatingNext] = useState(false);
  const [floatingDismissed, setFloatingDismissed] = useState(false);
  const articleRef = useRef<HTMLElement | null>(null);
  const upNextRef = useRef<HTMLElement | null>(null);

  const hasNewer = Boolean(newerArticle);
  const hasOlder = Boolean(olderArticle);

  const goNewer = useCallback(() => {
    if (!newerArticle) return;
    router.push(`/reviews/${newerArticle.slug}`);
  }, [newerArticle, router]);

  const goOlder = useCallback(() => {
    if (!olderArticle) return;
    router.push(`/reviews/${olderArticle.slug}`);
  }, [olderArticle, router]);

  const goExit = useCallback(() => {
    router.push("/reviews");
  }, [router]);

  const {
    swipeHandlers,
    dragOffsetX,
    isDragging,
    swipeDirection,
    swipeProgress,
    swipeReady,
  } = useCardSwipe({
    hasPrev: hasNewer,
    hasNext: hasOlder,
    onPrev: goNewer,
    onNext: goOlder,
  });

  // Prefetch adjacent Original routes & hero images so arrow keys and swipes feel instant
  useEffect(() => {
    router.prefetch("/reviews");
    if (newerArticle) {
      router.prefetch(`/reviews/${newerArticle.slug}`);
      if (newerArticle.image) {
        const img = new window.Image();
        img.src = newerArticle.image;
      }
    }
    if (olderArticle) {
      router.prefetch(`/reviews/${olderArticle.slug}`);
      if (olderArticle.image) {
        const img = new window.Image();
        img.src = olderArticle.image;
      }
    }
  }, [newerArticle, olderArticle, router]);

  // Desktop keyboard navigation: Left = Newer, Right = Older, Escape = Exit back to Originals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      // Yield to any open modal/drawer dialog or open mobile menu
      if (
        document.querySelector('[role="dialog"], dialog[open]') ||
        document.getElementById("mobile-nav-drawer")
      ) {
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        goExit();
      } else if (e.key === "ArrowLeft" && hasNewer) {
        e.preventDefault();
        goNewer();
      } else if (e.key === "ArrowRight" && hasOlder) {
        e.preventDefault();
        goOlder();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goExit, goNewer, goOlder, hasNewer, hasOlder]);

  // Record Originals read this session so "Up Next" never sends a reader back in a loop
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(READ_ORIGINALS_KEY);
      const existing: string[] = raw ? JSON.parse(raw) : [];
      const nextSet = new Set(Array.isArray(existing) ? existing.filter((s) => typeof s === "string") : []);
      nextSet.add(article.slug);
      sessionStorage.setItem(READ_ORIGINALS_KEY, JSON.stringify([...nextSet].slice(-50)));
      setReadSlugs(nextSet);
    } catch {
      setReadSlugs(new Set([article.slug]));
    }
    setFloatingDismissed(false);
  }, [article.slug]);

  const { followedBrands } = usePersonalization();
  const { dietaryPrefs, hydrated: dietaryHydrated } = useDietaryPreferences();
  const followedSet = useMemo(() => new Set(followedBrands), [followedBrands]);

  const articleFullText = useMemo(
    () => `${article.title} ${article.subtitle} ${article.tags.join(" ")} ${article.body.join(" ")}`,
    [article]
  );
  const articleDietaryTags = useMemo(
    () => getTextDietaryTags(articleFullText),
    [articleFullText]
  );
  const dietaryHeadsUp = useMemo(
    () =>
      dietaryHydrated && dietaryPrefs.length > 0
        ? detectDietaryHeadsUp(articleFullText, dietaryPrefs)
        : null,
    [articleFullText, dietaryHydrated, dietaryPrefs]
  );

  const lifecycleLinks = useMemo(
    () => findArticleLifecycleLinks(article, ARTICLES),
    [article]
  );

  const isFollowedCandidate = useCallback(
    (item: RelatedArticleCard | null | undefined) => {
      if (!item || followedSet.size === 0) return false;
      return matchesFollowedBrand(
        {
          brandSlug: item.brandSlug,
          crossoverBrandSlugs: item.crossoverBrandSlugs,
          tags: item.tags,
        },
        followedSet
      );
    },
    [followedSet]
  );

  const candidatePool = useMemo(() => {
    const out: RelatedArticleCard[] = [];
    const seen = new Set<string>([article.slug]);
    for (const item of [...relatedArticles, olderArticle, newerArticle]) {
      if (!item || seen.has(item.slug)) continue;
      seen.add(item.slug);
      out.push(item);
    }
    if (followedSet.size === 0) return out;
    const followed = out.filter((item) => isFollowedCandidate(item));
    const others = out.filter((item) => !isFollowedCandidate(item));
    return [...followed, ...others];
  }, [article.slug, relatedArticles, olderArticle, newerArticle, followedSet, isFollowedCandidate]);

  const upNextArticle = useMemo(() => {
    if (candidatePool.length === 0) return null;
    const firstUnread = candidatePool.find((item) => !readSlugs.has(item.slug));
    return firstUnread || candidatePool[0];
  }, [candidatePool, readSlugs]);

  const midArticlePick = useMemo(() => {
    if (candidatePool.length < 2) return null;
    const remaining = candidatePool.filter((item) => item.slug !== upNextArticle?.slug);
    return remaining.find((item) => !readSlugs.has(item.slug)) || remaining[0] || null;
  }, [candidatePool, upNextArticle?.slug, readSlugs]);

  const keepReadingCards = useMemo(() => {
    const remaining = candidatePool.filter((item) => item.slug !== upNextArticle?.slug);
    const unread = remaining.filter((item) => !readSlugs.has(item.slug));
    const alreadyRead = remaining.filter((item) => readSlugs.has(item.slug));
    return [...unread, ...alreadyRead].slice(0, 6);
  }, [candidatePool, upNextArticle?.slug, readSlugs]);

  const sessionReadCount = readSlugs.size;

  // Show gentle floating "Up Next" bar once reader scrolls past ~45% of the article,
  // and hide it once the end-of-article Up Next card is visible so it never duplicates.
  useEffect(() => {
    if (!upNextArticle || floatingDismissed) {
      setShowFloatingNext(false);
      return;
    }
    let upNextInView = false;
    let rafId = 0;

    const updateVisibility = () => {
      rafId = 0;
      const el = articleRef.current;
      if (!el || upNextInView) {
        setShowFloatingNext(false);
        return;
      }
      const rect = el.getBoundingClientRect();
      const articleHeight = Math.max(rect.height, 1);
      const scrolledIntoArticle = window.innerHeight - rect.top;
      const progress = scrolledIntoArticle / articleHeight;
      setShowFloatingNext(progress >= 0.45 && rect.bottom > 120);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateVisibility);
      }
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined" && upNextRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          upNextInView = Boolean(entries[0]?.isIntersecting);
          if (upNextInView) setShowFloatingNext(false);
          else onScroll();
        },
        { threshold: 0.1 }
      );
      observer.observe(upNextRef.current);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    updateVisibility();

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
    };
  }, [upNextArticle, floatingDismissed]);

  const handleCopyPromo = (code: string) => {
    void copyPromoCode(code);
    recordPromoCodeCopy({
      brandSlug: article.brandSlug,
      promoCode: code,
      articleSlug: article.slug,
    });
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
    dietaryNote: article.quickFacts?.dietaryNote,
  };
  const hasQuickFacts = Boolean(
    !article.review &&
      (quickFacts.launchDate ||
        quickFacts.endDate ||
        quickFacts.price ||
        quickFactsPromoCodes.length > 0 ||
        quickFacts.whereToGet ||
        quickFacts.dietaryNote)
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
              name: article.author || "Matty B",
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
              name: article.title.replace(/^Review:\s*/i, ""),
              image: articleImageUrl,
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
            ...(article.review.pros.length > 0
              ? {
                  positiveNotes: {
                    "@type": "ItemList",
                    itemListElement: article.review.pros.map((pro, idx) => ({
                      "@type": "ListItem",
                      position: idx + 1,
                      name: pro,
                    })),
                  },
                }
              : {}),
            ...(article.review.cons.length > 0
              ? {
                  negativeNotes: {
                    "@type": "ItemList",
                    itemListElement: article.review.cons.map((con, idx) => ({
                      "@type": "ListItem",
                      position: idx + 1,
                      name: con,
                    })),
                  },
                }
              : {}),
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
            ...(article.brand &&
            article.brand !== "BrandBite" &&
            article.brandSlug &&
            article.brandSlug !== "industry-wire"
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
            author:
              article.author === "Matty B"
                ? {
                    "@type": "Person",
                    name: "Matty B",
                    url: "https://eatbrandbite.com/about",
                  }
                : {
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
    <div
      {...swipeHandlers}
      className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10 overflow-x-clip"
    >
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}

      {/* Live visual mobile swipe indicator pill (matches ArticleActionModal) */}
      {swipeDirection && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, 0.3 + swipeProgress * 0.7) }}
          className={`pointer-events-none fixed top-1/2 -translate-y-1/2 z-40 flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wide shadow-lg border transition-all duration-150 ${
            swipeDirection === "prev" ? "left-3" : "right-3"
          } ${
            swipeReady && (swipeDirection === "prev" ? hasNewer : hasOlder)
              ? "bg-[var(--accent-brand)] text-white border-[var(--accent-brand)] scale-105"
              : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-strong)] scale-95"
          }`}
        >
          {swipeDirection === "prev" ? (
            <>
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{hasNewer ? "Newer" : "Latest"}</span>
            </>
          ) : (
            <>
              <span>{hasOlder ? "Older" : "Oldest"}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </>
          )}
        </div>
      )}

      {/* Breadcrumb + Top Originals Pager */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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
            title="Back to all Originals (Esc)"
            className="hover:text-[var(--accent-brand)] inline-flex items-center gap-1.5"
          >
            <span>Originals</span>
            <kbd className="hidden md:inline-block rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1 py-0.25 font-mono text-[10px] font-bold text-[var(--text-secondary)] leading-tight">
              Esc
            </kbd>
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            href={
              article.brandSlug && article.brandSlug !== "industry-wire"
                ? `/brands/${article.brandSlug}`
                : "/brands"
            }
            className="hover:text-[var(--accent-brand)]"
          >
            {article.brand}
          </Link>
        </nav>

        {(newerArticle || olderArticle) && (
          <nav
            aria-label="Original article pagination"
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-xs font-bold shadow-2xs"
          >
            {newerArticle ? (
              <Link
                href={`/reviews/${newerArticle.slug}`}
                title={`Newer Original (← key): ${newerArticle.title}`}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-brand)] transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Newer</span>
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--text-secondary)] opacity-45 cursor-default"
              >
                <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Newer</span>
              </span>
            )}

            {articlePosition && (
              <Link
                href="/reviews"
                title="Browse all BrandBite Originals (Esc)"
                className="px-2 py-1 text-[11px] font-extrabold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors tabular-nums"
              >
                {articlePosition.index} / {articlePosition.total}
              </Link>
            )}

            {olderArticle ? (
              <Link
                href={`/reviews/${olderArticle.slug}`}
                title={`Older Original (→ key): ${olderArticle.title}`}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-brand)] transition-colors"
              >
                <span>Older</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--text-secondary)] opacity-45 cursor-default"
              >
                <span>Older</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </span>
            )}
          </nav>
        )}
      </div>

      <article
        ref={articleRef}
        style={
          dragOffsetX !== 0 || isDragging
            ? {
                transform: `translate3d(${dragOffsetX}px, 0, 0)`,
                transition: isDragging
                  ? "none"
                  : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
              }
            : undefined
        }
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-clip shadow-xs"
      >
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
                {(() => {
                  const tier = getArticleContentTier(article);
                  return (
                    <span
                      className={`rounded-md px-2.5 py-1 uppercase tracking-wider ${tier.pillClasses}`}
                    >
                      {tier.shortLabel}
                    </span>
                  );
                })()}
                {article.isCrossover && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-fuchsia-600 to-violet-600 px-2.5 py-1 text-white uppercase tracking-wider">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Crossover
                  </span>
                )}
                <Link
                  href={
                    article.brandSlug && article.brandSlug !== "industry-wire"
                      ? `/brands/${article.brandSlug}`
                      : "/brands"
                  }
                  className="rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-primary)] hover:opacity-85 transition-opacity"
                >
                  {article.brand}
                </Link>
                <FollowBrandButton
                  brandSlug={article.brandSlug}
                  brandName={article.brand}
                  size="xs"
                />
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
                {dietaryHydrated && (
                  <DietaryMatchBadges
                    tags={articleDietaryTags}
                    userPrefs={dietaryPrefs}
                    onlyWhenUserMatches={dietaryPrefs.length > 0}
                    maxBadges={3}
                  />
                )}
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
            {dietaryHeadsUp && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                {dietaryHeadsUp}
              </div>
            )}
          </header>

          {/* 10-Second Takeaway (Front-loaded TL;DR for scannable BrandBite Originals) */}
          {article.tldr && (
            <section
              aria-label="10-Second Takeaway"
              className="rounded-r-2xl rounded-l-md border border-[var(--border-subtle)] border-l-4 border-l-[var(--accent-brand)] bg-amber-500/[0.07] dark:bg-amber-400/[0.08] px-4 sm:px-5 py-3.5 sm:py-4 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>10-Second Takeaway</span>
              </div>
              <p className="text-sm sm:text-[15px] font-medium text-[var(--text-primary)] leading-relaxed">
                {renderRichParagraph(article.tldr, copiedCode, handleCopyPromo)}
              </p>
            </section>
          )}

          {/* Front-loaded Quick Facts (Price, Dates, Promo Code, Where to Get It, Dietary) */}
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
                        {quickFacts.launchDate && quickFacts.endDate
                          ? `Starts ${quickFacts.launchDate} • Ends ${quickFacts.endDate.replace(/^Ends\s+/i, "")}`
                          : quickFacts.launchDate
                          ? `Starts ${quickFacts.launchDate}`
                          : quickFacts.endDate?.replace(/^Ends\s+/i, "")}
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
                {quickFacts.dietaryNote && (
                  <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                    <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                        Dietary / Dairy-Free Note
                      </dt>
                      <dd className="font-bold text-[var(--text-primary)] mt-0.5">
                        {quickFacts.dietaryNote}
                      </dd>
                    </div>
                  </div>
                )}
              </dl>
            </section>
          )}

          {(() => {
            const spottedStores = extractSpottedStores(
              [
                quickFacts.whereToGet,
                article.title,
                article.subtitle,
                article.excerpt,
                ...(article.body || []),
              ]
                .filter(Boolean)
                .join(" "),
              { excludeBrandSlug: article.brandSlug, maxStores: 6 }
            );
            if (spottedStores.length === 0) return null;
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-500/30 bg-teal-500/[0.06] px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 font-extrabold text-teal-700 dark:text-teal-300 mr-1">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    Spotted at:
                  </span>
                  {spottedStores.map((store) => (
                    <span
                      key={store.id}
                      className="inline-flex items-center rounded-full border border-teal-500/35 bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-primary)]"
                    >
                      {store.label}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => openSightingModal({ brandSlug: article.brandSlug })}
                  className="text-[11px] font-extrabold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                >
                  Spotted it elsewhere? Tag a store →
                </button>
              </div>
            );
          })()}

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

          {article.type === "Brand Stunt" && (
            <div
              role="note"
              className="rounded-2xl border border-fuchsia-500/35 bg-fuchsia-500/[0.08] px-4 sm:px-5 py-3.5 text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed"
            >
              <span className="font-black text-fuchsia-700 dark:text-fuchsia-300">
                🎭 Brand Stunt Alert (Not Actually on Menus):
              </span>{" "}
              Heads up — this is a playful comedic brand gag, not a real permanent menu item you can walk into a drive-thru and order. We&apos;re playing along because it&apos;s genuinely funny.
            </div>
          )}

          {/* Structured Scannable Sections (Try/Skip Verdicts & Bulleted Breakdowns) */}
          {Array.isArray(article.sections) && article.sections.length > 0 && (
            <div className="space-y-6">
              {article.sections.map((section, sIdx) => {
                const isTrySkip =
                  section.style === "try-skip" &&
                  ((section.tryItems && section.tryItems.length > 0) ||
                    (section.skipItems && section.skipItems.length > 0));
                return (
                  <React.Fragment key={sIdx}>
                    <section className="space-y-3">
                      <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                        {section.heading}
                      </h2>
                      {isTrySkip ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {section.tryItems && section.tryItems.length > 0 && (
                            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 space-y-2.5">
                              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                Worth Buying
                              </h3>
                              <ul className="space-y-2 text-sm text-[var(--text-primary)] leading-relaxed">
                                {section.tryItems.map((item, i) => (
                                  <li key={i} className="flex items-start gap-2">
                                    <span className="text-emerald-600 dark:text-emerald-400 font-black mt-0.5">+</span>
                                    <span>{renderRichParagraph(item, copiedCode, handleCopyPromo)}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {section.skipItems && section.skipItems.length > 0 && (
                            <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.06] p-4 space-y-2.5">
                              <h3 className="text-xs font-extrabold uppercase tracking-wider text-red-700 dark:text-red-400 flex items-center gap-1.5">
                                <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                                Easy Skips
                              </h3>
                              <ul className="space-y-2 text-sm text-[var(--text-primary)] leading-relaxed">
                                {section.skipItems.map((item, i) => (
                                  <li key={i} className="flex items-start gap-2">
                                    <span className="text-red-600 dark:text-red-400 font-black mt-0.5">–</span>
                                    <span>{renderRichParagraph(item, copiedCode, handleCopyPromo)}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ) : (
                        <ul className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 text-sm sm:text-[15px] text-[var(--text-primary)] leading-relaxed">
                          {(section.items || []).map((item, i) => (
                            <li key={i} className="flex items-start gap-2.5">
                              <span
                                aria-hidden="true"
                                className="mt-2 h-1.5 w-1.5 rounded-full bg-[var(--accent-brand)] shrink-0"
                              />
                              <span>{renderRichParagraph(item, copiedCode, handleCopyPromo)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                    {sIdx === 0 && <InlineArticleEngagement article={article} />}
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Automatic Coming Soon <-> Launched Bidirectional Callback Banner */}
          {lifecycleLinks.newerLaunch && (() => {
            const copy = pickLaunchUpdatePhrase(article.slug, lifecycleLinks.newerLaunch.monthLabel);
            return (
              <div className="rounded-2xl border border-emerald-600/30 bg-emerald-600/[0.08] px-4 py-3 text-sm text-[var(--text-primary)] flex items-start gap-2.5">
                <CheckCircle2
                  className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="leading-snug">
                  <strong className="font-extrabold text-emerald-700 dark:text-emerald-300">
                    {copy.eyebrow}:
                  </strong>{" "}
                  {copy.lead}{" "}
                  {lifecycleLinks.newerLaunch.record.isExternal ? (
                    <a
                      href={lifecycleLinks.newerLaunch.record.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[var(--accent-brand)] underline underline-offset-4 hover:opacity-80"
                    >
                      {lifecycleLinks.newerLaunch.record.title}
                      <ExternalLink className="inline-block w-3 h-3 ml-1 -mt-0.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <Link
                      href={lifecycleLinks.newerLaunch.record.href}
                      className="font-bold text-[var(--accent-brand)] underline underline-offset-4 hover:opacity-80"
                    >
                      {lifecycleLinks.newerLaunch.record.title} →
                    </Link>
                  )}
                </p>
              </div>
            );
          })()}

          {lifecycleLinks.earlierReport && (() => {
            const copy = pickEarlierCallbackPhrase(article.slug, lifecycleLinks.earlierReport.monthLabel);
            return (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-4 py-3 text-sm text-[var(--text-secondary)] flex items-start gap-2.5">
                <History
                  className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="leading-snug">
                  <strong className="font-extrabold text-[var(--text-primary)]">
                    {copy.eyebrow}:
                  </strong>{" "}
                  {copy.lead}{" "}
                  {lifecycleLinks.earlierReport.record.isExternal ? (
                    <a
                      href={lifecycleLinks.earlierReport.record.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[var(--accent-brand)] underline underline-offset-4 hover:opacity-80"
                    >
                      {lifecycleLinks.earlierReport.record.title}
                      <ExternalLink className="inline-block w-3 h-3 ml-1 -mt-0.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <Link
                      href={lifecycleLinks.earlierReport.record.href}
                      className="font-bold text-[var(--accent-brand)] underline underline-offset-4 hover:opacity-80"
                    >
                      {lifecycleLinks.earlierReport.record.title} →
                    </Link>
                  )}
                </p>
              </div>
            );
          })()}

          {/* Editorial Body (with tasteful mid-article Original callout on longer pieces) */}
          <div className="space-y-5 text-base text-[var(--text-primary)] leading-relaxed">
            {article.body.map((paragraph, idx) => (
              <React.Fragment key={idx}>
                <p>
                  {renderRichParagraph(paragraph, copiedCode, handleCopyPromo)}
                </p>
                {idx === 0 && article.gallery && article.gallery.length > 0 && (
                  <div
                    className={`my-6 grid gap-3 ${
                      article.gallery.length === 2
                        ? "grid-cols-1 sm:grid-cols-2"
                        : "grid-cols-1 sm:grid-cols-3"
                    }`}
                  >
                    {article.gallery.map((photo, pIdx) => (
                      <figure
                        key={pIdx}
                        className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]"
                      >
                        <img
                          src={photo.src}
                          alt={photo.alt}
                          loading="lazy"
                          decoding="async"
                          className="w-full aspect-square object-cover"
                        />
                        {photo.caption && (
                          <figcaption className="px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] leading-snug">
                            {photo.caption}
                          </figcaption>
                        )}
                      </figure>
                    ))}
                  </div>
                )}
                {idx === 0 && !(Array.isArray(article.sections) && article.sections.length > 0) && (
                  <InlineArticleEngagement article={article} />
                )}
                {idx === 1 && article.body.length >= 4 && midArticlePick && (
                  <aside aria-label="Recommended Original" className="my-6">
                    <Link
                      href={`/reviews/${midArticlePick.slug}`}
                      className="group flex items-center gap-3.5 rounded-xl border border-[var(--border-subtle)] border-l-4 border-l-[var(--accent-brand)] bg-[var(--bg-muted-card)] p-3 sm:p-3.5 hover:border-[var(--border-strong)] hover:border-l-[var(--accent-brand)] transition-colors"
                    >
                      {midArticlePick.image && (
                        <img
                          src={midArticlePick.image}
                          alt={midArticlePick.imageAlt || midArticlePick.title}
                          width={160}
                          height={112}
                          loading="lazy"
                          decoding="async"
                          className="w-20 h-14 sm:w-24 sm:h-16 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                          <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Also on BrandBite</span>
                          <span className="text-[var(--text-secondary)] font-semibold normal-case tracking-normal truncate">
                            · {midArticlePick.brand}
                          </span>
                        </div>
                        <p className="text-sm font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors leading-snug line-clamp-2">
                          {midArticlePick.title}
                        </p>
                      </div>
                      <span className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-extrabold text-[var(--accent-brand)] group-hover:bg-[var(--accent-brand)] group-hover:text-white group-hover:border-[var(--accent-brand)] transition-colors shrink-0">
                        Read
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </aside>
                )}
              </React.Fragment>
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
                href={
                  article.brandSlug && article.brandSlug !== "industry-wire"
                    ? `/brands/${article.brandSlug}`
                    : "/brands"
                }
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--accent-brand)] hover:underline"
              >
                {article.brandSlug && article.brandSlug !== "industry-wire"
                  ? `More ${article.brand} Coverage`
                  : "Browse All Tracked Brands"}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </footer>
          )}
        </div>
      </article>

      {/* Clean End-of-Article Bridge: Matched Menu Tracker OR Calm Explore Bar */}
      {(() => {
        const candidateSlugs = [
          article.brandSlug,
          ...(article.crossoverBrandSlugs || []),
          ...(article.tags || []),
        ].filter(Boolean);
        const matchedCatalog = candidateSlugs
          .map((s) => BRAND_CATALOGS[s.toLowerCase()])
          .find(Boolean);
        const totalTrackers = Object.keys(BRAND_CATALOGS).length;

        if (matchedCatalog) {
          const hasOat = matchedCatalog.items.some((i) => i.oatMilk);
          return (
            <section
              aria-label={`${matchedCatalog.brandName} Interactive Menu Tracker`}
              className="rounded-2xl border border-[var(--accent-brand)]/35 bg-[var(--bg-surface)] p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                {matchedCatalog.heroImage ? (
                  <div className="relative w-20 h-20 sm:w-24 sm:h-20 rounded-xl overflow-hidden bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] shrink-0">
                    <img
                      src={matchedCatalog.heroImage}
                      alt={matchedCatalog.heroImageAlt || `${matchedCatalog.brandName} menu tracker`}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-1 left-1 rounded-md bg-white/95 dark:bg-zinc-900/95 p-0.5 shadow-xs">
                      <BrandLogo
                        slug={matchedCatalog.brandSlug}
                        name={matchedCatalog.brandName}
                        size="xs"
                      />
                    </div>
                  </div>
                ) : (
                  <BrandLogo
                    slug={matchedCatalog.brandSlug}
                    name={matchedCatalog.brandName}
                    size="md"
                  />
                )}
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] flex items-center gap-1">
                    <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                    Interactive Menu Tracker
                  </p>
                  <p className="text-sm sm:text-base font-black text-[var(--text-primary)] leading-snug">
                    Rate &amp; watch all {matchedCatalog.items.length}{" "}
                    {matchedCatalog.brandName} items
                    {hasOat ? " (incl. oat-milk picks)" : ""}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Log 1–5★ tastings, save upcoming drops for alerts, and build your Taste Profile.
                  </p>
                </div>
              </div>
              <Link
                href={`/brands/${matchedCatalog.brandSlug}#menu-tracker`}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2.5 text-xs font-extrabold text-white transition-colors shrink-0 whitespace-nowrap"
              >
                Open {matchedCatalog.brandName} Tracker
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </section>
          );
        }

        return (
          <section
            aria-label="Explore more on BrandBite"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-2.5"
          >
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              Keep Exploring BrandBite:
            </span>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
              <Link
                href="/trackers"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--accent-brand)]/35 bg-[var(--accent-brand)]/8 hover:bg-[var(--accent-brand)]/15 px-3 py-1.5 text-[var(--accent-brand)] transition-colors"
              >
                <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                Menu Trackers ({totalTrackers})
              </Link>
              <Link
                href="/deals"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-3 py-1.5 text-[var(--text-primary)] transition-colors"
              >
                <Tag className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
                Deals
              </Link>
              <Link
                href="/specials"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-3 py-1.5 text-[var(--text-primary)] transition-colors"
              >
                <Flame className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                Specials
              </Link>
              <Link
                href="/taste"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-3 py-1.5 text-[var(--text-primary)] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                Taste Profile
              </Link>
            </div>
          </section>
        );
      })()}

      {/* Immediate End-of-Article "Up Next" Hero Card + Chronological Prev/Next */}
      {(upNextArticle || newerArticle || olderArticle) && (
        <section
          ref={upNextRef}
          aria-labelledby="up-next-heading"
          className="space-y-4"
        >
          {upNextArticle && (
            <Link
              href={`/reviews/${upNextArticle.slug}`}
              className="group block rounded-2xl border-2 border-[var(--accent-brand)]/35 hover:border-[var(--accent-brand)] bg-[var(--bg-surface)] overflow-hidden shadow-xs hover:shadow-md transition-all"
            >
              <div className="grid grid-cols-1 sm:grid-cols-[240px_1fr] items-stretch">
                {upNextArticle.image && (
                  <div className="aspect-[16/9] sm:aspect-auto w-full h-full overflow-hidden border-b sm:border-b-0 sm:border-r border-[var(--border-subtle)] bg-[var(--bg-muted-card)]">
                    <img
                      src={upNextArticle.image}
                      alt={upNextArticle.imageAlt || upNextArticle.title}
                      width={480}
                      height={320}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                )}
                <div className="p-5 sm:p-6 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-brand)] px-2 py-0.5 text-white">
                          <Sparkles className="w-3 h-3" aria-hidden="true" />
                          Up Next
                        </span>
                        {isFollowedCandidate(upNextArticle) && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-brand)]/12 border border-[var(--accent-brand)]/35 px-2 py-0.5 text-[var(--accent-brand)]">
                            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                            For You
                          </span>
                        )}
                        <span className="text-[var(--text-secondary)]">
                          {upNextArticle.brand} · {upNextArticle.publishedDateFormatted}
                        </span>
                      </div>
                      {sessionReadCount >= 2 && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          🔥 {sessionReadCount} Originals read
                        </span>
                      )}
                    </div>
                    <h2
                      id="up-next-heading"
                      className="text-lg sm:text-xl font-black text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors leading-snug"
                    >
                      {upNextArticle.title}
                    </h2>
                    {upNextArticle.subtitle && (
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                        {upNextArticle.subtitle}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {upNextArticle.type === "Limited-Time Offer"
                        ? "Limited-Time Drop"
                        : `BrandBite Original ${upNextArticle.type}`}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] px-3.5 py-2 text-xs font-extrabold text-white group-hover:bg-[var(--accent-brand-hover)] transition-colors shadow-2xs shrink-0">
                      Read Next
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          )}

          {/* Chronological Previous / Next Strip */}
          {(newerArticle || olderArticle) && (
            <nav
              aria-label="Previous and next Original articles"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {newerArticle ? (
                <Link
                  href={`/reviews/${newerArticle.slug}`}
                  className="group flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 hover:border-[var(--accent-brand)] transition-colors"
                >
                  {newerArticle.image && (
                    <img
                      src={newerArticle.image}
                      alt={newerArticle.imageAlt || newerArticle.title}
                      width={112}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="w-14 h-12 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] group-hover:text-[var(--accent-brand)] transition-colors">
                      <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                      Newer Original
                    </span>
                    <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug">
                      {newerArticle.title}
                    </p>
                  </div>
                </Link>
              ) : (
                <Link
                  href="/reviews"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-3.5 hover:border-[var(--accent-brand)] transition-colors"
                >
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                      You’re on the Latest Original
                    </span>
                    <p className="mt-0.5 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                      Browse all {articlePosition?.total || ""} BrandBite Originals
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
                </Link>
              )}

              {olderArticle ? (
                <Link
                  href={`/reviews/${olderArticle.slug}`}
                  className="group flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 hover:border-[var(--accent-brand)] transition-colors sm:text-right sm:flex-row-reverse"
                >
                  {olderArticle.image && (
                    <img
                      src={olderArticle.image}
                      alt={olderArticle.imageAlt || olderArticle.title}
                      width={112}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="w-14 h-12 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] group-hover:text-[var(--accent-brand)] transition-colors">
                      Older Original
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </span>
                    <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors line-clamp-2 leading-snug">
                      {olderArticle.title}
                    </p>
                  </div>
                </Link>
              ) : (
                <Link
                  href="/#feed"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-3.5 hover:border-[var(--accent-brand)] transition-colors"
                >
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                      Want Even More Drops?
                    </span>
                    <p className="mt-0.5 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                      Explore the Live Fast-Food &amp; Snack Feed
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
                </Link>
              )}
            </nav>
          )}
        </section>
      )}

      {keepReadingCards.length > 0 && (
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
            <div className="flex items-center gap-3 text-xs font-bold">
              <Link
                href="/reviews"
                className="text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
              >
                All {articlePosition?.total || ""} Originals
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/#feed"
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
              >
                Live Feed
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {keepReadingCards.map((rel) => {
              const alreadyRead = readSlugs.has(rel.slug);
              return (
                <Link
                  key={rel.slug}
                  href={`/reviews/${rel.slug}`}
                  className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-xs hover:border-[var(--border-strong)] hover:-translate-y-0.5 transition-all flex flex-col"
                >
                  {rel.image && (
                    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-muted-card)]">
                      <img
                        src={rel.image}
                        alt={rel.imageAlt || rel.title}
                        width={480}
                        height={300}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                      {alreadyRead && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          Read
                        </span>
                      )}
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
                        {alreadyRead ? "Read Again" : "Read"}
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <ArticleComments articleSlug={article.slug} />

      <InlinePollsSection
        brandSlug={article.brandSlug}
        heading="Vote in This Week’s BrandBite Polls"
        subtitle="Weigh in on the latest drops and matchups — live results, no sign-in needed."
      />

      {/* Gentle Floating "Up Next" Pill (appears mid-read, auto-hides once Up Next card enters view) */}
      {upNextArticle && showFloatingNext && !floatingDismissed && (
        <div
          role="region"
          aria-label="Up Next article suggestion"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-1.5rem)] max-w-xl"
        >
          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 pl-2.5 shadow-lg">
            <Link
              href={`/reviews/${upNextArticle.slug}`}
              className="group flex items-center gap-2.5 min-w-0 flex-1"
            >
              {upNextArticle.image && (
                <img
                  src={upNextArticle.image}
                  alt={upNextArticle.imageAlt || upNextArticle.title}
                  width={96}
                  height={64}
                  decoding="async"
                  className="w-12 h-10 rounded-lg object-cover shrink-0 border border-[var(--border-subtle)]"
                />
              )}
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                  Up Next · {upNextArticle.brand}
                </span>
                <span className="block text-xs sm:text-sm font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] transition-colors truncate">
                  {upNextArticle.title}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-brand)] px-3 py-1.5 text-xs font-extrabold text-white group-hover:bg-[var(--accent-brand-hover)] transition-colors shrink-0">
                Read
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setFloatingDismissed(true)}
              aria-label="Dismiss Up Next bar"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
