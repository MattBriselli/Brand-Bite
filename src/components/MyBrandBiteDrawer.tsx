"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import {
  Bell,
  Check,
  ChevronRight,
  LogIn,
  LogOut,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { ARTICLES, BRANDS } from "@/data/articles";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import { BrandLogo } from "@/components/BrandLogo";
import { DietaryPreferencesPicker } from "@/components/DietaryFilterBar";
import { FlavorDropAlertInline } from "@/components/FlavorDropAlertInline";
import { PseudonymAvatar } from "@/components/PseudonymAvatar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { showCopyToast } from "@/components/CopyToastHost";
import { isTopmostDialog, lockBodyScroll } from "@/lib/modal-layer";
import {
  clearGoogleSession,
  signInWithGoogleEmailOnly,
  type GoogleUserSession,
} from "@/lib/google-auth";
import {
  type AccountDrawerTab,
  clearAllPersonalization,
  computeFollowedAlerts,
  getSuggestedBrands,
  markAlertsSeen,
  toggleFollowBrand,
  usePersonalization,
} from "@/lib/personalization";
import {
  computeTasteProfile,
  fetchTasteTwins,
  removeFlavorRating,
  removeWatchFlavor,
  resetHubLayout,
  slugifyTasteHandle,
  updateHubLayout,
  useHubLayout,
  useRatings,
  useTasteSignals,
  useWatchlist,
  type TasteTwinMatch,
} from "@/lib/taste-profile";

interface MyBrandBiteDrawerProps {
  open: boolean;
  initialTab?: AccountDrawerTab;
  user: GoogleUserSession | null;
  onClose: () => void;
}

export function MyBrandBiteDrawer({
  open,
  initialTab = "alerts",
  user,
  onClose,
}: MyBrandBiteDrawerProps) {
  const { followedBrands, brandFollowedAt, lastAlertsSeenAt } = usePersonalization();
  const { ratingsList } = useRatings();
  const { watchlistList } = useWatchlist();
  const { signals: tasteSignals } = useTasteSignals();
  const { layout: hubLayout } = useHubLayout();
  const savedLogCount = ratingsList.length + watchlistList.length;
  const [tab, setTab] = useState<AccountDrawerTab>(initialTab);
  const [confirmClear, setConfirmClear] = useState(false);
  const [topTwin, setTopTwin] = useState<TasteTwinMatch | null>(null);
  const drawerRootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setConfirmClear(false);
    }
  }, [open, initialTab]);

  // Fetch top Taste Twin match when viewing Tastes tab
  useEffect(() => {
    if (!open || tab !== "ratings") return;
    if (followedBrands.length === 0 && ratingsList.length === 0 && watchlistList.length === 0) {
      setTopTwin(null);
      return;
    }
    let active = true;
    fetchTasteTwins({
      followedBrands,
      ratingsList,
      watchlistList,
      mode: "twins",
    }).then(({ twins }) => {
      if (active) setTopTwin(twins[0] || null);
    });
    return () => {
      active = false;
    };
  }, [open, tab, followedBrands, ratingsList, watchlistList]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (!isTopmostDialog(drawerRootRef.current)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    const releaseScrollLock = lockBodyScroll();
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const brandLookup = useMemo(() => {
    const map = new Map<string, (typeof BRANDS)[number]>();
    for (const b of BRANDS) map.set(b.slug, b);
    return map;
  }, []);

  const alerts = useMemo(
    () =>
      computeFollowedAlerts(
        INITIAL_LIVE_FEED.items || [],
        ARTICLES,
        followedBrands,
        lastAlertsSeenAt,
        brandFollowedAt
      ),
    [followedBrands, lastAlertsSeenAt, brandFollowedAt]
  );

  const unreadCount = useMemo(
    () => alerts.filter((a) => a.isUnread).length,
    [alerts]
  );

  // Mark alerts as seen cleanly shortly after viewing the Alerts tab
  useEffect(() => {
    if (!open || tab !== "alerts" || unreadCount === 0) return;
    const timer = window.setTimeout(() => {
      void markAlertsSeen();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [open, tab, unreadCount]);

  if (!open || typeof document === "undefined") return null;

  const followedBrandObjs = followedBrands
    .map((slug) => brandLookup.get(slug))
    .filter((b): b is (typeof BRANDS)[number] => Boolean(b));

  const tasteProfile = computeTasteProfile({
    signals: tasteSignals,
    ratingsList,
    watchlistList,
    followedBrandSlugs: followedBrands,
    followedBrandNames: followedBrandObjs.map((b) => b.name),
    handle: user?.handle || null,
  });

  const handleShareTasteProfile = async () => {
    const shareUrl = user?.handle
      ? `https://eatbrandbite.com/taste?u=${slugifyTasteHandle(user.handle)}`
      : "https://eatbrandbite.com/taste";
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: `${tasteProfile.archetype.emoji} My BrandBite Taste Profile: ${tasteProfile.archetype.title}`,
          text: tasteProfile.shareText,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(tasteProfile.shareText);
        showCopyToast("Copied your Taste Profile card!");
      }
    } catch {
      // User cancelled native share sheet
    }
  };

  const starterSuggestions = getSuggestedBrands(followedBrands, 6);

  const handleSignIn = async () => {
    onClose();
    await signInWithGoogleEmailOnly({
      actionLabel: "sync your followed brands & alerts",
    });
  };

  const handleSignOut = () => {
    clearGoogleSession();
    showCopyToast("Signed out of BrandBite.");
    onClose();
  };

  const handleClearAll = async () => {
    await clearAllPersonalization();
    setConfirmClear(false);
    showCopyToast("Cleared your followed brands.");
  };

  return createPortal(
    <div
      ref={drawerRootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-brandbite-drawer-title"
      className="fixed inset-0 z-[80] flex justify-end bg-black/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-md h-full bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-header)] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {user ? (
              <PseudonymAvatar
                seed={user.avatarSeed}
                name={user.handle}
                size={38}
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[var(--accent-brand)]/15 text-[var(--accent-brand)] flex items-center justify-center shrink-0">
                <Star className="w-4 h-4 fill-current" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <h2
                id="my-brandbite-drawer-title"
                className="text-base font-black text-[var(--text-primary)] truncate"
              >
                {user ? user.handle : "My BrandBite"}
              </h2>
              <p className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
                {user ? "Synced account" : "Saved on this device"} • {followedBrands.length}{" "}
                {followedBrands.length === 1 ? "brand" : "brands"}
                {savedLogCount > 0 ? ` • ${savedLogCount} saved` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close My BrandBite drawer"
              className="inline-flex items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Guest sync nudge banner */}
        {!user && (
          <div className="shrink-0 bg-[var(--bg-muted-card)] border-b border-[var(--border-subtle)] px-5 py-3 flex items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-secondary)] leading-snug">
              Sign in to sync your followed brands, watchlist &amp; ratings across devices.
            </p>
            <button
              type="button"
              onClick={handleSignIn}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-3 py-1.5 text-xs font-extrabold text-white transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign In
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="shrink-0 border-b border-[var(--border-subtle)] px-4 sm:px-5 pt-3 pb-2.5 flex flex-wrap items-center gap-1.5 bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={() => setTab("alerts")}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
              tab === "alerts"
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Alerts</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] leading-none font-black">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab("brands")}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
              tab === "brands"
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Star className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Brands ({followedBrands.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("ratings")}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
              tab === "ratings"
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Star
              className={`w-3.5 h-3.5 ${savedLogCount > 0 ? "fill-amber-400 text-amber-400" : ""}`}
              aria-hidden="true"
            />
            <span>Tastes ({savedLogCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("hub")}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
              tab === "hub"
                ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Customize</span>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {tab === "alerts" ? (
            followedBrands.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-5 text-center space-y-3">
                <Bell className="w-7 h-7 mx-auto text-[var(--accent-brand)]" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-black text-[var(--text-primary)]">
                    Follow your favorite chains &amp; snack brands
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    New menu drops, limited-time items, and crossovers from your brands will appear right here — deduplicated so you never see spam.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                  {starterSuggestions.slice(0, 6).map((b) => (
                    <button
                      key={b.slug}
                      type="button"
                      onClick={() => void toggleFollowBrand(b.slug)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <Star className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                      {b.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : alerts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-5 text-center space-y-2">
                <Check className="w-6 h-6 mx-auto text-emerald-600" aria-hidden="true" />
                <p className="text-sm font-black text-[var(--text-primary)]">
                  Quiet couple of weeks for your brands!
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  You&apos;re all caught up. Follow a few more chains or check the{" "}
                  <Link
                    href="/live"
                    onClick={onClose}
                    className="font-bold text-[var(--accent-brand)] hover:underline"
                  >
                    Live Feed
                  </Link>{" "}
                  to spot what&apos;s trending today.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>
                    {unreadCount > 0
                      ? `${unreadCount} new ${unreadCount === 1 ? "drop" : "drops"} from your followed brands`
                      : "All caught up — new drops will alert here as they roll in"}
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAlertsSeen()}
                      className="shrink-0 font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {alerts.map((alert) => {
                  const cardHref = `/?card=${encodeURIComponent(alert.id)}`;
                  const handleAlertClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
                    if (unreadCount > 0) {
                      void markAlertsSeen();
                    }
                    onClose();
                    if (
                      typeof window !== "undefined" &&
                      (window.location.pathname === "/" ||
                        window.location.pathname === "/live")
                    ) {
                      e.preventDefault();
                      window.dispatchEvent(
                        new CustomEvent("brandbite:open-card", {
                          detail: { cardId: alert.id },
                        })
                      );
                    }
                  };

                  return (
                    <Link
                      key={alert.id}
                      href={cardHref}
                      onClick={handleAlertClick}
                      className="block"
                    >
                      <div
                        className={`group rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                          alert.isUnread
                            ? "border-[var(--accent-brand)]/45 bg-[var(--bg-muted-card)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted-card)]/60"
                        }`}
                      >
                        <BrandLogo slug={alert.brandSlug} name={alert.brand} size="sm" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                            {alert.isUnread && (
                              <span
                                className="inline-block w-2 h-2 rounded-full bg-[var(--accent-brand)] shrink-0"
                                aria-label="New drop"
                              />
                            )}
                            <span className="text-[var(--text-primary)] font-extrabold">
                              {alert.brand}
                            </span>
                            {alert.isOriginal ? (
                              <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 bg-[var(--accent-brand)] text-white uppercase tracking-wider">
                                <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                                Original
                              </span>
                            ) : (
                              <span className="rounded px-1.5 py-0.5 bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                                {alert.type}
                              </span>
                            )}
                            <span className="text-[var(--text-secondary)]">
                              • {alert.publishedFormatted}
                            </span>
                          </div>
                          <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] leading-snug line-clamp-2 transition-colors">
                            {alert.title}
                          </p>
                        </div>
                        <ChevronRight
                          className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--accent-brand)] shrink-0 mt-1 transition-colors"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )
          ) : tab === "brands" ? (
            <div className="space-y-4">
              <DietaryPreferencesPicker variant="drawer" />

              {followedBrandObjs.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                    <span>
                      Following {followedBrandObjs.length}{" "}
                      {followedBrandObjs.length === 1 ? "brand" : "brands"}
                    </span>
                    <Link
                      href="/?following=1#feed"
                      onClick={onClose}
                      className="font-bold text-[var(--accent-brand)] hover:underline"
                    >
                      Open Following Feed →
                    </Link>
                  </div>

                  {followedBrandObjs.map((b) => (
                    <div
                      key={b.slug}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-3 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <Link
                        href={`/brands/${b.slug}`}
                        onClick={onClose}
                        className="flex items-center gap-2.5 min-w-0 flex-1 group"
                      >
                        <BrandLogo slug={b.slug} name={b.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] truncate transition-colors">
                            {b.name}
                          </p>
                          <p className="text-[10px] text-[var(--text-secondary)] truncate">
                            {b.segment}
                          </p>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleFollowBrand(b.slug)}
                        className="shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-red-500 hover:text-red-600 px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] transition-colors cursor-pointer"
                      >
                        Unfollow
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  You aren&apos;t following any brands yet. Tap any brand below or browse the{" "}
                  <Link
                    href="/brands"
                    onClick={onClose}
                    className="font-bold text-[var(--accent-brand)] hover:underline"
                  >
                    {BRANDS.length}-brand directory
                  </Link>
                  .
                </p>
              )}

              {starterSuggestions.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                    {followedBrandObjs.length > 0
                      ? "Suggested Based on Your Brands"
                      : "Popular Brands to Follow"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {starterSuggestions.map((b) => (
                      <button
                        key={b.slug}
                        type="button"
                        onClick={() => void toggleFollowBrand(b.slug)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <Star className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                        {b.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : tab === "ratings" ? (
            <div className="space-y-4">
              <p className="text-[11px] font-semibold text-[var(--text-secondary)] leading-relaxed">
                Your watched flavors &amp; 1–5★ tasting log tune your{" "}
                <span className="font-bold text-[var(--text-primary)]">Picked For You</span>{" "}
                recommendations alongside similar tasters.
              </p>

              {/* Shareable Social Taste Profile Card */}
              {(tasteProfile.unlocked || tasteProfile.topTags.length > 0) && (
                <div className="rounded-2xl border border-[var(--accent-brand)]/35 bg-gradient-to-br from-[var(--accent-brand)]/10 via-[var(--bg-muted-card)] to-[var(--bg-surface)] p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        Your Taste Profile
                      </span>
                      <p className="text-sm font-black text-[var(--text-primary)] leading-snug">
                        {tasteProfile.archetype.emoji} {tasteProfile.archetype.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                        {tasteProfile.archetype.tagline}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleShareTasteProfile()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                    >
                      <Share2 className="w-3 h-3" aria-hidden="true" />
                      Share
                    </button>
                  </div>

                  {tasteProfile.topTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {tasteProfile.topTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-primary)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)]">
                    <span className="truncate">
                      {tasteProfile.topBrands.length > 0
                        ? `Top brands: ${tasteProfile.topBrands.join(" · ")}`
                        : "Rate & follow brands to sharpen your profile"}
                    </span>
                    <Link
                      href={
                        user?.handle
                          ? `/taste?u=${encodeURIComponent(slugifyTasteHandle(user.handle))}`
                          : "/taste"
                      }
                      onClick={onClose}
                      className="shrink-0 font-extrabold text-[var(--accent-brand)] hover:underline"
                    >
                      Full Profile →
                    </Link>
                  </div>

                  {topTwin && (
                    <Link
                      href={`/taste?u=${encodeURIComponent(topTwin.handleSlug)}`}
                      onClick={onClose}
                      className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 hover:bg-emerald-500/16 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PseudonymAvatar
                          seed={topTwin.avatarSeed}
                          name={topTwin.handle}
                          size={24}
                        />
                        <div className="min-w-0">
                          <p className="text-[11px] font-extrabold text-emerald-800 dark:text-emerald-200 truncate">
                            🤝 {topTwin.matchPct}% Taste Twin: {topTwin.handle}
                          </p>
                          <p className="text-[10px] text-emerald-700 dark:text-emerald-300 truncate">
                            {topTwin.sharedBrands.length > 0
                              ? `Shared: ${topTwin.sharedBrands
                                  .slice(0, 2)
                                  .map((s) => brandLookup.get(s)?.name || s)
                                  .join(", ")}`
                              : "Compare profiles →"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  )}
                </div>
              )}

              {/* Flavor Watchlist section */}
              {watchlistList.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      Flavor Watchlist ({watchlistList.length})
                    </p>
                  </div>

                  <FlavorDropAlertInline watchedItems={watchlistList} compact />

                  <div className="space-y-2">
                    {watchlistList.map((w) => {
                      const isSpecial = w.catalogId === "specials";
                      const liveItem = !isSpecial
                        ? BRAND_CATALOGS[w.brandSlug]?.items.find(
                            (i) => i.slug === w.flavorSlug
                          )
                        : null;
                      const status = liveItem?.status || w.statusAtSave;
                      const itemHref = isSpecial
                        ? `/specials#${w.flavorSlug}`
                        : `/brands/${w.brandSlug}#menu-tracker`;
                      return (
                        <div
                          key={w.key}
                          className={`rounded-xl border p-3 flex items-start justify-between gap-2 ${
                            status === "new-drop"
                              ? "border-emerald-500/40 bg-emerald-500/6"
                              : "border-[var(--border-subtle)] bg-[var(--bg-muted-card)]"
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/brands/${w.brandSlug}`}
                                onClick={onClose}
                                className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] hover:underline"
                              >
                                {w.brand}
                              </Link>
                              {status === "new-drop" ? (
                                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white">
                                  On Menus Now!
                                </span>
                              ) : status === "upcoming" ? (
                                <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                                  Upcoming
                                </span>
                              ) : status === "rotating" ? (
                                <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                                  Vault
                                </span>
                              ) : null}
                            </div>
                            <Link
                              href={itemHref}
                              onClick={onClose}
                              className="block text-xs font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] leading-snug transition-colors"
                            >
                              {w.name}
                            </Link>
                            {(liveItem?.windowLabel || w.windowLabel) && (
                              <p className="text-[10px] text-[var(--text-secondary)]">
                                {liveItem?.windowLabel || w.windowLabel}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              removeWatchFlavor(w.key);
                              showCopyToast(`Removed ${w.name} from Watchlist.`);
                            }}
                            aria-label={`Remove ${w.name} from watchlist`}
                            className="p-1 text-[var(--text-secondary)] hover:text-red-600 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tasting Log (1-5 star ratings) */}
              {ratingsList.length === 0 && watchlistList.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-5 text-center space-y-3">
                  <Star
                    className="w-7 h-7 mx-auto text-amber-400 fill-amber-400/25"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-black text-[var(--text-primary)]">
                      Start your tasting log &amp; watchlist
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Rate Crumbl cookies, Ben &amp; Jerry&apos;s pints, or rotating specials — and watch upcoming or vault flavors so we alert you when they return.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link
                      href="/brands/crumbl#menu-tracker"
                      onClick={onClose}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-3.5 py-2 text-xs font-extrabold text-white transition-colors"
                    >
                      Track Crumbl Menu →
                    </Link>
                    <Link
                      href="/specials"
                      onClick={onClose}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-3 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors"
                    >
                      Rate Specials
                    </Link>
                  </div>
                </div>
              ) : ratingsList.length > 0 ? (
                <div className="space-y-2">
                  {watchlistList.length > 0 && (
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                      Tasting Log ({ratingsList.length})
                    </p>
                  )}
                  {ratingsList.map((r) => (
                    <div
                      key={r.key}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/brands/${r.brandSlug}`}
                            onClick={onClose}
                            className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] hover:underline"
                          >
                            {r.brand}
                          </Link>
                          <p className="text-xs font-extrabold text-[var(--text-primary)] leading-snug">
                            {r.label}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            removeFlavorRating(r.key);
                            showCopyToast("Rating removed.");
                          }}
                          aria-label={`Remove rating for ${r.label}`}
                          className="p-1 text-[var(--text-secondary)] hover:text-red-600 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`w-3.5 h-3.5 ${
                              n <= r.rating
                                ? "fill-amber-400 text-amber-400"
                                : "text-[var(--border-strong)]"
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                        <span className="ml-1 text-[11px] font-black text-[var(--text-primary)] tabular-nums">
                          {r.rating}/5
                        </span>
                      </div>

                      {r.note && (
                        <p className="text-xs text-[var(--text-secondary)] italic leading-snug">
                          &ldquo;{r.note}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] font-semibold text-[var(--text-secondary)] leading-relaxed">
                Make BrandBite your personal brand hub — choose which sections appear on your homepage. Changes save instantly.
              </p>

              <div className="space-y-2">
                {(
                  [
                    {
                      key: "showRecommended",
                      title: "Picked For You / For You",
                      desc: "Personalized drops from your followed brands, star ratings & viewing habits",
                    },
                    {
                      key: "showSpecials",
                      title: "Specials On Now",
                      desc: "Weekly Crumbl cookies, rotating bagel schmears & flavor star ratings",
                    },
                    {
                      key: "showPolls",
                      title: "Weekly Polls",
                      desc: "Fun live matchups & community food votes",
                    },
                    {
                      key: "showTrending",
                      title: "Trending Now Strip",
                      desc: "Cross-source buzz & trending drops spotlight",
                    },
                  ] as const
                ).map((mod) => {
                  const enabled = hubLayout[mod.key];
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => {
                        updateHubLayout({ [mod.key]: !enabled });
                      }}
                      className="w-full text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)]/60 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[var(--text-primary)]">
                          {mod.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
                          {mod.desc}
                        </p>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          enabled ? "bg-[var(--accent-brand)]" : "bg-[var(--border-strong)]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                            enabled ? "translate-x-4.5" : "translate-x-1"
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    resetHubLayout();
                    showCopyToast("Homepage layout reset to default.");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset to default
                </button>
                <Link
                  href="/#feed"
                  onClick={onClose}
                  className="text-xs font-bold text-[var(--accent-brand)] hover:underline"
                >
                  View Homepage →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-5 py-3 flex items-center justify-between gap-2 text-xs">
          {(tab === "alerts" || tab === "brands") && followedBrands.length > 0 ? (
            confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  className="rounded-lg bg-red-600 hover:bg-red-700 px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[11px] font-bold text-[var(--text-secondary)] hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 font-bold text-[var(--text-secondary)] hover:text-red-600 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear Brands
              </button>
            )
          ) : (
            <Link
              href="/brands"
              onClick={onClose}
              className="font-bold text-[var(--accent-brand)] hover:underline"
            >
              Browse All {BRANDS.length} Brands →
            </Link>
          )}

          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] px-3 py-1.5 font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 font-extrabold text-[var(--accent-brand)] hover:underline cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
