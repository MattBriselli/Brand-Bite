"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, RefreshCw } from "lucide-react";
import {
  POLLS,
  getOpenPolls,
  getPollById,
  selectPollsForVisitor,
  type BrandPoll,
} from "@/data/polls";
import {
  POLL_VOTED_EVENT,
  PollTally,
  fetchPollResults,
  readLocalPollVotes,
} from "@/lib/polls";
import { PollCard } from "@/components/PollCard";
import { usePersonalization } from "@/lib/personalization";
import { AUTH_CHANGED_EVENT } from "@/lib/google-auth";

interface InlinePollsSectionProps {
  /** Optional brand slug to prioritize open polls mentioning that brand */
  brandSlug?: string;
  /** Maximum number of polls to display (defaults to 2) */
  limit?: number;
  /** Section heading text (omit with hideHeader for bare homepage strip) */
  heading?: string;
  /** Optional helper subtitle */
  subtitle?: string;
  /** Section id for anchor links */
  sectionId?: string;
  /** Hide the top section header (used on homepage hero strip) */
  hideHeader?: boolean;
  /** On mobile, hide secondary polls past index 0 (used on homepage compact strip) */
  hideSecondaryOnMobile?: boolean;
}

const DETERMINISTIC_FALLBACK_NOW_MS = (() => {
  const latest = POLLS[0]?.publishedAt ? Date.parse(POLLS[0].publishedAt) : 0;
  return Number.isFinite(latest) ? latest : 0;
})();

export function InlinePollsSection({
  brandSlug,
  limit = 2,
  heading = "Weekly Polls & Community Matchups",
  subtitle = "Cast a quick vote — live results, no sign-in required.",
  sectionId = "community-polls",
  hideHeader = false,
  hideSecondaryOnMobile = false,
}: InlinePollsSectionProps) {
  const { followedBrands } = usePersonalization();
  const followedKey = followedBrands.join(",");
  const [nowMs, setNowMs] = useState<number>(DETERMINISTIC_FALLBACK_NOW_MS);
  const [hydrated, setHydrated] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [authVersion, setAuthVersion] = useState(0);
  const [tallies, setTallies] = useState<Record<string, PollTally>>({});
  const [userVotes, setUserVotes] = useState<Record<string, string>>({});
  const [displayedIds, setDisplayedIds] = useState<string[] | null>(null);
  const hasInteractedRef = useRef(false);

  // Track responsive lg breakpoint so mobile never skips poll #2 when hideSecondaryOnMobile is set
  useEffect(() => {
    if (!hideSecondaryOnMobile || typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [hideSecondaryOnMobile]);

  useEffect(() => {
    const onAuthChanged = () => setAuthVersion((v) => v + 1);
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, []);

  // Build deterministic SSR fallback before hydration
  const openPolls = useMemo(() => getOpenPolls(nowMs), [nowMs]);

  // On mount & when followed brands load, pick unvoted polls prioritizing brands the reader follows
  useEffect(() => {
    const currentNow = Date.now();
    setNowMs(currentNow);
    setHydrated(true);
    const localVotes = readLocalPollVotes();
    setUserVotes(localVotes);

    if (!hasInteractedRef.current) {
      const initialSelection = selectPollsForVisitor({
        referenceNowMs: currentNow,
        limit,
        brandSlug,
        followedBrands,
        votedPollIds: localVotes,
      });
      setDisplayedIds(initialSelection.polls.map((p) => p.id));
    }

    // Keep local votes in sync if user votes in another poll widget on the same page
    const onVotedEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ pollId?: string; optionId?: string }>).detail;
      if (detail?.pollId && detail?.optionId) {
        setUserVotes((prev) => ({ ...prev, [detail.pollId!]: detail.optionId! }));
      }
    };
    window.addEventListener(POLL_VOTED_EVENT, onVotedEvent);
    return () => window.removeEventListener(POLL_VOTED_EVENT, onVotedEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandSlug, limit, followedKey]);

  const polls: BrandPoll[] = useMemo(() => {
    if (displayedIds && displayedIds.length > 0) {
      const resolved = displayedIds
        .map((id) => getPollById(id))
        .filter((p): p is BrandPoll => Boolean(p));
      if (resolved.length > 0) return resolved;
    }
    return selectPollsForVisitor({
      referenceNowMs: nowMs,
      limit,
      brandSlug,
      followedBrands,
      votedPollIds: userVotes,
    }).polls;
  }, [displayedIds, nowMs, limit, brandSlug, followedBrands, userVotes]);

  // Single batched fetch across open polls (or closed fallback polls) so tallies + cross-device votes stay fresh
  const fetchIdsKey = useMemo(() => {
    const ids = openPolls.length > 0 ? openPolls.map((p) => p.id) : polls.map((p) => p.id);
    return ids.join(",");
  }, [openPolls, polls]);

  useEffect(() => {
    if (!hydrated || !fetchIdsKey) return;
    let cancelled = false;
    const ids = fetchIdsKey.split(",").filter(Boolean);

    fetchPollResults(ids).then(
      ({ results, userVotes: serverVotes }) => {
        if (cancelled) return;
        setTallies(results);

        if (Object.keys(serverVotes).length > 0) {
          const mergedVotes = { ...readLocalPollVotes(), ...serverVotes };
          setUserVotes(mergedVotes);

          // If the visitor hasn't clicked a poll yet on this view, refresh selection
          // so polls already voted on another device rotate out for fresh unvoted ones.
          if (!hasInteractedRef.current) {
            const refreshed = selectPollsForVisitor({
              referenceNowMs: nowMs,
              limit,
              brandSlug,
              followedBrands,
              votedPollIds: mergedVotes,
            });
            setDisplayedIds(refreshed.polls.map((p) => p.id));
          }
        }
      }
    );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, nowMs, fetchIdsKey, brandSlug, limit, followedKey, authVersion]);

  const visiblePolls = useMemo(
    () => (hideSecondaryOnMobile && !isDesktop ? polls.slice(0, 1) : polls),
    [hideSecondaryOnMobile, isDesktop, polls]
  );

  const displayedIdSet = useMemo(
    () => new Set(visiblePolls.map((p) => p.id)),
    [visiblePolls]
  );

  // Check if there are fresh unvoted open polls waiting off-screen
  const freshUnvotedWaiting = useMemo(() => {
    const { polls: nextCandidates } = selectPollsForVisitor({
      referenceNowMs: nowMs,
      limit: openPolls.length || 4,
      brandSlug,
      followedBrands,
      votedPollIds: userVotes,
      excludePollIds: displayedIdSet,
    });
    return nextCandidates.filter((p) => !userVotes[p.id]);
  }, [nowMs, openPolls.length, brandSlug, followedBrands, userVotes, displayedIdSet]);

  const hasVotedInDisplayed = visiblePolls.some((p) => Boolean(userVotes[p.id]));

  const handleLoadFreshPolls = () => {
    hasInteractedRef.current = true;
    const next = selectPollsForVisitor({
      referenceNowMs: Date.now(),
      limit,
      brandSlug,
      followedBrands,
      votedPollIds: userVotes,
      excludePollIds: displayedIdSet,
    });
    if (next.polls.length > 0) {
      setDisplayedIds(next.polls.map((p) => p.id));
    }
  };

  if (polls.length === 0) return null;

  return (
    <section
      id={sectionId}
      aria-labelledby={hideHeader ? undefined : `${sectionId}-heading`}
      aria-label={hideHeader ? "Weekly Polls and Community Matchups" : undefined}
      className={hideHeader ? "h-full flex flex-col gap-3" : "space-y-4 pt-2"}
    >
      {!hideHeader && (
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          <div className="space-y-0.5">
            <h2
              id={`${sectionId}-heading`}
              className="section-headline font-black text-[var(--text-primary)] inline-flex items-center gap-2"
            >
              <BarChart3
                className="w-5 h-5 text-[var(--accent-brand)] shrink-0"
                aria-hidden="true"
              />
              <span>{heading}</span>
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {hasVotedInDisplayed && freshUnvotedWaiting.length > 0 && (
              <button
                type="button"
                onClick={handleLoadFreshPolls}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-3 py-1 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>
                  Next Unvoted Poll{freshUnvotedWaiting.length > 1 ? ` (${freshUnvotedWaiting.length} left)` : ""}
                </span>
              </button>
            )}
            <Link
              href="/polls"
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-brand)] hover:underline whitespace-nowrap"
            >
              View All Polls
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      <div
        className={
          polls.length >= 2
            ? "grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
            : "flex-1 flex flex-col"
        }
      >
        {polls.map((poll, idx) => (
          <div
            key={poll.id}
            className={
              hideSecondaryOnMobile && idx > 0
                ? "hidden lg:flex lg:flex-col"
                : "flex-1 flex flex-col"
            }
          >
            <PollCard
              poll={poll}
              compact
              stackedOptions={polls.length >= 2}
              showAllPollsLink
              skipSelfFetch
              externalTally={tallies[poll.id]}
              externalUserVote={userVotes[poll.id] ?? null}
              onVoted={(pollId, optionId, freshTally) => {
                hasInteractedRef.current = true;
                setTallies((prev) => ({ ...prev, [pollId]: freshTally }));
                setUserVotes((prev) => ({ ...prev, [pollId]: optionId }));
              }}
            />
          </div>
        ))}
      </div>

      {hideHeader && hasVotedInDisplayed && freshUnvotedWaiting.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleLoadFreshPolls}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] px-3 py-1.5 text-xs font-extrabold text-[var(--text-primary)] shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
            <span>
              Show {freshUnvotedWaiting.length === 1 ? "1 more unvoted poll" : `next unvoted polls (${freshUnvotedWaiting.length} left)`}
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
