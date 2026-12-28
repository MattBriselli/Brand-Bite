"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Flame,
  Trophy,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Share2,
} from "lucide-react";
import { POLLS, isPollClosed, type BrandPoll, type PollKind } from "@/data/polls";
import { PollTally, fetchPollResults, readLocalPollVotes } from "@/lib/polls";
import { PollCard } from "@/components/PollCard";
import { CopyableTitle } from "@/components/CopyableTitle";
import { BrandLogo } from "@/components/BrandLogo";
import { showCopyToast } from "@/components/CopyToastHost";
import { AUTH_CHANGED_EVENT } from "@/lib/google-auth";
import { recordShareClick } from "@/lib/telemetry";

const SEGMENT_COLORS = [
  "bg-[var(--accent-brand)]",
  "bg-amber-500/80",
  "bg-emerald-500/70",
  "bg-sky-500/70",
  "bg-violet-500/70",
  "bg-[var(--border-strong)]",
];

function PastPollTrophyCard({
  poll,
  tally,
  userVote,
}: {
  poll: BrandPoll;
  tally?: PollTally;
  userVote?: string | null;
}) {
  const [expanded, setExpanded] = useState(false);

  const total = tally?.total || 0;
  const ranked = useMemo(() => {
    const counts = tally?.counts || {};
    return [...poll.options]
      .map((opt) => {
        const votes = counts[opt.id] || 0;
        const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
        return { ...opt, votes, pct };
      })
      .sort((a, b) => b.votes - a.votes);
  }, [poll.options, tally, total]);

  const topVotes = ranked[0]?.votes || 0;
  const winners = topVotes > 0 ? ranked.filter((o) => o.votes === topVotes) : [];
  const winner = winners[0] || null;
  const isTie = winners.length > 1;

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
    <article
      id={poll.id}
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-xs scroll-mt-24 hover:border-[var(--border-strong)] transition-colors"
    >
      <div className="space-y-3">
        {/* Top metadata row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] px-2.5 py-0.5 uppercase tracking-wider font-extrabold">
              {poll.badge}
            </span>
            <span className="rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 px-2 py-0.5">
              Final
            </span>
          </div>
          <div className="flex items-center gap-2 text-[var(--text-secondary)]">
            <span className="tabular-nums">
              {total.toLocaleString()} {total === 1 ? "vote" : "votes"}
            </span>
            <button
              type="button"
              onClick={handleShare}
              aria-label={`Copy link to past poll: ${poll.question}`}
              className="p-1 rounded-md hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Question */}
        <h3 className="text-base font-black text-[var(--text-primary)] leading-snug">
          {poll.question}
        </h3>

        {/* Trophy Winner Spotlight */}
        {winner ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                <Trophy className="w-4 h-4" aria-hidden="true" />
              </span>
              {winner.image ? (
                <img
                  src={winner.image}
                  alt={winner.label}
                  loading="lazy"
                  decoding="async"
                  className="w-10 h-10 rounded-lg object-cover border border-[var(--border-subtle)] bg-white shrink-0 shadow-2xs"
                />
              ) : winner.brandSlug ? (
                <BrandLogo slug={winner.brandSlug} name={winner.label} size="sm" />
              ) : winner.emoji ? (
                <span className="text-base leading-none shrink-0" aria-hidden="true">
                  {winner.emoji}
                </span>
              ) : null}
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  {isTie ? `Tied Winner (${winners.length}-way)` : "Community Winner"}
                </p>
                <p className="text-sm font-black text-[var(--text-primary)] truncate">
                  {isTie ? winners.map((w) => w.label).join(" / ") : winner.label}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-lg font-black text-[var(--accent-brand)] tabular-nums">
                {winner.pct}%
              </span>
              {userVote === winner.id && (
                <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  Your pick
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            Poll closed with no votes recorded.
          </div>
        )}

        {/* Slim multi-segment proportional vote split bar */}
        {total > 0 && (
          <div
            className="h-2 w-full rounded-full overflow-hidden bg-[var(--bg-subtle)] flex gap-px"
            role="img"
            aria-label={`Vote split: ${ranked.map((r) => `${r.label} ${r.pct}%`).join(", ")}`}
          >
            {ranked.map((opt, idx) =>
              opt.votes > 0 ? (
                <span
                  key={opt.id}
                  style={{ width: `${Math.max(2, (opt.votes / total) * 100)}%` }}
                  title={`${opt.label}: ${opt.pct}% (${opt.votes})`}
                  className={SEGMENT_COLORS[idx % SEGMENT_COLORS.length]}
                />
              ) : null
            )}
          </div>
        )}

        {/* Expandable full ranked breakdown */}
        {expanded && (
          <div className="pt-1 space-y-1.5 border-t border-[var(--border-subtle)]">
            {ranked.map((opt, idx) => {
              const isPicked = userVote === opt.id;
              return (
                <div
                  key={opt.id}
                  className="relative rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] overflow-hidden px-2.5 py-1.5"
                >
                  <span
                    aria-hidden="true"
                    style={{ width: `${opt.pct}%` }}
                    className={`absolute inset-y-0 left-0 ${
                      idx === 0
                        ? "bg-[var(--accent-brand)]/15"
                        : "bg-[var(--bg-subtle)]"
                    }`}
                  />
                  <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 min-w-0 font-bold text-[var(--text-primary)]">
                      <span className="text-[10px] font-extrabold text-[var(--text-secondary)] w-4 shrink-0 tabular-nums">
                        #{idx + 1}
                      </span>
                      {opt.image ? (
                        <img
                          src={opt.image}
                          alt={opt.label}
                          loading="lazy"
                          decoding="async"
                          className="w-8 h-8 rounded-md object-cover border border-[var(--border-subtle)] bg-white shrink-0"
                        />
                      ) : opt.brandSlug ? (
                        <BrandLogo slug={opt.brandSlug} name={opt.label} size="sm" />
                      ) : opt.emoji ? (
                        <span className="shrink-0" aria-hidden="true">
                          {opt.emoji}
                        </span>
                      ) : null}
                      <span className="truncate">{opt.label}</span>
                      {isPicked && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 shrink-0 text-[var(--accent-brand)]"
                          aria-label="Your vote"
                        />
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums font-extrabold text-[var(--text-primary)]">
                      {opt.pct}%{" "}
                      <span className="font-semibold text-[var(--text-secondary)]">
                        ({opt.votes})
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Expand/collapse button */}
      <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent-brand)] hover:underline cursor-pointer"
        >
          {expanded ? (
            <>
              <span>Hide breakdown</span>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>View all {poll.options.length} results</span>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          )}
        </button>
        <span className="text-[11px] text-[var(--text-secondary)]">
          {poll.publishedFormatted}
        </span>
      </div>
    </article>
  );
}

export function PollsHubClient() {
  const [tallies, setTallies] = useState<Record<string, PollTally>>({});
  const [userVotes, setUserVotes] = useState<Record<string, string>>({});
  const [initialVotedIds, setInitialVotedIds] = useState<Set<string>>(() => new Set());
  const hasInteractedRef = React.useRef(false);
  const [archiveFilter, setArchiveFilter] = useState<"all" | PollKind>("all");
  const [visiblePastCount, setVisiblePastCount] = useState(8);
  const [nowMs, setNowMs] = useState<number>(() => {
    const latest = POLLS[0]?.publishedAt ? Date.parse(POLLS[0].publishedAt) : 0;
    return Number.isFinite(latest) ? latest : 0;
  });

  useEffect(() => {
    setNowMs(Date.now());
    const localVotes = readLocalPollVotes();
    setUserVotes(localVotes);
    setInitialVotedIds(new Set(Object.keys(localVotes)));

    const ids = POLLS.map((p) => p.id);
    if (ids.length === 0) return;

    let cancelled = false;
    const syncVotes = () => {
      fetchPollResults(ids).then(({ results, userVotes: votes }) => {
        if (cancelled) return;
        setTallies(results);
        if (Object.keys(votes).length > 0) {
          const merged = { ...readLocalPollVotes(), ...votes };
          setUserVotes(merged);
          if (!hasInteractedRef.current) {
            setInitialVotedIds((prev) => {
              const next = new Set(prev);
              for (const k of Object.keys(votes)) next.add(k);
              return next;
            });
          }
        }
      });
    };

    syncVotes();
    window.addEventListener(AUTH_CHANGED_EVENT, syncVotes);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, syncVotes);
    };
  }, []);

  const { activePolls, pastPolls } = useMemo(() => {
    const active: BrandPoll[] = [];
    const past: BrandPoll[] = [];
    for (const poll of POLLS) {
      if (isPollClosed(poll, nowMs)) {
        past.push(poll);
      } else {
        active.push(poll);
      }
    }
    // Surface unvoted open polls first on arrival without re-sorting mid-click
    const sortedActive = [...active].sort((a, b) => {
      const aVoted = initialVotedIds.has(a.id) ? 1 : 0;
      const bVoted = initialVotedIds.has(b.id) ? 1 : 0;
      if (aVoted !== bVoted) return aVoted - bVoted;
      const aFeatured = a.featured ? 0 : 1;
      const bFeatured = b.featured ? 0 : 1;
      if (aFeatured !== bFeatured) return aFeatured - bFeatured;
      return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
    return { activePolls: sortedActive, pastPolls: past };
  }, [nowMs, initialVotedIds]);

  const totalVotesCast = useMemo(
    () => Object.values(tallies).reduce((sum, t) => sum + (t?.total || 0), 0),
    [tallies]
  );

  const handleVoted = (pollId: string, optionId: string, tally: PollTally) => {
    hasInteractedRef.current = true;
    setTallies((prev) => ({ ...prev, [pollId]: tally }));
    setUserVotes((prev) => ({ ...prev, [pollId]: optionId }));
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1.5">
          <span className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent-brand)] inline-flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            Live Community Polls
          </span>
          <CopyableTitle
            as="h1"
            href="/polls"
            className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--text-primary)] leading-tight"
          >
            BrandBite Weekly Poll &amp; Matchups
          </CopyableTitle>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Vote on this week’s biggest fast-food drops, holiday menus, and snack showdowns — instant 1-click voting, live results, no sign-in required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-[var(--accent-brand)]/12 text-[var(--accent-brand)]">
            {activePolls.length} Open {activePolls.length === 1 ? "Poll" : "Polls"}
          </span>
          {totalVotesCast > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-primary)] tabular-nums">
              {totalVotesCast.toLocaleString()} Total Votes
            </span>
          )}
        </div>
      </header>

      {/* Active Polls */}
      {activePolls.length > 0 && (
        <section aria-labelledby="open-polls-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="open-polls-heading"
              className="text-base sm:text-lg font-black text-[var(--text-primary)] inline-flex items-center gap-1.5"
            >
              <Flame className="w-4 h-4 text-[var(--accent-brand)]" aria-hidden="true" />
              Open Right Now
            </h2>
            <Link
              href="/live"
              className="text-xs font-bold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
            >
              Back to Live Feed
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-5">
            {activePolls.map((poll) => (
              <PollCard
                key={poll.id}
                poll={poll}
                externalTally={tallies[poll.id]}
                externalUserVote={userVotes[poll.id] ?? null}
                skipSelfFetch
                onVoted={handleVoted}
              />
            ))}
          </div>
        </section>
      )}

      {/* Hall of Champions — Past Polls Archive */}
      {pastPolls.length > 0 && (() => {
        const hasWeekly = pastPolls.some((p) => p.kind === "weekly");
        const hasMatchup = pastPolls.some((p) => p.kind === "matchup");
        const filteredPast =
          archiveFilter === "all"
            ? pastPolls
            : pastPolls.filter((p) => p.kind === archiveFilter);
        const shownPast = filteredPast.slice(0, visiblePastCount);

        return (
          <section aria-labelledby="past-polls-heading" className="space-y-4 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
              <div className="space-y-0.5">
                <h2
                  id="past-polls-heading"
                  className="text-base sm:text-lg font-black text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Trophy className="w-4 h-4 text-amber-500" aria-hidden="true" />
                  Hall of Champions ({pastPolls.length})
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Final winners from past BrandBite Weekly Polls &amp; Matchups — tap any card for the full vote breakdown.
                </p>
              </div>

              {hasWeekly && hasMatchup && (
                <div className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 text-xs font-bold">
                  {(
                    [
                      ["all", "All"],
                      ["weekly", "Weekly Polls"],
                      ["matchup", "Matchups"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={archiveFilter === val}
                      onClick={() => {
                        setArchiveFilter(val);
                        setVisiblePastCount(8);
                      }}
                      className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        archiveFilter === val
                          ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {shownPast.map((poll) => (
                <PastPollTrophyCard
                  key={poll.id}
                  poll={poll}
                  tally={tallies[poll.id]}
                  userVote={userVotes[poll.id] ?? null}
                />
              ))}
            </div>

            {filteredPast.length > visiblePastCount && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setVisiblePastCount((c) => c + 8)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Show more past polls ({filteredPast.length - visiblePastCount} remaining)
                </button>
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}
