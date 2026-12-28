"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  ArrowRight,
  Share2,
  Eye,
} from "lucide-react";
import {
  BrandPoll,
  formatPollStatusLabel,
  isPollClosed,
} from "@/data/polls";
import {
  PollTally,
  fetchPollResults,
  readLocalPollVotes,
  submitPollVote,
} from "@/lib/polls";
import { AUTH_CHANGED_EVENT, readGoogleSession } from "@/lib/google-auth";
import { showCopyToast } from "@/components/CopyToastHost";
import { recordShareClick } from "@/lib/telemetry";
import { BrandLogo } from "@/components/BrandLogo";

interface PollCardProps {
  poll: BrandPoll;
  compact?: boolean;
  stackedOptions?: boolean;
  showAllPollsLink?: boolean;
  externalTally?: PollTally;
  externalUserVote?: string | null;
  skipSelfFetch?: boolean;
  onVoted?: (pollId: string, optionId: string, tally: PollTally) => void;
}

export function PollCard({
  poll,
  compact = false,
  stackedOptions = false,
  showAllPollsLink = false,
  externalTally,
  externalUserVote,
  skipSelfFetch = false,
  onVoted,
}: PollCardProps) {
  const [tally, setTally] = useState<PollTally>(
    externalTally || { total: 0, counts: {} }
  );
  const [selectedOption, setSelectedOption] = useState<string | null>(
    externalUserVote ?? null
  );
  const [peekResults, setPeekResults] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.parse(poll.publishedAt) || 0);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [brokenOptImgs, setBrokenOptImgs] = useState<Set<string>>(() => new Set());

  // Sync real clock, auth status, and local cached vote after mount
  useEffect(() => {
    setNowMs(Date.now());
    const syncAuth = () => setIsSignedIn(Boolean(readGoogleSession()?.idToken));
    syncAuth();
    const localVotes = readLocalPollVotes();
    if (localVotes[poll.id]) {
      setSelectedOption((prev) => prev || localVotes[poll.id]);
    }
    window.addEventListener(AUTH_CHANGED_EVENT, syncAuth);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, syncAuth);
  }, [poll.id]);

  // Sync external batch-fetched tallies if provided by parent hub
  useEffect(() => {
    if (externalTally) {
      setTally(externalTally);
    }
  }, [externalTally]);

  useEffect(() => {
    if (externalUserVote !== undefined && externalUserVote !== null) {
      setSelectedOption(externalUserVote);
    }
  }, [externalUserVote]);

  // Self-fetch when mounted standalone (e.g. homepage widget or article embed)
  useEffect(() => {
    if (skipSelfFetch) return;
    let cancelled = false;
    fetchPollResults([poll.id]).then(({ results, userVotes }) => {
      if (cancelled) return;
      if (results[poll.id]) {
        setTally(results[poll.id]);
      }
      if (userVotes[poll.id]) {
        setSelectedOption(userVotes[poll.id]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [poll.id, skipSelfFetch, isSignedIn]);

  const closed = isPollClosed(poll, nowMs || Date.parse(poll.publishedAt));
  const status = formatPollStatusLabel(poll, nowMs);
  const canSwitchVote = !closed && isSignedIn;
  const isLocked = closed || (Boolean(selectedOption) && !canSwitchVote);
  const showBars = Boolean(selectedOption) || peekResults || closed;

  const maxVotes = poll.options.reduce(
    (max, opt) => Math.max(max, tally.counts[opt.id] || 0),
    0
  );

  const handleVote = async (optionId: string) => {
    if (isLocked || submittingId || optionId === selectedOption) return;

    setErrorMsg(null);
    setSubmittingId(optionId);

    // Optimistic update (supports both first vote and signed-in vote switch)
    const prevSelected = selectedOption;
    const prevTally = tally;
    const nextCounts = { ...tally.counts };
    if (prevSelected && nextCounts[prevSelected]) {
      nextCounts[prevSelected] = Math.max(0, nextCounts[prevSelected] - 1);
    }
    nextCounts[optionId] = (nextCounts[optionId] || 0) + 1;
    const nextTotal = prevSelected ? tally.total : tally.total + 1;

    setSelectedOption(optionId);
    setTally({ total: nextTotal, counts: nextCounts });

    const res = await submitPollVote(poll.id, optionId);
    setSubmittingId(null);

    if (!res.ok) {
      setSelectedOption(prevSelected);
      setTally(prevTally);
      setErrorMsg(res.error || "Could not save your vote.");
      return;
    }

    const lockedOptionId = res.optionId || optionId;
    const freshTally: PollTally = {
      total: res.total ?? nextTotal,
      counts: res.counts ?? nextCounts,
    };
    setSelectedOption(lockedOptionId);
    setTally(freshTally);
    onVoted?.(poll.id, lockedOptionId, freshTally);
  };

  const handleShare = async () => {
    const shareUrl = `https://eatbrandbite.com/polls#${poll.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showCopyToast("Poll link copied!");
    } catch {
      showCopyToast(shareUrl);
    }
    recordShareClick({ path: `/polls#${poll.id}`, channel: "poll_share" });
  };

  return (
    <section
      id={poll.id}
      aria-labelledby={`poll-title-${poll.id}`}
      className={`h-full flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs overflow-hidden scroll-mt-24 ${
        poll.kind === "weekly" ? "border-l-4 border-l-[var(--accent-brand)]" : ""
      }`}
    >
      <div className={`flex-1 flex flex-col justify-between ${compact ? "p-3.5 sm:p-4 space-y-2.5" : "p-5 sm:p-6 space-y-4"}`}>
        {/* Top meta row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-brand)]/12 text-[var(--accent-brand)] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
              <BarChart3 className="w-3 h-3 shrink-0" aria-hidden="true" />
              {poll.badge}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                status.closed
                  ? "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                  : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              {status.text}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!showBars && !closed && (
              <button
                type="button"
                onClick={() => setPeekResults(true)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Eye className="w-3 h-3" aria-hidden="true" />
                Results
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              aria-label={`Copy link to poll: ${poll.question}`}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <Share2 className="w-3 h-3" aria-hidden="true" />
              Share
            </button>
          </div>
        </div>

        {/* Question + subtitle */}
        <div className="space-y-1">
          <h3
            id={`poll-title-${poll.id}`}
            className={`font-black text-[var(--text-primary)] leading-snug ${
              compact ? "text-base sm:text-lg" : "text-xl sm:text-2xl"
            }`}
          >
            {poll.question}
          </h3>
          {poll.subtitle && !compact && (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {poll.subtitle}
            </p>
          )}
        </div>

        {/* Options list */}
        <div
          className={
            compact && !stackedOptions
              ? "grid grid-cols-1 sm:grid-cols-2 gap-2"
              : "space-y-2"
          }
          role="radiogroup"
          aria-labelledby={`poll-title-${poll.id}`}
        >
          {poll.options.map((opt) => {
            const count = tally.counts[opt.id] || 0;
            const pct =
              tally.total > 0 ? Math.round((count / tally.total) * 100) : 0;
            const isPicked = selectedOption === opt.id;
            const isLeader = showBars && tally.total > 0 && count === maxVotes && count > 0;

            const isOptionDisabled = isLocked || isPicked || Boolean(submittingId);

            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isPicked}
                disabled={isOptionDisabled}
                onClick={() => handleVote(opt.id)}
                className={`relative w-full text-left rounded-xl border overflow-hidden transition-all ${
                  isOptionDisabled ? "cursor-default" : "cursor-pointer"
                } ${
                  isPicked
                    ? "border-[var(--accent-brand)] ring-1 ring-[var(--accent-brand)]/30 bg-[var(--bg-surface)]"
                    : isLocked
                    ? "border-[var(--border-subtle)] bg-[var(--bg-muted-card)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)]/70"
                }`}
              >
                {/* Live percentage fill bar */}
                {showBars && (
                  <span
                    aria-hidden="true"
                    style={{ width: `${pct}%` }}
                    className={`absolute inset-y-0 left-0 transition-all duration-500 ease-out ${
                      isPicked
                        ? "bg-[var(--accent-brand)]/18"
                        : isLeader
                        ? "bg-[var(--accent-brand)]/10"
                        : "bg-[var(--bg-subtle)]"
                    }`}
                  />
                )}

                <span
                  className={`relative z-10 flex items-center justify-between gap-2 ${
                    compact ? "px-3 py-2" : "px-3.5 py-2.5"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {opt.image && !brokenOptImgs.has(opt.id) ? (
                      <span className="w-14 h-11 sm:w-16 sm:h-12 rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-white dark:bg-zinc-900 shrink-0 shadow-2xs flex items-center justify-center">
                        <img
                          src={opt.image}
                          alt={opt.label}
                          loading="lazy"
                          decoding="async"
                          onError={() =>
                            setBrokenOptImgs((prev) => {
                              const next = new Set(prev);
                              next.add(opt.id);
                              return next;
                            })
                          }
                          className={`w-full h-full ${
                            /\.png(\?|$)/i.test(opt.image) &&
                            /(?:girlscouts|benjerry|chick-fil-a|dairyqueen|haagen)/i.test(opt.image)
                              ? "object-contain p-0.5"
                              : "object-cover"
                          }`}
                        />
                      </span>
                    ) : opt.brandSlug ? (
                      <BrandLogo
                        slug={opt.brandSlug}
                        name={opt.label}
                        size="md"
                      />
                    ) : opt.emoji ? (
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        {opt.emoji}
                      </span>
                    ) : null}
                    <span
                      className={`font-bold leading-snug ${
                        compact ? "text-xs sm:text-sm" : "text-sm"
                      } ${
                        isPicked
                          ? "text-[var(--accent-brand)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {opt.label}
                    </span>
                    {isPicked && (
                      <CheckCircle2
                        className="w-4 h-4 shrink-0 text-[var(--accent-brand)]"
                        aria-label="Your vote"
                      />
                    )}
                  </span>

                  {showBars && (
                    <span className="shrink-0 flex items-baseline gap-1.5 tabular-nums">
                      <span
                        className={`font-black ${
                          compact ? "text-xs" : "text-sm"
                        } ${
                          isPicked || isLeader
                            ? "text-[var(--accent-brand)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {pct}%
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        ({count})
                      </span>
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <p className="text-xs font-semibold text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}

        {/* Footer */}
        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[var(--text-primary)] tabular-nums">
              {tally.total === 1 ? "1 vote" : `${tally.total.toLocaleString()} votes`}
            </span>
            <span>•</span>
            <span>
              {closed
                ? "Poll closed"
                : selectedOption
                ? isSignedIn
                  ? "Signed in · click another option to switch your vote"
                  : "Vote locked · sign in to change your vote"
                : "1 vote per poll — no sign-in needed"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {poll.relatedHref && poll.relatedLabel && !compact && (
              <Link
                href={poll.relatedHref}
                className="font-bold text-[var(--text-primary)] hover:text-[var(--accent-brand)] inline-flex items-center gap-0.5"
              >
                {poll.relatedLabel}
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </Link>
            )}
            {showAllPollsLink && (
              <Link
                href="/polls"
                className="font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-0.5"
              >
                All Polls
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
