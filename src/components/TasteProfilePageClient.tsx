"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Check,
  Copy,
  LogIn,
  Share2,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { BRANDS } from "@/data/articles";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";
import { BrandLogo } from "@/components/BrandLogo";
import { DietaryPreferencesPicker } from "@/components/DietaryFilterBar";
import { FlavorDropAlertInline } from "@/components/FlavorDropAlertInline";
import { PseudonymAvatar } from "@/components/PseudonymAvatar";
import { SearchParamsSync } from "@/components/SearchParamsSync";
import { showCopyToast } from "@/components/CopyToastHost";
import {
  ShareableRatingsCardModal,
  type ShareCardRatingItem,
} from "@/components/ShareableRatingsCardModal";
import { recordShareClick } from "@/lib/telemetry";
import {
  AUTH_CHANGED_EVENT,
  readGoogleSession,
  signInWithGoogleEmailOnly,
  type GoogleUserSession,
} from "@/lib/google-auth";
import { toggleFollowBrand, usePersonalization } from "@/lib/personalization";
import {
  computeTasteProfile,
  computeTasteTwinOverlap,
  extractFlavorTags,
  fetchPublicTasteProfile,
  fetchTasteTwins,
  slugifyTasteHandle,
  useRatings,
  useTasteSignals,
  useWatchlist,
  type PublicTasteProfile,
  type TasteSignalsState,
  type TasteTwinMatch,
} from "@/lib/taste-profile";

const STARTER_TRACKERS = [
  { slug: "crumbl", name: "Crumbl" },
  { slug: "ben-and-jerrys", name: "Ben & Jerry's" },
  { slug: "popup-bagels", name: "PopUp Bagels" },
  { slug: "trader-joes", name: "Trader Joe's" },
];

export function TasteProfilePageClient() {
  const [urlSearch, setUrlSearch] = useState("");
  const targetHandleSlug = useMemo(() => {
    const params = new URLSearchParams(urlSearch);
    return slugifyTasteHandle(params.get("u") || "");
  }, [urlSearch]);

  const [user, setUser] = useState<GoogleUserSession | null>(null);
  const { followedBrands } = usePersonalization();
  const { ratingsList } = useRatings();
  const { watchlistList } = useWatchlist();
  const { signals: tasteSignals } = useTasteSignals();

  const [publicProfile, setPublicProfile] = useState<PublicTasteProfile | null>(null);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [publicNotFound, setPublicNotFound] = useState(false);
  const [twins, setTwins] = useState<TasteTwinMatch[]>([]);
  const [communityProfiles, setCommunityProfiles] = useState<TasteTwinMatch[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  const brandLookup = useMemo(() => {
    const map = new Map<string, (typeof BRANDS)[number]>();
    for (const b of BRANDS) map.set(b.slug.toLowerCase(), b);
    return map;
  }, []);

  const followedSet = useMemo(() => new Set(followedBrands), [followedBrands]);

  useEffect(() => {
    setUser(readGoogleSession());
    const onAuth = (e: Event) => {
      const detail = (e as CustomEvent<GoogleUserSession | null>).detail;
      setUser(detail ?? readGoogleSession());
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
  }, []);

  const isViewingSelf =
    !targetHandleSlug ||
    Boolean(user && slugifyTasteHandle(user.handle) === targetHandleSlug);

  // Fetch public profile when ?u=<handle> points to another BrandBite taster
  useEffect(() => {
    if (!targetHandleSlug || isViewingSelf) {
      setPublicProfile(null);
      setPublicNotFound(false);
      setLoadingPublic(false);
      return;
    }
    let active = true;
    setLoadingPublic(true);
    setPublicNotFound(false);
    fetchPublicTasteProfile(targetHandleSlug).then((prof) => {
      if (!active) return;
      setPublicProfile(prof);
      setPublicNotFound(!prof);
      setLoadingPublic(false);
    });
    return () => {
      active = false;
    };
  }, [targetHandleSlug, isViewingSelf]);

  // Fetch Taste Twins & active community profiles
  useEffect(() => {
    let active = true;
    fetchTasteTwins({
      followedBrands,
      ratingsList,
      watchlistList,
      mode: "directory",
    }).then(({ twins: t, profiles }) => {
      if (!active) return;
      setTwins(t);
      setCommunityProfiles(profiles);
    });
    return () => {
      active = false;
    };
  }, [followedBrands, ratingsList, watchlistList]);

  // Compute profile summary for whoever is being viewed (self vs shared handle)
  const activeFollowedSlugs = isViewingSelf
    ? followedBrands
    : publicProfile?.followedBrands || [];
  const activeRatings = isViewingSelf ? ratingsList : publicProfile?.ratings || [];
  const activeWatchlist = isViewingSelf ? watchlistList : publicProfile?.watchlist || [];
  const activeHandle = isViewingSelf
    ? user?.handle || "Your Taste Profile"
    : publicProfile?.handle || targetHandleSlug;
  const activeAvatarSeed = isViewingSelf
    ? user?.avatarSeed || null
    : publicProfile?.avatarSeed || null;

  // Synthesize tag affinity for a viewed public profile from their ratings & watchlist
  const activeSignals: TasteSignalsState = useMemo(() => {
    if (isViewingSelf) return tasteSignals;
    const tagAffinity: Record<string, number> = {};
    for (const r of activeRatings) {
      const weight = r.rating >= 4 ? 4 : 1;
      for (const t of extractFlavorTags(`${r.brand} ${r.label} ${r.category || ""}`)) {
        tagAffinity[t] = (tagAffinity[t] || 0) + weight;
      }
    }
    for (const w of activeWatchlist) {
      for (const t of extractFlavorTags(`${w.brand} ${w.name}`)) {
        tagAffinity[t] = (tagAffinity[t] || 0) + 3;
      }
    }
    return {
      brandAffinity: {},
      categoryAffinity: {},
      tagAffinity,
      recentViewedIds: [],
      totalInteractions: activeRatings.length + activeWatchlist.length,
      updatedAt: null,
    };
  }, [isViewingSelf, tasteSignals, activeRatings, activeWatchlist]);

  const profileSummary = useMemo(
    () =>
      computeTasteProfile({
        signals: activeSignals,
        ratingsList: activeRatings,
        watchlistList: activeWatchlist,
        followedBrandSlugs: activeFollowedSlugs,
        followedBrandNames: activeFollowedSlugs.map(
          (slug) => brandLookup.get(slug.toLowerCase())?.name || slug
        ),
        handle: isViewingSelf ? user?.handle || null : publicProfile?.handle || null,
      }),
    [
      activeSignals,
      activeRatings,
      activeWatchlist,
      activeFollowedSlugs,
      brandLookup,
      isViewingSelf,
      user?.handle,
      publicProfile?.handle,
    ]
  );

  // Taste Twin match score when viewing another user's profile
  const twinOverlap = useMemo(() => {
    if (isViewingSelf || !publicProfile) return null;
    return computeTasteTwinOverlap({
      viewerBrands: followedBrands,
      viewerRatings: ratingsList,
      viewerWatchlist: watchlistList,
      otherProfile: publicProfile,
    });
  }, [isViewingSelf, publicProfile, followedBrands, ratingsList, watchlistList]);

  const shareUrl = useMemo(() => {
    if (!isViewingSelf && publicProfile) {
      return `https://eatbrandbite.com/taste?u=${publicProfile.handleSlug}`;
    }
    if (user?.handle) {
      return `https://eatbrandbite.com/taste?u=${slugifyTasteHandle(user.handle)}`;
    }
    return "https://eatbrandbite.com/taste";
  }, [isViewingSelf, publicProfile, user?.handle]);

  const handleCopyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        recordShareClick({ path: "/taste", channel: "taste_copy_link" });
        setCopiedLink(true);
        showCopyToast("Copied Taste Profile link!");
        window.setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // Ignore clipboard failure
    }
  };

  const [shareCardModalOpen, setShareCardModalOpen] = useState(false);

  const shareCardItems = useMemo<ShareCardRatingItem[]>(
    () =>
      activeRatings
        .filter((r) => r.rating > 0)
        .sort((a, b) => b.rating - a.rating)
        .map((r) => ({
          name: r.label,
          brand: r.brand || undefined,
          rating: r.rating,
          note: r.note || undefined,
        })),
    [activeRatings]
  );

  const handleShareCard = () => {
    setShareCardModalOpen(true);
  };

  const renderBrandName = (slug: string) =>
    brandLookup.get(slug.toLowerCase())?.name ||
    slug
      .split("-")
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
      .join(" ");

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <SearchParamsSync onChange={setUrlSearch} />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to BrandBite
        </Link>
        {!isViewingSelf && (
          <Link
            href="/taste"
            className="text-[var(--accent-brand)] hover:underline"
          >
            View My Taste Profile →
          </Link>
        )}
      </div>

      {loadingPublic ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm font-bold text-[var(--text-secondary)]">
          Loading Taste Profile…
        </div>
      ) : publicNotFound ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
          <p className="text-lg font-black text-[var(--text-primary)]">
            Taste Profile not found
          </p>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            That handle doesn&apos;t have a public BrandBite profile yet. Build yours by following favorite brands and rating menus!
          </p>
          <Link
            href="/taste"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors"
          >
            Go to My Taste Profile →
          </Link>
        </div>
      ) : (
        <>
          {/* Hero Taste Profile Card */}
          <section className="rounded-2xl border border-[var(--accent-brand)]/35 bg-gradient-to-br from-[var(--accent-brand)]/10 via-[var(--bg-surface)] to-[var(--bg-muted-card)] p-5 sm:p-7 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                {activeAvatarSeed ? (
                  <PseudonymAvatar
                    seed={activeAvatarSeed}
                    name={activeHandle}
                    size={54}
                  />
                ) : (
                  <div className="w-13 h-13 rounded-2xl bg-[var(--accent-brand)]/15 text-2xl flex items-center justify-center shrink-0">
                    <span aria-hidden="true">{profileSummary.archetype.emoji}</span>
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {isViewingSelf ? "Your BrandBite Taste Profile" : "BrandBite Taste Profile"}
                    </span>
                    <span className="rounded-full bg-[var(--accent-brand)]/12 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--accent-brand)]">
                      {profileSummary.archetype.emoji} {profileSummary.archetype.title}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight leading-tight">
                    {activeHandle}
                  </h1>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-xl leading-relaxed">
                    {profileSummary.archetype.tagline}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleShareCard()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-3.5 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Share Card
                </button>
                {(user || !isViewingSelf) && (
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-3 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        Copied Link
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy Link
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {isViewingSelf && (
              <DietaryPreferencesPicker variant="drawer" />
            )}

            {/* Taste Twin Match Banner when comparing against another taster */}
            {!isViewingSelf && publicProfile && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  {twinOverlap && twinOverlap.matchPct > 0 ? (
                    <>
                      <p className="text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-200">
                        🤝 {twinOverlap.matchPct}% Taste Twin with {publicProfile.handle}!
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        {twinOverlap.sharedBrands.length > 0
                          ? `You both love ${twinOverlap.sharedBrands
                              .slice(0, 3)
                              .map(renderBrandName)
                              .join(", ")}`
                          : "Matching flavor tastes across your BrandBite log"}
                        {twinOverlap.sharedItems.length > 0
                          ? ` • Shared picks: ${twinOverlap.sharedItems.slice(0, 2).join(", ")}`
                          : ""}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-200">
                        Want to see your Taste Twin score with {publicProfile.handle}?
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        Follow a brand below or rate 2 menu items to unlock your live Taste Twin match %.
                      </p>
                    </>
                  )}
                </div>
                <Link
                  href="/brands/crumbl#menu-tracker"
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white transition-colors shrink-0"
                >
                  Rate Menus →
                </Link>
              </div>
            )}

            {/* Stats + Top Tastes Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex flex-wrap items-center gap-1.5">
                {profileSummary.topTags.length > 0 ? (
                  profileSummary.topTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]"
                    >
                      {tag}
                    </span>
                  ))
                ) : (
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Rate 2+ flavors or follow brands to unlock your Top Tastes
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {activeFollowedSlugs.length}
                  </strong>{" "}
                  brands
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {activeRatings.length}
                  </strong>{" "}
                  rated
                  {profileSummary.ratedCount > 0
                    ? ` (${profileSummary.avgRating.toFixed(1)}★)`
                    : ""}
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {activeWatchlist.length}
                  </strong>{" "}
                  watching
                </span>
              </div>
            </div>

            {/* Guest CTA to claim a public shareable handle */}
            {isViewingSelf && !user && (
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--text-secondary)] leading-snug">
                  Claim your free pseudonymous handle (zero real name or email shown) to get a shareable{" "}
                  <strong className="text-[var(--text-primary)]">Taste Profile link</strong> and sync across devices.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void signInWithGoogleEmailOnly({
                      actionLabel: "claim your shareable Taste Profile & sync across devices",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-3.5 py-1.5 text-xs font-extrabold text-white transition-colors cursor-pointer shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  Claim Shareable Link
                </button>
              </div>
            )}
          </section>

          {/* Inline Drop Alert Email Capture when viewing own watchlist */}
          {isViewingSelf && watchlistList.length > 0 && (
            <FlavorDropAlertInline watchedItems={watchlistList} />
          )}

          {/* Taste Twins & Community Tasters Section */}
          {(twins.length > 0 || communityProfiles.length > 0) && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--accent-brand)]" aria-hidden="true" />
                  <h2 className="text-base font-black text-[var(--text-primary)]">
                    {twins.length > 0 ? "Your Taste Twins" : "Community Tasters"}
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Pseudonymous — compare tastes &amp; discover new favorites
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(twins.length > 0 ? twins : communityProfiles.slice(0, 4)).map((p) => (
                  <Link
                    key={p.handleSlug}
                    href={`/taste?u=${encodeURIComponent(p.handleSlug)}`}
                    className="group rounded-xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-muted-card)] p-3.5 flex flex-col justify-between gap-2.5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PseudonymAvatar seed={p.avatarSeed} name={p.handle} size={34} />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--accent-brand)] truncate transition-colors">
                          {p.handle}
                        </p>
                        {p.matchPct > 0 ? (
                          <span className="inline-block rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                            🤝 {p.matchPct}% Taste Twin
                          </span>
                        ) : (
                          <p className="text-[10px] text-[var(--text-secondary)]">
                            {p.followedCount} brands • {p.ratedCount} rated
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-snug">
                      {p.sharedBrands.length > 0
                        ? `Both love ${p.sharedBrands.slice(0, 2).map(renderBrandName).join(" & ")}`
                        : p.topBrands.length > 0
                        ? `Tracks ${p.topBrands.slice(0, 2).map(renderBrandName).join(", ")}`
                        : "Active BrandBite taster"}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Two-Column Breakdown: Followed Brands + Watchlist & Tasting Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Followed Brands + Watchlist */}
            <div className="space-y-6">
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-3">
                <h2 className="text-base font-black text-[var(--text-primary)]">
                  Followed Brands ({activeFollowedSlugs.length})
                </h2>
                {activeFollowedSlugs.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {activeFollowedSlugs.map((slug) => {
                      const name = renderBrandName(slug);
                      const viewerFollows = followedSet.has(slug.toLowerCase());
                      return (
                        <div
                          key={slug}
                          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] pl-2 pr-2.5 py-1.5"
                        >
                          <Link
                            href={`/brands/${slug}`}
                            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors"
                          >
                            <BrandLogo slug={slug} name={name} size="sm" />
                            <span>{name}</span>
                          </Link>
                          {!isViewingSelf && !viewerFollows && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await toggleFollowBrand(slug);
                                if (res.following) {
                                  showCopyToast(`Following ${name}!`);
                                }
                              }}
                              className="rounded-md bg-[var(--accent-brand)]/12 hover:bg-[var(--accent-brand)] hover:text-white px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-brand)] transition-colors cursor-pointer"
                            >
                              + Follow
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No brands followed yet. Browse the{" "}
                    <Link
                      href="/brands"
                      className="font-bold text-[var(--accent-brand)] hover:underline"
                    >
                      {BRANDS.length}-brand directory →
                    </Link>
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-[var(--accent-brand)]" aria-hidden="true" />
                  <h2 className="text-base font-black text-[var(--text-primary)]">
                    Flavor Watchlist ({activeWatchlist.length})
                  </h2>
                </div>
                {activeWatchlist.length > 0 ? (
                  <div className="space-y-2">
                    {activeWatchlist.map((w) => {
                      const isSpecial = w.catalogId === "specials";
                      const liveItem = !isSpecial
                        ? BRAND_CATALOGS[w.brandSlug]?.items.find(
                            (i) => i.slug === w.flavorSlug
                          )
                        : null;
                      const status = liveItem?.status || w.statusAtSave;
                      const href = isSpecial
                        ? `/specials#${w.flavorSlug}`
                        : `/brands/${w.brandSlug}#menu-tracker`;
                      return (
                        <Link
                          key={w.key}
                          href={href}
                          className="block rounded-xl border border-[var(--border-subtle)] hover:border-[var(--accent-brand)] bg-[var(--bg-muted-card)] p-3 transition-colors"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
                              {w.brand}
                            </span>
                            {status === "new-drop" && (
                              <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                                On Menus Now!
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-extrabold text-[var(--text-primary)] mt-0.5">
                            {w.name}
                          </p>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Watch upcoming or vault flavors so you&apos;re alerted the moment they hit menus:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {STARTER_TRACKERS.map((m) => (
                        <Link
                          key={m.slug}
                          href={`/brands/${m.slug}#menu-tracker`}
                          className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-3 py-1 text-xs font-bold text-[var(--text-primary)] transition-colors"
                        >
                          Track {m.name} →
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* 1-5 Star Tasting Log */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                <h2 className="text-base font-black text-[var(--text-primary)]">
                  Tasting Log ({activeRatings.length})
                </h2>
              </div>

              {activeRatings.length > 0 ? (
                <div className="space-y-2.5">
                  {activeRatings.slice(0, 20).map((r) => (
                    <div
                      key={r.key}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/brands/${r.brandSlug}`}
                          className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] hover:underline"
                        >
                          {r.brand}
                        </Link>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3 h-3 ${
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
                      </div>
                      <p className="text-xs font-extrabold text-[var(--text-primary)]">
                        {r.label}
                      </p>
                      {r.note && (
                        <p className="text-xs text-[var(--text-secondary)] italic">
                          &ldquo;{r.note}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Rate menu items 1–5★ to sharpen your Taste Archetype and unlock Taste Twin matches.
                  </p>
                  <Link
                    href="/specials"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-3.5 py-2 text-xs font-extrabold text-white transition-colors"
                  >
                    Rate This Week&apos;s Specials →
                  </Link>
                </div>
              )}
            </section>
          </div>
        </>
      )}
      <ShareableRatingsCardModal
        open={shareCardModalOpen}
        onClose={() => setShareCardModalOpen(false)}
        eyebrow={profileSummary.archetype.title}
        title={`${activeHandle}'s Top Ratings`}
        subtitle={profileSummary.archetype.tagline}
        handle={activeHandle}
        items={shareCardItems}
        totalRatedCount={shareCardItems.length}
        footerUrl={shareUrl}
        fileSlug="taste-profile"
      />
    </div>
  );
}
