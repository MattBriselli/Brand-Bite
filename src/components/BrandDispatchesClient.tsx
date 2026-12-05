"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  ExternalLink,
  Flame,
  LayoutGrid,
  List,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import type { LiveFeedItem } from "@/data/live-feed-types";
import { BrandCardBanner } from "@/components/BrandCardBanner";
import {
  ArticleActionModal,
  type ArticleModalItem,
} from "@/components/ArticleActionModal";
import {
  AUTH_CHANGED_EVENT,
  clearGoogleSession,
  readGoogleSession,
  signInWithGoogleEmailOnly,
  type GoogleUserSession,
} from "@/lib/google-auth";
import {
  fetchCommentCounts,
  fetchUpvotes,
  toDiscussionSlug,
  toggleUpvote,
} from "@/lib/upvotes";
import { recordCardClick } from "@/lib/trending";
import { trackOutboundDispatch } from "@/lib/analytics";

const BRAND_VIEW_STORAGE_KEY = "brandbite:brand-view-mode";
const INITIAL_VISIBLE_DISPATCHES = 24;

interface BrandDispatchesClientProps {
  brandSlug: string;
  brandName: string;
  items: LiveFeedItem[];
}

export function BrandDispatchesClient({
  brandSlug,
  brandName,
  items,
}: BrandDispatchesClientProps) {
  const [googleUser, setGoogleUser] = useState<GoogleUserSession | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [upvoteCounts, setUpvoteCounts] = useState<Record<string, number>>({});
  const [userUpvotedIds, setUserUpvotedIds] = useState<Set<string>>(() => new Set());
  const [upvotingIds, setUpvotingIds] = useState<Set<string>>(() => new Set());
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());
  const [activeModalItem, setActiveModalItem] = useState<ArticleModalItem | null>(null);
  const openedCardIdRef = useRef<string | null>(null);
  const pushedModalHistoryRef = useRef<boolean>(false);
  const closingViaHistoryRef = useRef<boolean>(false);
  const [viewMode, setViewMode] = useState<"card" | "concise">("card");
  const [viewHydrated, setViewHydrated] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_DISPATCHES);
  const displayedItems = items.slice(0, visibleCount);
  const hasMoreItems = items.length > visibleCount;

  // Restore sticky Card vs Concise preference (defaulting to Cards)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(BRAND_VIEW_STORAGE_KEY);
      if (saved === "card" || saved === "concise") {
        setViewMode(saved);
      }
    } catch {
      // Ignore storage errors
    }
    setViewHydrated(true);
  }, []);

  useEffect(() => {
    if (!viewHydrated) return;
    try {
      localStorage.setItem(BRAND_VIEW_STORAGE_KEY, viewMode);
    } catch {
      // Ignore storage errors
    }
  }, [viewMode, viewHydrated]);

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
    fetchUpvotes(googleUser?.idToken).then(({ counts, userUpvoted }) => {
      if (!active) return;
      setUpvoteCounts(counts);
      setUserUpvotedIds(userUpvoted);
    });
    return () => {
      active = false;
    };
  }, [authHydrated, googleUser?.idToken]);

  useEffect(() => {
    let active = true;
    fetchCommentCounts().then((counts) => {
      if (active) setCommentCounts(counts);
    });
    const onCommentChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ articleSlug?: string; delta?: number }>).detail;
      if (!detail?.articleSlug || !detail.delta) return;
      const slugKey = detail.articleSlug.toLowerCase();
      setCommentCounts((prev) => ({
        ...prev,
        [slugKey]: Math.max(0, (prev[slugKey] || 0) + Number(detail.delta || 0)),
      }));
    };
    window.addEventListener("brandbite:comment-changed", onCommentChanged);
    return () => {
      active = false;
      window.removeEventListener("brandbite:comment-changed", onCommentChanged);
    };
  }, []);

  const syncCardParam = (
    cardId: string | null,
    mode: "push" | "replace" = "replace"
  ) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const prevCard = url.searchParams.get("card");
    if (cardId) {
      url.searchParams.set("card", cardId);
    } else {
      url.searchParams.delete("card");
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    if (mode === "push" && prevCard !== cardId) {
      window.history.pushState(window.history.state, "", nextUrl);
      pushedModalHistoryRef.current = true;
    } else {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  };

  const openModal = (
    item: LiveFeedItem,
    options?: { skipHistoryPush?: boolean }
  ) => {
    const wasClosed = !activeModalItem;
    recordCardClick(item.id, item.brandSlug);
    if (wasClosed) {
      openedCardIdRef.current = item.id;
    }
    const shouldPush =
      wasClosed &&
      !options?.skipHistoryPush &&
      typeof window !== "undefined" &&
      !new URLSearchParams(window.location.search).get("card");
    syncCardParam(item.id, shouldPush ? "push" : "replace");
    setActiveModalItem({
      id: item.id,
      title: item.title,
      href: item.url,
      isExternal: true,
      type: item.type,
      brand: item.brand,
      brandSlug: item.brandSlug,
      category: item.category,
      publishedAt: item.publishedAt,
      publishedFormatted: item.publishedFormatted,
      recencyLabel: item.publishedFormatted,
      image: item.image && !brokenImages.has(item.id) ? item.image : null,
      imageAlt: `${item.brand} — ${item.title}`,
      excerpt: item.excerpt,
      sourceName: item.sourceName,
      sourceBadgeColor: item.sourceBadgeColor,
      isCrossover: item.isCrossover,
      crossoverBrands: item.crossoverBrands,
      crossoverBrandSlugs: item.crossoverBrandSlugs,
    });
  };

  const scrollCardIntoView = (
    cardId: string,
    block: ScrollLogicalPosition = "nearest",
    onlyIfOffscreen = false
  ) => {
    if (typeof document === "undefined") return;
    const escaped =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(cardId)
        : cardId.replace(/"/g, '\\"');
    const el = document.querySelector<HTMLElement>(`[data-card-id="${escaped}"]`);
    if (!el) return;
    if (onlyIfOffscreen) {
      const rect = el.getBoundingClientRect();
      const inView = rect.top >= 72 && rect.bottom <= window.innerHeight - 16;
      if (inView) return;
    }
    el.scrollIntoView({ behavior: "smooth", block });
  };

  const closeModal = (fromPopState = false) => {
    const lastId = activeModalItem?.id || null;
    const didStepToDifferentCard =
      Boolean(lastId) && lastId !== openedCardIdRef.current;
    openedCardIdRef.current = null;
    setActiveModalItem(null);

    if (fromPopState) {
      pushedModalHistoryRef.current = false;
    } else if (pushedModalHistoryRef.current) {
      pushedModalHistoryRef.current = false;
      closingViaHistoryRef.current = true;
      window.history.back();
    } else {
      syncCardParam(null, "replace");
    }

    if (lastId) {
      window.requestAnimationFrame(() =>
        scrollCardIntoView(lastId, "center", !didStepToDifferentCard)
      );
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const cardParam = new URLSearchParams(window.location.search).get("card");
    if (!cardParam) return;
    const foundIdx = items.findIndex((i) => i.id === cardParam);
    if (foundIdx >= 0) {
      if (foundIdx >= INITIAL_VISIBLE_DISPATCHES) {
        setVisibleCount(foundIdx + 12);
      }
      openModal(items[foundIdx], { skipHistoryPush: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (closingViaHistoryRef.current) {
        closingViaHistoryRef.current = false;
        return;
      }
      const cardParam = new URLSearchParams(window.location.search).get("card");
      if (!cardParam) {
        if (activeModalItem) closeModal(true);
      } else if (activeModalItem?.id !== cardParam) {
        const foundIdx = items.findIndex((i) => i.id === cardParam);
        if (foundIdx >= 0) {
          if (foundIdx >= visibleCount) {
            setVisibleCount(foundIdx + 12);
          }
          openModal(items[foundIdx], { skipHistoryPush: true });
        }
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModalItem, items, visibleCount, brokenImages]);

  const handleToggleUpvote = async (itemId: string, _fallbackItem?: LiveFeedItem) => {
    void _fallbackItem;
    const normalizedId = itemId.toLowerCase();
    if (upvotingIds.has(normalizedId)) return;

    let activeSession = googleUser;
    if (!activeSession) {
      const res = await signInWithGoogleEmailOnly({
        actionLabel: "upvote posts",
      });
      if (!res.ok) return;
      activeSession = res.session;
      setGoogleUser(res.session);
    }

    setUpvotingIds((prev) => new Set(prev).add(normalizedId));
    try {
      const result = await toggleUpvote(normalizedId, activeSession.idToken);
      if (!result.ok) {
        if (result.status === 401) {
          clearGoogleSession();
          setGoogleUser(null);
        }
        return;
      }
      setUpvoteCounts((prev) => ({ ...prev, [normalizedId]: result.count }));
      setUserUpvotedIds((prev) => {
        const next = new Set(prev);
        if (result.upvoted) next.add(normalizedId);
        else next.delete(normalizedId);
        return next;
      });
    } finally {
      setUpvotingIds((prev) => {
        const next = new Set(prev);
        next.delete(normalizedId);
        return next;
      });
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="space-y-0.5">
          <h2
            id="brand-live-wire-heading"
            className="section-headline font-black text-[var(--text-primary)]"
          >
            Live {brandName} Dispatches ({items.length})
          </h2>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Live coverage from industry &amp; newsroom feeds
          </p>
        </div>

        {items.length > 0 && (
          <div
            className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-0.5 shrink-0"
            role="group"
            aria-label="Card or concise view mode"
          >
            <button
              type="button"
              aria-pressed={viewMode === "card"}
              aria-label="Card view"
              title="Card view"
              onClick={() => setViewMode("card")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                viewMode === "card"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-2xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "concise"}
              aria-label="Concise list view"
              title="Concise list view"
              onClick={() => setViewMode("concise")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                viewMode === "concise"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-2xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Concise</span>
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <p className="text-base font-bold text-[var(--text-primary)]">
            No {brandName} stories in the current live window yet.
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            We monitor {brandName} newsrooms and food blogs live — new drops appear here automatically as soon as they break.
          </p>
        </div>
      ) : viewMode === "concise" ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden shadow-xs">
          {displayedItems.map((item) => {
            const hasImg = Boolean(item.image && !brokenImages.has(item.id));
            const normalizedId = item.id.toLowerCase();
            const itemUpvotes = upvoteCounts[normalizedId] || 0;
            const isUpvoted = userUpvotedIds.has(normalizedId);
            const isUpvoting = upvotingIds.has(normalizedId);
            const itemComments = commentCounts[toDiscussionSlug(item.id)] || 0;

            return (
              <article
                key={item.id}
                data-card-id={item.id}
                onClick={() => openModal(item)}
                className="group/row flex items-center gap-3 sm:gap-4 px-4 py-3.5 hover:bg-[var(--bg-muted-card)]/75 transition-colors cursor-pointer"
              >
                {/* Reddit-style one-tap upvote button */}
                <button
                  type="button"
                  disabled={isUpvoting}
                  aria-pressed={isUpvoted}
                  aria-label={
                    isUpvoted
                      ? `Remove upvote from ${item.title}`
                      : `Upvote ${item.title}`
                  }
                  title={isUpvoted ? "Upvoted — click to remove" : "Upvote this story"}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleToggleUpvote(item.id, item);
                  }}
                  className={`group/up shrink-0 w-11 flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-xs font-black tabular-nums transition-all cursor-pointer disabled:opacity-60 ${
                    isUpvoted
                      ? "bg-[var(--accent-brand)] text-white shadow-xs ring-1 ring-[var(--accent-brand)]"
                      : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <ArrowUp
                    className="w-3.5 h-3.5 transition-transform group-hover/up:-translate-y-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] leading-none">{itemUpvotes}</span>
                </button>

                {/* Crisp photo thumbnail when available */}
                {hasImg && item.image && (
                  <div className="hidden sm:block shrink-0 w-24 h-16 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]">
                    <img
                      src={item.image}
                      alt={`${item.brand} — ${item.title}`}
                      width={192}
                      height={128}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setBrokenImages((prev) => new Set(prev).add(item.id))
                      }
                      className="w-full h-full object-cover group-hover/row:scale-105 transition-transform duration-200"
                    />
                  </div>
                )}

                {/* Headline + concise metadata */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                    {item.isCrossover && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider text-[10px] bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white">
                        <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                        Crossover
                      </span>
                    )}
                    <span
                      className="px-1.5 py-0.5 rounded font-bold text-[10px] text-white whitespace-nowrap"
                      style={{ backgroundColor: item.sourceBadgeColor }}
                    >
                      {item.sourceName}
                    </span>
                    <span className="px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-[10px] bg-[var(--bg-subtle)] text-[var(--accent-brand)] whitespace-nowrap">
                      {item.type}
                    </span>
                    {item.isCrossover &&
                      item.crossoverBrands &&
                      item.crossoverBrands.length >= 2 && (
                        <span className="font-bold text-fuchsia-700 dark:text-fuchsia-300 truncate max-w-[180px]">
                          {item.crossoverBrands.join(" × ")}
                        </span>
                      )}
                    <time
                      dateTime={item.publishedAt}
                      className="text-[var(--text-secondary)] font-medium whitespace-nowrap"
                    >
                      • {item.publishedFormatted}
                    </time>
                  </div>

                  <h3 className="text-sm sm:text-[15px] font-extrabold text-[var(--text-primary)] leading-snug line-clamp-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openModal(item);
                      }}
                      className="text-left hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                    >
                      {item.title}
                    </button>
                  </h3>

                  {item.excerpt && (
                    <p className="hidden sm:block text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-1">
                      {item.excerpt}
                    </p>
                  )}
                </div>

                {/* Right actions: comment count + direct source link */}
                <div className="flex items-center gap-2 shrink-0">
                  {itemComments > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openModal(item);
                      }}
                      aria-label={`${itemComments} comments on ${item.title}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-2 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                    >
                      <MessageSquare
                        className="w-3 h-3 text-[var(--accent-brand)]"
                        aria-hidden="true"
                      />
                      <span>{itemComments}</span>
                    </button>
                  )}

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.stopPropagation();
                      recordCardClick(item.id, item.brandSlug);
                      trackOutboundDispatch({
                        title: item.title,
                        brand: item.brand,
                        sourceName: item.sourceName,
                        url: item.url,
                      });
                    }}
                    className="hidden md:inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] group-hover/row:border-[var(--accent-brand)]/40 px-3 py-1.5 text-xs font-bold text-[var(--accent-brand)] hover:underline whitespace-nowrap transition-colors"
                  >
                    Source
                    <span className="sr-only"> for {item.title}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="card-grid">
        {displayedItems.map((item) => {
          const hasImg = Boolean(item.image && !brokenImages.has(item.id));
          const normalizedId = item.id.toLowerCase();
          const itemUpvotes = upvoteCounts[normalizedId] || 0;
          const isUpvoted = userUpvotedIds.has(normalizedId);
          const isUpvoting = upvotingIds.has(normalizedId);
          const itemComments = commentCounts[toDiscussionSlug(item.id)] || 0;

          return (
            <article
              key={item.id}
              data-card-id={item.id}
              className={`card ${hasImg ? "has-image" : ""} ${
                item.isCrossover ? "ring-1 ring-fuchsia-500/35" : ""
              }`}
            >
              {hasImg && item.image ? (
                <img
                  src={item.image}
                  alt={`${item.brand} — ${item.title}`}
                  width={800}
                  height={500}
                  loading="lazy"
                  decoding="async"
                  onError={() =>
                    setBrokenImages((prev) => new Set(prev).add(item.id))
                  }
                />
              ) : (
                <BrandCardBanner
                  brandSlug={item.brandSlug || brandSlug}
                  brandName={item.brand || brandName}
                  category={item.category}
                />
              )}

              <header className="px-5 pt-4 pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.isCrossover && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-extrabold uppercase tracking-wider text-[11px] bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white shadow-xs">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        Crossover
                      </span>
                    )}
                    <span
                      className="px-2 py-0.5 rounded-md font-bold text-[11px] text-white"
                      style={{ backgroundColor: item.sourceBadgeColor }}
                    >
                      {item.sourceName}
                    </span>
                  </div>
                  <time
                    dateTime={item.publishedAt}
                    className="text-[var(--text-secondary)] font-medium"
                  >
                    {item.publishedFormatted}
                  </time>
                </div>

                <h3 className="text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                  <button
                    type="button"
                    onClick={() => openModal(item)}
                    className="card-link text-left hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                  >
                    {item.title}
                  </button>
                </h3>
              </header>

              <div className="px-5 py-2 flex flex-col justify-between gap-3">
                <p className="snippet text-sm text-[var(--text-secondary)] leading-relaxed">
                  {item.excerpt}
                </p>
                <div className="rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] p-3 flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Flame
                      className="w-3.5 h-3.5 text-[var(--accent-brand)]"
                      aria-hidden="true"
                    />
                    {item.category}
                  </span>
                  {item.isCrossover &&
                  item.crossoverBrands &&
                  item.crossoverBrands.length >= 2 ? (
                    <span className="inline-flex items-center gap-1 font-bold text-fuchsia-700 dark:text-fuchsia-300 truncate max-w-[190px]">
                      <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {item.crossoverBrands.join(" × ")}
                      </span>
                    </span>
                  ) : (
                    <span>{item.type}</span>
                  )}
                </div>
              </div>

              <footer className="px-5 py-3.5 mt-2 border-t border-[var(--border-subtle)] bg-[var(--bg-muted-card)] flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  {item.isCrossover &&
                  item.crossoverBrandSlugs &&
                  item.crossoverBrandSlugs.length >= 2 ? (
                    item.crossoverBrandSlugs.slice(0, 3).map((slug, i) => (
                      <Link
                        key={slug}
                        href={`/brands/${slug}`}
                        className={`font-bold px-2 py-0.5 rounded-md transition-opacity hover:opacity-85 truncate max-w-[110px] ${
                          slug === brandSlug
                            ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                            : "bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300"
                        }`}
                      >
                        {item.crossoverBrands?.[i] || slug}
                      </Link>
                    ))
                  ) : (
                    <span className="font-bold text-[var(--text-primary)] truncate">
                      {item.brand || brandName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {itemComments > 0 && (
                    <button
                      type="button"
                      onClick={() => openModal(item)}
                      aria-label={`${itemComments} comments on ${item.title}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                      <span>{itemComments}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isUpvoting}
                    aria-pressed={isUpvoted}
                    aria-label={
                      isUpvoted
                        ? `Remove upvote from ${item.title}`
                        : `Upvote ${item.title}`
                    }
                    onClick={() => handleToggleUpvote(item.id, item)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                      isUpvoted
                        ? "bg-[var(--accent-brand)] text-white"
                        : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                    }`}
                  >
                    <ArrowUp className="w-3 h-3" aria-hidden="true" />
                    <span>{itemUpvotes}</span>
                  </button>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      recordCardClick(item.id, item.brandSlug);
                      trackOutboundDispatch({
                        title: item.title,
                        brand: item.brand,
                        sourceName: item.sourceName,
                        url: item.url,
                      });
                    }}
                    className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
                  >
                    Source
                    <span className="sr-only"> for {item.title}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </footer>
            </article>
          );
        })}
        </div>
      )}

      {hasMoreItems && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + 24)}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-5 py-2.5 text-sm font-extrabold text-[var(--text-primary)] shadow-2xs transition-colors cursor-pointer"
          >
            Show More {brandName} Dispatches ({items.length - visibleCount} remaining)
          </button>
        </div>
      )}

      {(() => {
        const activeIdx = activeModalItem
          ? items.findIndex((i) => i.id === activeModalItem.id)
          : -1;
        const hasPrev = activeIdx > 0;
        const hasNext = activeIdx >= 0 && activeIdx < items.length - 1;

        return (
          <ArticleActionModal
            item={activeModalItem}
            onClose={() => closeModal(false)}
            user={googleUser}
            upvoteCount={
              activeModalItem
                ? upvoteCounts[activeModalItem.id.toLowerCase()] || 0
                : 0
            }
            hasUpvoted={
              activeModalItem
                ? userUpvotedIds.has(activeModalItem.id.toLowerCase())
                : false
            }
            upvoting={
              activeModalItem
                ? upvotingIds.has(activeModalItem.id.toLowerCase())
                : false
            }
            onToggleUpvote={(id) => handleToggleUpvote(id)}
            onOutboundRead={(modalItem) => {
              recordCardClick(modalItem.id, modalItem.brandSlug);
              trackOutboundDispatch({
                title: modalItem.title,
                brand: modalItem.brand,
                sourceName: modalItem.sourceName,
                url: modalItem.href,
              });
            }}
            hasPrev={hasPrev}
            hasNext={hasNext}
            positionLabel={
              activeIdx >= 0 ? `${activeIdx + 1} / ${items.length}` : undefined
            }
            preloadImages={[
              hasPrev ? items[activeIdx - 1]?.image : null,
              hasNext ? items[activeIdx + 1]?.image : null,
            ]}
            onPrev={
              hasPrev
                ? () => {
                    const target = items[activeIdx - 1];
                    openModal(target);
                    window.requestAnimationFrame(() => scrollCardIntoView(target.id));
                  }
                : undefined
            }
            onNext={
              hasNext
                ? () => {
                    const nextIdx = activeIdx + 1;
                    const target = items[nextIdx];
                    if (nextIdx >= visibleCount) {
                      setVisibleCount((prev) => Math.max(prev + 24, nextIdx + 1));
                    }
                    openModal(target);
                    window.requestAnimationFrame(() => {
                      window.requestAnimationFrame(() => scrollCardIntoView(target.id));
                    });
                  }
                : undefined
            }
          />
        );
      })()}
    </>
  );
}
