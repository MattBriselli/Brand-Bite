"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  ArrowUp,
  ExternalLink,
  ArrowRight,
  Link2,
  Loader2,
  Sparkles,
  Tag,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { FollowBrandButton } from "@/components/FollowBrandButton";
import { ArticleComments } from "@/components/ArticleComments";
import { FlavorStarRater } from "@/components/FlavorStarRater";
import { showCopyToast } from "@/components/CopyToastHost";
import { GoogleUserSession } from "@/lib/google-auth";
import { recordCardView } from "@/lib/trending";
import { recordPromoCodeCopy, recordShareClick } from "@/lib/telemetry";
import { fetchArticleSubtitle, toDiscussionSlug } from "@/lib/upvotes";
import { useCardSwipe } from "@/lib/useCardSwipe";
import { isTopmostDialog, lockBodyScroll } from "@/lib/modal-layer";

function renderModalRichParagraph(text: string): React.ReactNode[] {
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
      parts.push(
        <code
          key={`code-${keyIdx++}`}
          className="mx-0.5 inline-block rounded-md border border-[var(--accent-brand)]/40 bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs sm:text-sm font-extrabold tracking-wide text-[var(--accent-brand)]"
        >
          {match[3]}
        </code>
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

function extractModalPromoCodes(paragraphs: string[], dealCode?: string): string[] {
  const codes = new Set<string>();
  if (dealCode) codes.add(dealCode);
  const regex = /`([A-Z0-9][A-Z0-9_-]{2,20})`/g;
  for (const p of paragraphs) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(p)) !== null) {
      codes.add(m[1]);
    }
  }
  return Array.from(codes);
}

export interface ArticleModalItem {
  id: string;
  title: string;
  href: string;
  isExternal: boolean;
  type: string;
  brand: string;
  brandSlug: string;
  category: string;
  publishedAt: string;
  publishedFormatted: string;
  recencyLabel: string;
  image: string | null;
  imageAlt: string;
  excerpt: string;
  sourceName: string;
  sourceBadgeColor: string;
  editorialSlug?: string;
  editorialSubtitle?: string;
  editorialAuthor?: string;
  editorialBody?: string[];
  dealCode?: string;
  isCrossover?: boolean;
  crossoverBrands?: string[];
  crossoverBrandSlugs?: string[];
}

interface ArticleActionModalProps {
  item: ArticleModalItem | null;
  onClose: () => void;
  user: GoogleUserSession | null;
  upvoteCount: number;
  hasUpvoted: boolean;
  upvoting: boolean;
  onToggleUpvote: (itemId: string) => void;
  onOutboundRead: (item: ArticleModalItem) => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  positionLabel?: string;
  preloadImages?: (string | null | undefined)[];
}

export function ArticleActionModal({
  item,
  onClose,
  user,
  upvoteCount,
  hasUpvoted,
  upvoting,
  onToggleUpvote,
  onOutboundRead,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  positionLabel,
  preloadImages,
}: ArticleActionModalProps) {
  const [renderedItem, setRenderedItem] = useState<ArticleModalItem | null>(item);
  const [isVisible, setIsVisible] = useState(false);
  const [liveSubtitle, setLiveSubtitle] = useState<string | null>(null);
  const [loadingSubtitle, setLoadingSubtitle] = useState(false);
  const [authHint, setAuthHint] = useState(false);
  const [failedImageId, setFailedImageId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const {
    swipeHandlers,
    dragOffsetX,
    dragOffsetY,
    isDragging,
    swipeDirection,
    swipeProgress,
    swipeReady,
    isPullingToDismiss,
    dismissProgress,
    dismissReady,
  } = useCardSwipe({
    hasPrev,
    hasNext,
    onPrev,
    onNext,
    onDismiss: onClose,
    scrollRef,
  });

  // Smoothly mount/animate in and animate out before unmounting
  useEffect(() => {
    if (item) {
      setRenderedItem(item);
      const raf = requestAnimationFrame(() => setIsVisible(true));
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
      }
      return () => cancelAnimationFrame(raf);
    }
    setIsVisible(false);
    const timer = window.setTimeout(() => setRenderedItem(null), 200);
    return () => window.clearTimeout(timer);
  }, [item]);

  // Track card views by user, card, and brand whenever a card opens or is swiped to
  useEffect(() => {
    if (!item?.id) return;
    recordCardView({
      itemId: item.id,
      cardTitle: item.title,
      brandSlug: item.brandSlug,
      brandName: item.brand,
      cardType: item.type,
      idToken: user?.idToken,
    });
  }, [item?.id, item?.title, item?.brandSlug, item?.brand, item?.type, user?.idToken]);

  // Close on Escape, navigate Prev/Next on Left/Right arrow keys, and lock body scroll while open
  useEffect(() => {
    if (!item) return;
    const releaseScrollLock = lockBodyScroll();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      // Yield to any higher-layer dialog (e.g. Sign-In modal or My BrandBite drawer)
      if (!isTopmostDialog(modalRootRef.current)) {
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" && hasPrev && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && hasNext && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item, onClose, hasPrev, hasNext, onPrev, onNext]);

  // Preload adjacent Prev/Next card photos so stepping through cards feels instant
  useEffect(() => {
    if (!item || !preloadImages || preloadImages.length === 0) return;
    for (const src of preloadImages) {
      if (typeof src === "string" && (src.startsWith("http") || src.startsWith("/"))) {
        const img = new window.Image();
        img.src = src;
      }
    }
  }, [item, preloadImages]);

  // Clear auth hint once user signs in
  useEffect(() => {
    if (user) setAuthHint(false);
  }, [user]);

  // Fetch real subtitle/meta description for external wire articles
  useEffect(() => {
    if (!item) return;
    setLiveSubtitle(null);
    setAuthHint(false);

    if (
      !item.isExternal ||
      !item.href.startsWith("https://") ||
      item.href.startsWith("https://news.google.com/")
    ) {
      setLoadingSubtitle(false);
      return;
    }

    let active = true;
    setLoadingSubtitle(true);
    fetchArticleSubtitle(item.href)
      .then((subtitle) => {
        if (active && subtitle) {
          setLiveSubtitle(subtitle);
        }
      })
      .finally(() => {
        if (active) setLoadingSubtitle(false);
      });

    return () => {
      active = false;
    };
  }, [item]);

  if (!renderedItem) return null;
  const activeItem = renderedItem;
  const imgFailed = failedImageId === activeItem.id;

  const discussionSlug = activeItem.editorialSlug || toDiscussionSlug(activeItem.id);
  const displayedSubtitle = liveSubtitle || activeItem.excerpt;
  const hasFullEditorialBody =
    !activeItem.isExternal &&
    Array.isArray(activeItem.editorialBody) &&
    activeItem.editorialBody.length > 0;
  const modalPromoCodes = hasFullEditorialBody
    ? extractModalPromoCodes(activeItem.editorialBody || [], activeItem.dealCode)
    : [];

  const handleCopyPromoCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Ignore clipboard errors
    }
    recordPromoCodeCopy({
      brandSlug: activeItem.brandSlug,
      promoCode: code,
      articleSlug: activeItem.editorialSlug || "",
    });
    setCopiedCode(code);
    showCopyToast(`Promo code ${code} copied!`);
    window.setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 1800);
  };

  const handleUpvoteClick = () => {
    setAuthHint(false);
    onToggleUpvote(activeItem.id);
  };

  const handleCopyLink = async () => {
    const shareUrl = activeItem.isExternal
      ? activeItem.href
      : `${window.location.origin}${activeItem.href}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Ignore clipboard errors
    }
    recordShareClick({
      path: activeItem.isExternal ? window.location.pathname : activeItem.href,
      channel: "copy_link",
    });
    showCopyToast("Article link copied!");
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={modalRootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="article-modal-title"
      className={`fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-6 transition-opacity duration-200 ease-out ${
        isVisible ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Live visual swipe indicator pill (left edge for Prev, right edge for Next) */}
      {swipeDirection && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, 0.3 + swipeProgress * 0.7) }}
          className={`pointer-events-none fixed top-1/2 -translate-y-1/2 z-[70] flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wide shadow-lg border transition-all duration-150 ${
            swipeDirection === "prev" ? "left-3" : "right-3"
          } ${
            swipeReady && (swipeDirection === "prev" ? hasPrev : hasNext)
              ? "bg-[var(--accent-brand)] text-white border-[var(--accent-brand)] scale-105"
              : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-strong)] scale-95"
          }`}
        >
          {swipeDirection === "prev" ? (
            <>
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{hasPrev ? "Prev" : "First"}</span>
            </>
          ) : (
            <>
              <span>{hasNext ? "Next" : "Last"}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </>
          )}
        </div>
      )}

      {/* Live visual pull-down-to-dismiss pill toast */}
      {isPullingToDismiss && (
        <div
          aria-hidden="true"
          style={{ opacity: Math.min(1, 0.3 + dismissProgress * 0.7) }}
          className={`pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wide shadow-lg border transition-all duration-150 ${
            dismissReady
              ? "bg-[var(--accent-brand)] text-white border-[var(--accent-brand)] scale-105"
              : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-strong)] scale-95"
          }`}
        >
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          <span>Close</span>
        </div>
      )}

      <div
        className="w-full flex items-end sm:items-center justify-center md:gap-4 lg:gap-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {/* Desktop Left Floating Prev Button (generous 80x176px hit zone so near-misses never dismiss) */}
        {(onPrev || onNext) && (
          <button
            type="button"
            onClick={onPrev}
            disabled={!hasPrev}
            aria-label="Previous card"
            title="Previous card (←)"
            className={`group hidden md:flex items-center justify-center w-20 h-44 -mx-3 shrink-0 rounded-2xl focus:outline-none transition-all duration-200 ${
              hasPrev
                ? "cursor-pointer"
                : "opacity-25 cursor-default pointer-events-none"
            } ${isVisible ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-2"}`}
          >
            <span
              className={`flex items-center justify-center w-12 h-12 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl transition-all duration-150 ${
                hasPrev
                  ? "text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] group-hover:border-[var(--accent-brand)]/60 group-hover:scale-110 group-active:scale-95"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <ChevronLeft className="w-6 h-6" aria-hidden="true" />
            </span>
          </button>
        )}

      <div
        {...swipeHandlers}
        style={
          dragOffsetX !== 0
            ? {
                transform: `translateX(${dragOffsetX}px) rotate(${(dragOffsetX * 0.018).toFixed(2)}deg)`,
                opacity: Math.max(0.88, 1 - swipeProgress * 0.11),
              }
            : dragOffsetY > 0
            ? {
                transform: `translateY(${dragOffsetY}px) scale(${(1 - dismissProgress * 0.03).toFixed(3)})`,
                opacity: Math.max(0.82, 1 - dismissProgress * 0.16),
              }
            : undefined
        }
        className={`relative flex flex-col w-full ${
          hasFullEditorialBody
            ? "sm:max-w-2xl max-h-[90dvh] sm:max-h-[88dvh]"
            : "sm:max-w-xl max-h-[88dvh] sm:max-h-[84dvh]"
        } overflow-hidden rounded-t-3xl sm:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_24px_70px_-15px_rgba(0,0,0,0.45)] ${
          isDragging ? "transition-none" : "transition-all duration-200 ease-out"
        } ${
          isVisible
            ? "opacity-100 scale-100 translate-y-0"
            : "opacity-0 scale-95 translate-y-3"
        }`}
      >
        {/* Fixed modal header + mobile bottom-sheet grab handle */}
        <div className="shrink-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
          </div>
          <div className="flex items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-6 pt-2 pb-3 sm:py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo slug={activeItem.brandSlug} name={activeItem.brand} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm sm:text-xs font-extrabold text-[var(--text-primary)] truncate">
                  {activeItem.brand}
                </span>
                <FollowBrandButton
                  brandSlug={activeItem.brandSlug}
                  brandName={activeItem.brand}
                  size="xs"
                />
                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                  {activeItem.type}
                </span>
                {activeItem.isCrossover && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider text-[10px] bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white shadow-xs">
                    <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                    Crossover
                  </span>
                )}
                <span
                  className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                  style={{ backgroundColor: activeItem.sourceBadgeColor }}
                >
                  {activeItem.sourceName}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {activeItem.recencyLabel} • {activeItem.publishedFormatted}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(onPrev || onNext) && (
              <>
                <div className="inline-flex md:hidden items-center h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-0.5">
                  <button
                    type="button"
                    onClick={onPrev}
                    disabled={!hasPrev}
                    aria-label="Previous card"
                    title="Previous card (←)"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  {positionLabel && (
                    <span className="px-1 text-[11px] font-bold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                      {positionLabel}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={onNext}
                    disabled={!hasNext}
                    aria-label="Next card"
                    title="Next card (→)"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                {positionLabel && (
                  <span className="hidden md:inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                    {positionLabel}
                  </span>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close article preview"
              className="inline-flex items-center justify-center w-9 h-9 sm:w-auto sm:h-auto sm:p-2 shrink-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y no-scrollbar sm:[scrollbar-width:thin] p-4 sm:p-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] space-y-4 sm:space-y-5"
        >
          {activeItem.image && !imgFailed && (
            <div className="w-full max-h-64 sm:max-h-[300px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
              <img
                key={activeItem.id}
                src={activeItem.image}
                alt={activeItem.imageAlt}
                onError={() => setFailedImageId(activeItem.id)}
                className="w-full h-full max-h-64 sm:max-h-[300px] object-cover"
              />
            </div>
          )}

          <div className="space-y-2.5">
            {/* Mobile-only clean metadata badge row (keeps top sheet header crisp & compact) */}
            <div className="flex sm:hidden items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-md font-bold uppercase tracking-wider text-[10px] bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                {activeItem.type}
              </span>
              {activeItem.isCrossover && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider text-[10px] bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white shadow-xs">
                  <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                  Crossover
                </span>
              )}
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-bold text-white"
                style={{ backgroundColor: activeItem.sourceBadgeColor }}
              >
                {activeItem.sourceName}
              </span>
            </div>
            {activeItem.isCrossover && (
              <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 py-1 text-xs font-extrabold text-fuchsia-700 dark:text-fuchsia-300">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Brand Crossover</span>
                {activeItem.crossoverBrands && activeItem.crossoverBrands.length >= 2 && (
                  <span className="inline-flex flex-wrap items-center gap-1 font-bold text-[var(--text-primary)]">
                    <span>•</span>
                    {activeItem.crossoverBrands.map((brandName, idx) => {
                      const slug = activeItem.crossoverBrandSlugs?.[idx];
                      return (
                        <React.Fragment key={`${brandName}-${idx}`}>
                          {idx > 0 && <span className="text-fuchsia-600 dark:text-fuchsia-400">×</span>}
                          {slug ? (
                            <Link
                              href={`/brands/${slug}`}
                              onClick={() => {
                                if (
                                  typeof window !== "undefined" &&
                                  window.location.pathname === `/brands/${slug}`
                                ) {
                                  onClose();
                                }
                              }}
                              className="hover:text-[var(--accent-brand)] underline decoration-fuchsia-500/40 underline-offset-2 transition-colors"
                            >
                              {brandName}
                            </Link>
                          ) : (
                            <span>{brandName}</span>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </span>
                )}
              </div>
            )}
            <h2
              id="article-modal-title"
              className="text-xl sm:text-2xl font-black text-[var(--text-primary)] leading-snug"
            >
              {activeItem.title}
            </h2>

            {hasFullEditorialBody ? (
              <div className="space-y-4 pt-1">
                {activeItem.editorialSubtitle &&
                  activeItem.editorialSubtitle !== activeItem.title && (
                    <p className="text-sm sm:text-base font-medium text-[var(--text-secondary)] leading-relaxed">
                      {activeItem.editorialSubtitle}
                    </p>
                  )}

                {modalPromoCodes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-[var(--accent-brand)]/60 bg-[var(--bg-muted-card)] px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1 font-extrabold text-[var(--accent-brand)]">
                      <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {modalPromoCodes.length === 1 ? "Promo Code:" : "Promo Codes:"}
                    </span>
                    {modalPromoCodes.map((code) => {
                      const isCopied = copiedCode === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => handleCopyPromoCode(code)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-brand)]/40 bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs font-extrabold tracking-wide text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                        >
                          <span>{code}</span>
                          {isCopied ? (
                            <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-70" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-3.5 text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed">
                  {(activeItem.editorialBody || []).map((para, idx) => (
                    <p key={idx}>{renderModalRichParagraph(para)}</p>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3.5 sm:p-4 space-y-1.5">
                {loadingSubtitle && !displayedSubtitle ? (
                  <p className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-brand)]" aria-hidden="true" />
                    Loading article summary...
                  </p>
                ) : null}
                {displayedSubtitle && (
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {displayedSubtitle}
                  </p>
                )}
                {liveSubtitle && (
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]/80 inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                    Summary from {activeItem.sourceName}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Action Bar: Full-width primary CTA + balanced 2-up secondary buttons on mobile; single row on desktop */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {activeItem.isExternal ? (
                <a
                  href={activeItem.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onOutboundRead(activeItem)}
                  className="order-1 sm:order-2 w-full sm:w-auto inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] hover:opacity-90 px-4 text-xs sm:text-sm font-bold transition-opacity"
                >
                  Read at {activeItem.sourceName}
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              ) : (
                <Link
                  href={activeItem.href}
                  className="order-1 sm:order-2 w-full sm:w-auto inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] hover:opacity-90 px-4 text-xs sm:text-sm font-bold transition-opacity"
                >
                  {hasFullEditorialBody
                    ? "Open Standalone Page"
                    : "Read Full BrandBite Article"}
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}

              <button
                type="button"
                disabled={upvoting}
                aria-pressed={hasUpvoted}
                onClick={handleUpvoteClick}
                className={`order-2 sm:order-1 flex-1 sm:flex-none inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-60 ${
                  hasUpvoted
                    ? "bg-[var(--accent-brand)] text-white shadow-xs"
                    : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                }`}
              >
                <ArrowUp className="w-4 h-4" aria-hidden="true" />
                <span>{hasUpvoted ? "Upvoted" : "Upvote"}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                    hasUpvoted
                      ? "bg-white/20 text-white"
                      : "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                  }`}
                >
                  {upvoteCount}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="order-3 flex-1 sm:flex-none inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] px-3.5 text-xs sm:text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                Copy Link
              </button>
            </div>

            {authHint && !user && (
              <p className="text-xs font-semibold text-[var(--accent-brand)]">
                Sign in with Google below to upvote or comment on this article.
              </p>
            )}
          </div>

          {/* Personal 1–5 Star Tasting Score (powers Tasting Log & recommendations) */}
          <FlavorStarRater
            itemId={activeItem.id}
            flavorKey="overall"
            label={activeItem.title}
            brand={activeItem.brand}
            brandSlug={activeItem.brandSlug}
            category={activeItem.category}
          />

          {/* Embedded Google-Verified Discussion */}
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <ArticleComments articleSlug={discussionSlug} compact />
          </div>
        </div>

        {/* Soft bottom scroll fade anchored cleanly to the card shell */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[var(--bg-surface)] via-[var(--bg-surface)]/75 to-transparent"
        />
      </div>

        {/* Desktop Right Floating Next Button (generous 80x176px hit zone so near-misses never dismiss) */}
        {(onPrev || onNext) && (
          <button
            type="button"
            onClick={onNext}
            disabled={!hasNext}
            aria-label="Next card"
            title="Next card (→)"
            className={`group hidden md:flex items-center justify-center w-20 h-44 -mx-3 shrink-0 rounded-2xl focus:outline-none transition-all duration-200 ${
              hasNext
                ? "cursor-pointer"
                : "opacity-25 cursor-default pointer-events-none"
            } ${isVisible ? "opacity-100 translate-x-0" : "opacity-0 translate-x-2"}`}
          >
            <span
              className={`flex items-center justify-center w-12 h-12 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl transition-all duration-150 ${
                hasNext
                  ? "text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] group-hover:border-[var(--accent-brand)]/60 group-hover:scale-110 group-active:scale-95"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <ChevronRight className="w-6 h-6" aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}
