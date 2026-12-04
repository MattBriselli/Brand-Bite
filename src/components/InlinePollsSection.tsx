"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3 } from "lucide-react";
import {
  POLLS,
  getHomepagePolls,
  isPollClosed,
  type BrandPoll,
} from "@/data/polls";
import { PollTally, fetchPollResults } from "@/lib/polls";
import { PollCard } from "@/components/PollCard";

interface InlinePollsSectionProps {
  /** Optional brand slug to prioritize open polls mentioning that brand */
  brandSlug?: string;
  /** Maximum number of polls to display (defaults to 2) */
  limit?: number;
  /** Section heading text */
  heading?: string;
  /** Optional helper subtitle */
  subtitle?: string;
  /** Section id for anchor links */
  sectionId?: string;
}

function selectPollsForContext(
  referenceNowMs: number,
  limit: number,
  brandSlug?: string
): BrandPoll[] {
  const basePolls = getHomepagePolls(referenceNowMs, Math.max(limit, 2));
  if (!brandSlug) return basePolls.slice(0, limit);

  const normalizedSlug = brandSlug.toLowerCase();
  const openPolls = POLLS.filter((p) => !isPollClosed(p, referenceNowMs));
  const pool = openPolls.length > 0 ? openPolls : POLLS;

  const brandMatching = pool.filter((poll) =>
    poll.options.some(
      (opt) => opt.brandSlug && opt.brandSlug.toLowerCase() === normalizedSlug
    )
  );

  if (brandMatching.length === 0) {
    return basePolls.slice(0, limit);
  }

  const ordered: BrandPoll[] = [];
  for (const poll of [...brandMatching, ...basePolls]) {
    if (ordered.length >= limit) break;
    if (!ordered.some((p) => p.id === poll.id)) {
      ordered.push(poll);
    }
  }
  return ordered.slice(0, limit);
}

export function InlinePollsSection({
  brandSlug,
  limit = 2,
  heading = "Weekly Polls & Community Matchups",
  subtitle = "Cast a quick vote — live results, no sign-in required.",
  sectionId = "community-polls",
}: InlinePollsSectionProps) {
  const [nowMs, setNowMs] = useState<number>(0);
  const [tallies, setTallies] = useState<Record<string, PollTally>>({});
  const [userVotes, setUserVotes] = useState<Record<string, string>>({});

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  const polls = useMemo(
    () => selectPollsForContext(nowMs || Date.now(), limit, brandSlug),
    [nowMs, limit, brandSlug]
  );

  const pollIdsKey = polls.map((p) => p.id).join(",");

  useEffect(() => {
    if (polls.length === 0) return;
    let cancelled = false;
    fetchPollResults(polls.map((p) => p.id)).then(({ results, userVotes: votes }) => {
      if (cancelled) return;
      setTallies(results);
      setUserVotes(votes);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pollIdsKey]);

  if (polls.length === 0) return null;

  return (
    <section
      id={sectionId}
      aria-labelledby={`${sectionId}-heading`}
      className="space-y-4 pt-2"
    >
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
        <Link
          href="/polls"
          className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-brand)] hover:underline whitespace-nowrap"
        >
          View All Polls
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div
        className={
          polls.length >= 2
            ? "grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
            : ""
        }
      >
        {polls.map((poll) => (
          <PollCard
            key={poll.id}
            poll={poll}
            compact
            stackedOptions={polls.length >= 2}
            showAllPollsLink
            skipSelfFetch
            externalTally={tallies[poll.id]}
            externalUserVote={userVotes[poll.id] ?? null}
            onVoted={(pollId, optionId, freshTally) => {
              setTallies((prev) => ({ ...prev, [pollId]: freshTally }));
              setUserVotes((prev) => ({ ...prev, [pollId]: optionId }));
            }}
          />
        ))}
      </div>
    </section>
  );
}
