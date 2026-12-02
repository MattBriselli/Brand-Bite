"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, Flame, Archive, ArrowRight } from "lucide-react";
import { POLLS, isPollClosed } from "@/data/polls";
import { PollTally, fetchPollResults } from "@/lib/polls";
import { PollCard } from "@/components/PollCard";
import { CopyableTitle } from "@/components/CopyableTitle";

export function PollsHubClient() {
  const [tallies, setTallies] = useState<Record<string, PollTally>>({});
  const [userVotes, setUserVotes] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState<number>(() => {
    const latest = POLLS[0]?.publishedAt ? Date.parse(POLLS[0].publishedAt) : 0;
    return Number.isFinite(latest) ? latest : 0;
  });

  useEffect(() => {
    setNowMs(Date.now());
    const ids = POLLS.map((p) => p.id);
    if (ids.length === 0) return;

    let cancelled = false;
    fetchPollResults(ids).then(({ results, userVotes: votes }) => {
      if (cancelled) return;
      setTallies(results);
      setUserVotes(votes);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const { activePolls, pastPolls } = useMemo(() => {
    const active = [];
    const past = [];
    for (const poll of POLLS) {
      if (isPollClosed(poll, nowMs)) {
        past.push(poll);
      } else {
        active.push(poll);
      }
    }
    return { activePolls: active, pastPolls: past };
  }, [nowMs]);

  const totalVotesCast = useMemo(
    () => Object.values(tallies).reduce((sum, t) => sum + (t?.total || 0), 0),
    [tallies]
  );

  const handleVoted = (pollId: string, optionId: string, tally: PollTally) => {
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
          <span className="px-2.5 py-1 rounded-lg bg-[#c2410c]/12 text-[var(--accent-brand)]">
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

      {/* Past Polls Archive */}
      {pastPolls.length > 0 && (
        <section aria-labelledby="past-polls-heading" className="space-y-4 pt-2">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
            <h2
              id="past-polls-heading"
              className="text-base sm:text-lg font-black text-[var(--text-secondary)] inline-flex items-center gap-1.5"
            >
              <Archive className="w-4 h-4" aria-hidden="true" />
              Past Poll Results ({pastPolls.length})
            </h2>
          </div>

          <div className="space-y-4">
            {pastPolls.map((poll) => (
              <PollCard
                key={poll.id}
                poll={poll}
                externalTally={tallies[poll.id]}
                externalUserVote={userVotes[poll.id] ?? null}
                skipSelfFetch
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
