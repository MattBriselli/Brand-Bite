"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sparkles,
  Tag,
  BookOpen,
  Radio,
  Mail,
  Menu,
  X,
  Flame,
  BarChart3,
  Bell,
  ListChecks,
  Star,
  User,
  Globe,
  ChevronDown,
  Shuffle,
} from "lucide-react";
import { BrandBiteMark } from "@/components/BrandBiteMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PseudonymAvatar } from "@/components/PseudonymAvatar";
import { MyBrandBiteDrawer } from "@/components/MyBrandBiteDrawer";
import { ARTICLES } from "@/data/articles";
import { INITIAL_LIVE_FEED } from "@/data/live-feed-types";
import {
  AUTH_CHANGED_EVENT,
  readGoogleSession,
  signInWithGoogleEmailOnly,
  type GoogleUserSession,
} from "@/lib/google-auth";
import {
  type AccountDrawerTab,
  computeFollowedAlerts,
  OPEN_ACCOUNT_DRAWER_EVENT,
  usePersonalization,
} from "@/lib/personalization";
import { useRatings, useWatchlist } from "@/lib/taste-profile";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function SiteHeader() {
  const rawPathname = usePathname() || "/";
  const pathname = rawPathname.replace(/\.html$/, "") || "/";
  const headerRef = useRef<HTMLElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [user, setUser] = useState<GoogleUserSession | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<AccountDrawerTab>("alerts");
  const { followedBrands, brandFollowedAt, lastAlertsSeenAt } = usePersonalization();
  const { ratingsList } = useRatings();
  const { watchlistList } = useWatchlist();
  const guestSavedTastesCount = ratingsList.length + watchlistList.length;
  const hasGuestSaved = followedBrands.length > 0 || guestSavedTastesCount > 0;

  // Hydrate auth state synchronously before paint & listen for sign-in / sign-out across tabs
  useIsomorphicLayoutEffect(() => {
    setUser(readGoogleSession());
    setAuthHydrated(true);
    const onAuthChanged = (e: Event) => {
      const custom = e as CustomEvent<GoogleUserSession | null>;
      setUser(custom.detail ?? readGoogleSession());
    };
    const onOpenDrawer = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: AccountDrawerTab }>).detail;
      const nextTab =
        detail?.tab === "brands" || detail?.tab === "ratings" || detail?.tab === "hub"
          ? detail.tab
          : "alerts";
      setDrawerTab(nextTab);
      setDrawerOpen(true);
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    window.addEventListener(OPEN_ACCOUNT_DRAWER_EVENT, onOpenDrawer);
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
      window.removeEventListener(OPEN_ACCOUNT_DRAWER_EVENT, onOpenDrawer);
    };
  }, []);

  // Always collapse navigation menus on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const startScrollY = window.scrollY;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const onScroll = () => {
      if (Math.abs(window.scrollY - startScrollY) > 12) {
        setMobileMenuOpen(false);
      }
    };
    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (headerRef.current && target && !headerRef.current.contains(target)) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onOutsideClick, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onOutsideClick, true);
    };
  }, [mobileMenuOpen]);

  // Collapse desktop "More" popover on Escape or outside click
  useEffect(() => {
    if (!moreMenuOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoreMenuOpen(false);
        moreButtonRef.current?.focus();
      }
    };
    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (moreMenuRef.current && target && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onOutsideClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onOutsideClick);
    };
  }, [moreMenuOpen]);

  const unreadAlertsCount = useMemo(() => {
    if (!authHydrated || followedBrands.length === 0) return 0;
    const alerts = computeFollowedAlerts(
      INITIAL_LIVE_FEED.items || [],
      ARTICLES,
      followedBrands,
      lastAlertsSeenAt,
      brandFollowedAt
    );
    return alerts.filter((a) => a.isUnread).length;
  }, [authHydrated, followedBrands, lastAlertsSeenAt, brandFollowedAt]);

  const isLiveActive = pathname === "/live" || pathname.startsWith("/live/");
  const isSpecialsActive = pathname === "/specials" || pathname.startsWith("/specials/");
  const isTrackersActive = pathname === "/trackers" || pathname.startsWith("/trackers/");
  const isDealsActive = pathname === "/deals" || pathname.startsWith("/deals/");
  const isPollsActive = pathname === "/polls" || pathname.startsWith("/polls/");
  const isOriginalsActive = pathname === "/reviews" || pathname.startsWith("/reviews/");
  const isBrandsActive = pathname === "/brands" || pathname.startsWith("/brands/");
  const isMapActive = pathname === "/map" || pathname.startsWith("/map/");
  const isCrossoversActive = pathname === "/crossovers" || pathname.startsWith("/crossovers/");
  const isTasteActive = pathname === "/taste" || pathname.startsWith("/taste/");
  const isNewsletterActive = pathname === "/newsletter" || pathname.startsWith("/newsletter/");
  const isMoreActive =
    isSpecialsActive ||
    isMapActive ||
    isPollsActive ||
    isCrossoversActive ||
    isTasteActive ||
    isNewsletterActive;

  const navLinkClass = (active: boolean) =>
    active
      ? "px-3 py-1.5 rounded-lg text-[13.5px] font-bold bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-2xs"
      : "px-3 py-1.5 rounded-lg text-[13.5px] font-semibold text-[var(--header-text-muted)] hover:text-[var(--header-text)] hover:bg-[var(--header-hover)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap";

  const moreItemClass = (active: boolean) =>
    active
      ? "flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-bold bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] transition-colors"
      : "flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors";

  const mobileLinkClass = (active: boolean) =>
    active
      ? "px-3 py-2 rounded-lg font-bold bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] inline-flex items-center gap-1.5"
      : "px-3 py-2 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5";

  const handleAccountClick = () => {
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
    if (user || hasGuestSaved) {
      if (unreadAlertsCount > 0) {
        setDrawerTab("alerts");
      } else if (followedBrands.length === 0 && guestSavedTastesCount > 0) {
        setDrawerTab("ratings");
      } else {
        setDrawerTab("brands");
      }
      setDrawerOpen(true);
    } else {
      void signInWithGoogleEmailOnly({
        actionLabel: "follow brands & get drop alerts",
      });
    }
  };

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-30 border-b border-[var(--header-border)] bg-[var(--bg-header)] shadow-sm"
      >
        {/* Signature house uniform top accent bar */}
        <div className="uniform-top-bar" aria-hidden="true" />

        {/* Clean editorial masthead bar on both mobile and desktop */}
        <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-3">
          <div data-track-section="header_brand" className="flex items-center min-w-0 shrink-0">
            <Link
              href="/"
              onClick={() => {
                setMobileMenuOpen(false);
                setMoreMenuOpen(false);
              }}
              className="group flex items-center gap-1.5 sm:gap-2 focus:outline-none"
            >
              <BrandBiteMark className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 drop-shadow-xs group-hover:scale-105 transition-transform" />
              <span className="text-lg sm:text-[22px] font-black tracking-tight leading-none text-[var(--header-text)] whitespace-nowrap">
                BRAND<span className="text-[var(--header-accent)]">BITE</span>
              </span>
            </Link>
          </div>

          {/* Desktop inline nav — 5 core typographic links + More dropdown */}
          <nav
            aria-label="Primary navigation"
            data-track-section="header_nav"
            className="hidden lg:flex items-center gap-1 xl:gap-1.5 shrink-0"
          >
            <Link
              href="/live"
              aria-current={isLiveActive ? "page" : undefined}
              className={navLinkClass(isLiveActive)}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isLiveActive ? "bg-white" : "bg-emerald-400"
                }`}
                aria-hidden="true"
              />
              Live
            </Link>
            <Link
              href="/deals"
              aria-current={isDealsActive ? "page" : undefined}
              className={navLinkClass(isDealsActive)}
            >
              Deals
            </Link>
            <Link
              href="/reviews"
              aria-current={isOriginalsActive ? "page" : undefined}
              className={navLinkClass(isOriginalsActive)}
            >
              Originals
            </Link>
            <Link
              href="/trackers"
              aria-current={isTrackersActive ? "page" : undefined}
              className={navLinkClass(isTrackersActive)}
            >
              Trackers
            </Link>
            <Link
              href="/brands"
              aria-current={isBrandsActive ? "page" : undefined}
              className={navLinkClass(isBrandsActive)}
            >
              Brands
            </Link>

            <div ref={moreMenuRef} className="relative">
              <button
                ref={moreButtonRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={moreMenuOpen}
                aria-controls="desktop-more-menu"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                className={`${navLinkClass(isMoreActive)} cursor-pointer`}
              >
                <span>More</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    moreMenuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {moreMenuOpen && (
                <div
                  id="desktop-more-menu"
                  role="menu"
                  aria-label="More sections"
                  data-track-section="header_more"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-xl z-40"
                >
                  <Link
                    href="/specials"
                    role="menuitem"
                    aria-current={isSpecialsActive ? "page" : undefined}
                    onClick={() => setMoreMenuOpen(false)}
                    className={moreItemClass(isSpecialsActive)}
                  >
                    <Flame
                      className={`w-4 h-4 shrink-0 ${
                        isSpecialsActive ? "text-white" : "text-[var(--accent-brand)]"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Specials On Now</span>
                  </Link>
                  <Link
                    href="/map"
                    role="menuitem"
                    aria-current={isMapActive ? "page" : undefined}
                    onClick={() => setMoreMenuOpen(false)}
                    className={moreItemClass(isMapActive)}
                  >
                    <Globe
                      className={`w-4 h-4 shrink-0 ${
                        isMapActive ? "text-white" : "text-sky-500"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Global Map</span>
                  </Link>
                  <Link
                    href="/polls"
                    role="menuitem"
                    aria-current={isPollsActive ? "page" : undefined}
                    onClick={() => setMoreMenuOpen(false)}
                    className={moreItemClass(isPollsActive)}
                  >
                    <BarChart3
                      className={`w-4 h-4 shrink-0 ${
                        isPollsActive ? "text-white" : "text-[var(--accent-brand)]"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Weekly Polls</span>
                  </Link>
                  <Link
                    href="/crossovers"
                    role="menuitem"
                    aria-current={isCrossoversActive ? "page" : undefined}
                    onClick={() => setMoreMenuOpen(false)}
                    className={moreItemClass(isCrossoversActive)}
                  >
                    <Shuffle
                      className={`w-4 h-4 shrink-0 ${
                        isCrossoversActive ? "text-white" : "text-[var(--text-secondary)]"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Brand Crossovers</span>
                  </Link>
                  <Link
                    href="/taste"
                    role="menuitem"
                    aria-current={isTasteActive ? "page" : undefined}
                    onClick={() => setMoreMenuOpen(false)}
                    className={moreItemClass(isTasteActive)}
                  >
                    <Star
                      className={`w-4 h-4 shrink-0 ${
                        isTasteActive ? "text-white" : "text-amber-500"
                      }`}
                      aria-hidden="true"
                    />
                    <span>Taste Profile</span>
                  </Link>
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <Link
                    href="/newsletter"
                    role="menuitem"
                    aria-current={isNewsletterActive ? "page" : undefined}
                    onClick={() => setMoreMenuOpen(false)}
                    className={
                      isNewsletterActive
                        ? moreItemClass(true)
                        : "flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                    }
                  >
                    <Mail
                      className={`w-4 h-4 shrink-0 ${
                        isNewsletterActive ? "text-white" : "text-[var(--accent-brand)]"
                      }`}
                      aria-hidden="true"
                    />
                    <span>The Weekly Bite</span>
                  </Link>
                </div>
              )}
            </div>
          </nav>

          {/* Right utility controls: Compact Account / Alerts pill + Desktop ThemeToggle + Mobile menu */}
          <div data-track-section="header_controls" className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleAccountClick}
              aria-label={
                user
                  ? `Open My BrandBite (${user.handle})${unreadAlertsCount > 0 ? `, ${unreadAlertsCount} unread drop alerts` : ""}`
                  : hasGuestSaved
                  ? `Open My BrandBite (${followedBrands.length} followed, ${guestSavedTastesCount} saved tastes)`
                  : "Sign in to follow brands and get drop alerts"
              }
              className={`relative inline-flex items-center justify-center gap-1.5 h-9 rounded-xl border px-2.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                !authHydrated
                  ? "bb-auth-btn-pending border-[var(--header-cta-bg)] bg-[var(--header-cta-bg)] hover:bg-[var(--header-cta-hover)] text-[var(--header-cta-text)] shadow-2xs"
                  : user
                  ? "border-[var(--header-control-border)] bg-[var(--header-control-bg)] hover:border-[var(--header-accent)] text-[var(--header-text)]"
                  : hasGuestSaved
                  ? "border-[var(--header-accent)]/60 bg-[var(--header-control-bg)] hover:border-[var(--header-accent)] text-[var(--header-text)]"
                  : "border-[var(--header-cta-bg)] bg-[var(--header-cta-bg)] hover:bg-[var(--header-cta-hover)] text-[var(--header-cta-text)] shadow-2xs"
              }`}
            >
              {!authHydrated ? (
                <>
                  <span className="bb-auth-pre-out inline-flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Sign In</span>
                  </span>
                  <span
                    className="bb-auth-pre-in items-center gap-1.5"
                    aria-hidden="true"
                  >
                    <span className="w-[22px] h-[22px] rounded-full bg-[var(--header-hover)] border border-[var(--header-control-border)] shrink-0" />
                    <Bell className="w-3.5 h-3.5 shrink-0 text-[var(--header-text-muted)]" />
                  </span>
                  <span
                    className="bb-auth-pre-saved items-center gap-1.5"
                    aria-hidden="true"
                  >
                    <Star className="w-3.5 h-3.5 text-[var(--header-accent)] fill-current shrink-0" />
                    <span className="hidden sm:inline">Saved</span>
                  </span>
                </>
              ) : user ? (
                <>
                  <PseudonymAvatar
                    seed={user.avatarSeed}
                    name={user.handle}
                    size={22}
                  />
                  <Bell
                    className={`w-3.5 h-3.5 shrink-0 ${
                      unreadAlertsCount > 0
                        ? "text-[var(--header-accent)]"
                        : "text-[var(--header-text-muted)]"
                    }`}
                    aria-hidden="true"
                  />
                  {unreadAlertsCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[16px] h-4 rounded-full bg-[var(--header-cta-bg)] px-1 text-[10px] font-black leading-none text-[var(--header-cta-text)]">
                      {unreadAlertsCount > 9 ? "9+" : unreadAlertsCount}
                    </span>
                  )}
                </>
              ) : hasGuestSaved ? (
                <>
                  <Star
                    className="w-3.5 h-3.5 text-[var(--header-accent)] fill-current shrink-0"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Saved</span>
                  {unreadAlertsCount > 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-[var(--header-cta-bg)] px-1 text-[10px] font-black leading-none text-[var(--header-cta-text)]">
                      {unreadAlertsCount > 9 ? "9+" : unreadAlertsCount}
                    </span>
                  ) : guestSavedTastesCount > 0 && followedBrands.length === 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-[var(--header-accent)]/20 px-1 text-[10px] font-black leading-none text-[var(--header-accent)]">
                      {guestSavedTastesCount > 9 ? "9+" : guestSavedTastesCount}
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Sign In</span>
                </>
              )}
            </button>

            <ThemeToggle className="hidden lg:inline-flex" />

            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center rounded-xl border border-[var(--header-control-border)] bg-[var(--header-control-bg)] hover:bg-[var(--header-hover)] p-2 text-[var(--header-text)] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible compact mobile menu overlay */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            data-track-section="mobile_nav"
            className="lg:hidden absolute inset-x-0 top-full border-t border-b border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 space-y-2.5 shadow-lg"
          >
            <div className="grid grid-cols-2 gap-1.5 text-sm font-semibold">
              <Link
                href="/live"
                aria-current={isLiveActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isLiveActive)}
              >
                <Radio className={`w-4 h-4 ${isLiveActive ? "text-white" : "text-emerald-600"}`} aria-hidden="true" />
                Live Feed
              </Link>
              <Link
                href="/deals"
                aria-current={isDealsActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isDealsActive)}
              >
                <Tag
                  className={`w-4 h-4 ${isDealsActive ? "text-white" : "text-amber-500"}`}
                  aria-hidden="true"
                />
                Deals &amp; Codes
              </Link>
              <Link
                href="/reviews"
                aria-current={isOriginalsActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isOriginalsActive)}
              >
                <Sparkles className={`w-4 h-4 ${isOriginalsActive ? "text-white" : "text-[var(--accent-brand)]"}`} aria-hidden="true" />
                Originals
              </Link>
              <Link
                href="/trackers"
                aria-current={isTrackersActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isTrackersActive)}
              >
                <ListChecks
                  className={`w-4 h-4 ${isTrackersActive ? "text-white" : "text-[var(--accent-brand)]"}`}
                  aria-hidden="true"
                />
                Menu Trackers
              </Link>
              <Link
                href="/brands"
                aria-current={isBrandsActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isBrandsActive)}
              >
                <BookOpen className={`w-4 h-4 ${isBrandsActive ? "text-white" : "text-[var(--text-secondary)]"}`} aria-hidden="true" />
                Brands A–Z
              </Link>
              <Link
                href="/specials"
                aria-current={isSpecialsActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isSpecialsActive)}
              >
                <Flame className={`w-4 h-4 ${isSpecialsActive ? "text-white" : "text-[var(--accent-brand)]"}`} aria-hidden="true" />
                Specials On Now
              </Link>
              <Link
                href="/map"
                aria-current={isMapActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isMapActive)}
              >
                <Globe className={`w-4 h-4 ${isMapActive ? "text-white" : "text-sky-500"}`} aria-hidden="true" />
                Global Map
              </Link>
              <Link
                href="/polls"
                aria-current={isPollsActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isPollsActive)}
              >
                <BarChart3 className={`w-4 h-4 ${isPollsActive ? "text-white" : "text-[var(--accent-brand)]"}`} aria-hidden="true" />
                Weekly Polls
              </Link>
              <Link
                href="/crossovers"
                aria-current={isCrossoversActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isCrossoversActive)}
              >
                <Shuffle className={`w-4 h-4 ${isCrossoversActive ? "text-white" : "text-[var(--text-secondary)]"}`} aria-hidden="true" />
                Crossovers
              </Link>
              <Link
                href="/taste"
                aria-current={isTasteActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={mobileLinkClass(isTasteActive)}
              >
                <Star className={`w-4 h-4 ${isTasteActive ? "text-white" : "text-amber-500"}`} aria-hidden="true" />
                Taste Profile
              </Link>
              <Link
                href="/newsletter"
                aria-current={isNewsletterActive ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={
                  isNewsletterActive
                    ? `col-span-2 ${mobileLinkClass(true)}`
                    : "col-span-2 px-3 py-2 rounded-lg font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5"
                }
              >
                <Mail
                  className={`w-4 h-4 ${
                    isNewsletterActive ? "text-white" : "text-[var(--accent-brand)]"
                  }`}
                  aria-hidden="true"
                />
                The Weekly Bite — Free Newsletter
              </Link>
            </div>
            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <ThemeToggle variant="menu-row" />
            </div>
          </nav>
        )}
      </header>

      <MyBrandBiteDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        user={user}
        onClose={() => setDrawerOpen(false)}
      />
    </>
  );
}
