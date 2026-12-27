import generatedPollsData from "./generated-polls.json";

export type PollKind = "weekly" | "matchup" | "flash";

export interface PollOption {
  id: string;
  label: string;
  emoji?: string;
  brandSlug?: string;
  /** Real product or article photo URL (takes visual priority over BrandLogo) */
  image?: string;
}

export interface BrandPoll {
  id: string;
  kind: PollKind;
  badge: string;
  question: string;
  subtitle?: string;
  options: PollOption[];
  publishedAt: string; // ISO date or timestamp
  publishedFormatted: string;
  closesAt: string; // ISO timestamp (poll stops accepting new votes after this)
  featured?: boolean;
  relatedHref?: string;
  relatedLabel?: string;
}

export const MANUAL_POLLS: BrandPoll[] = [
  {
    id: "weekly-2026-12-02-holiday-drop",
    kind: "weekly",
    badge: "Weekly Poll • Dec 2–9",
    question: "Which early December holiday drop are you grabbing first?",
    subtitle:
      "Cast your vote in this week’s BrandBite Weekly Poll — tallies update live right here.",
    options: [
      {
        id: "mcdonalds-home-alone",
        label: "McDonald’s Home Alone Meal",
        emoji: "🍔",
        brandSlug: "mcdonalds",
      },
      {
        id: "krispy-kreme-rudolph",
        label: "Krispy Kreme × Rudolph Collection",
        emoji: "🍩",
        brandSlug: "krispy-kreme",
      },
      {
        id: "trader-joes-holiday",
        label: "Trader Joe’s Holiday Aisle Finds",
        emoji: "🛒",
        brandSlug: "trader-joes",
      },
      {
        id: "coffee-holiday-drinks",
        label: "Starbucks or Dunkin’ Holiday Drinks",
        emoji: "☕",
        brandSlug: "starbucks",
      },
    ],
    publishedAt: "2026-12-02T18:00:00Z",
    publishedFormatted: "Dec 2, 2026",
    closesAt: "2026-12-09T23:59:59Z",
    featured: true,
    relatedHref: "/specials",
    relatedLabel: "See Specials On Now",
  },
  {
    id: "matchup-best-fast-food-fries",
    kind: "matchup",
    badge: "Community Matchup",
    question: "Best fast-food fries — settle it once and for all",
    subtitle:
      "Classic shoestring, Cajun-seasoned, waffle, or crinkle-cut — which chain takes the fry crown?",
    options: [
      {
        id: "mcdonalds",
        label: "McDonald’s World Famous Fries",
        emoji: "🍟",
        brandSlug: "mcdonalds",
        image:
          "https://www.thetakeout.com/img/gallery/for-mcdonalds-home-alone-pizza-fries-at-home-try-this-seasoning-dupe/l-intro-1797970213.jpg",
      },
      {
        id: "popeyes",
        label: "Popeyes Cajun Fries",
        emoji: "🌶️",
        brandSlug: "popeyes",
        image:
          "https://www.eatthis.com/wp-content/uploads/sites/4/2026/12/Popeyes-20-Family-Style-MEal.png?strip=all&w=640",
      },
      {
        id: "chick-fil-a",
        label: "Chick-fil-A Waffle Potato Fries",
        emoji: "🧇",
        brandSlug: "chick-fil-a",
        image:
          "https://www.chick-fil-a.com/wp-content/uploads/sites/2/2025/06/Medium_Lowered_1217shoot_800x800.png",
      },
      {
        id: "wendys",
        label: "Wendy’s Hot & Crispy Fries",
        emoji: "🧂",
        brandSlug: "wendys",
        image:
          "https://www.tastingtable.com/img/gallery/give-wendys-fries-10x-the-flavor-with-this-liquid-seasoning-packet/l-intro-1797945490.jpg",
      },
      {
        id: "culvers",
        label: "Culver’s Crinkle Cut Fries",
        emoji: "✨",
        brandSlug: "culvers",
        image:
          "https://www.chowhound.com/img/gallery/get-crispier-culvers-fries-with-one-simple-request/l-intro-1797515157.jpg",
      },
    ],
    publishedAt: "2026-12-02T18:00:00Z",
    publishedFormatted: "Dec 2, 2026",
    closesAt: "2027-01-01T04:59:59Z",
    relatedHref: "/brands",
    relatedLabel: "Browse Brands A–Z",
  },
];

const GENERATED_POLLS: BrandPoll[] = Array.isArray(generatedPollsData)
  ? (generatedPollsData as BrandPoll[])
  : [];

/**
 * Combined registry of hand-crafted polls (`MANUAL_POLLS`) and auto-generated
 * weekly polls (`generated-polls.json`), deduplicated by id and ordered newest first.
 */
export const POLLS: BrandPoll[] = (() => {
  const byId = new Map<string, BrandPoll>();
  for (const poll of GENERATED_POLLS) {
    if (poll && poll.id) byId.set(poll.id, poll);
  }
  // Manual polls take precedence if the same id exists
  for (const poll of MANUAL_POLLS) {
    if (poll && poll.id) byId.set(poll.id, poll);
  }
  return Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );
})();

export function isPollClosed(poll: BrandPoll, referenceNowMs = Date.now()): boolean {
  const closeTs = Date.parse(poll.closesAt);
  if (!Number.isFinite(closeTs)) return false;
  return referenceNowMs > closeTs;
}

export function getFeaturedWeeklyPoll(referenceNowMs = Date.now()): BrandPoll | null {
  const openFeatured = POLLS.find(
    (p) => p.featured && !isPollClosed(p, referenceNowMs)
  );
  if (openFeatured) return openFeatured;
  const openWeekly = POLLS.find(
    (p) => p.kind === "weekly" && !isPollClosed(p, referenceNowMs)
  );
  if (openWeekly) return openWeekly;
  return POLLS.find((p) => p.kind === "weekly") || POLLS[0] || null;
}

export function getOpenPolls(referenceNowMs = Date.now()): BrandPoll[] {
  return POLLS.filter((p) => !isPollClosed(p, referenceNowMs));
}

export function selectPollsForVisitor(options: {
  referenceNowMs?: number;
  limit?: number;
  brandSlug?: string;
  followedBrands?: string[];
  votedPollIds?: ReadonlySet<string> | Record<string, string>;
  excludePollIds?: ReadonlySet<string>;
} = {}): {
  polls: BrandPoll[];
  unvotedOpenCount: number;
  remainingUnvotedIds: string[];
} {
  const {
    referenceNowMs = Date.now(),
    limit = 2,
    brandSlug,
    followedBrands = [],
    votedPollIds,
    excludePollIds,
  } = options;

  const votedSet =
    votedPollIds instanceof Set
      ? votedPollIds
      : new Set(votedPollIds ? Object.keys(votedPollIds) : []);
  const followedSet = new Set(
    followedBrands.map((s) => s.trim().toLowerCase()).filter(Boolean)
  );

  const openPolls = getOpenPolls(referenceNowMs);
  const pool = openPolls.length > 0 ? openPolls : POLLS;
  const normalizedBrand = brandSlug ? brandSlug.toLowerCase() : "";
  const featured = getFeaturedWeeklyPoll(referenceNowMs);

  const rankBucket = (items: BrandPoll[]): BrandPoll[] => {
    const ordered: BrandPoll[] = [];
    const pushUnique = (poll: BrandPoll | null | undefined) => {
      if (!poll) return;
      if (excludePollIds?.has(poll.id)) return;
      if (!ordered.some((p) => p.id === poll.id)) {
        ordered.push(poll);
      }
    };

    // 1. Brand-relevant polls first when viewing a specific brand or brand article
    if (normalizedBrand) {
      for (const poll of items) {
        if (
          poll.options.some(
            (opt) => opt.brandSlug && opt.brandSlug.toLowerCase() === normalizedBrand
          )
        ) {
          pushUnique(poll);
        }
      }
    }

    // 2. Polls mentioning any brand the reader follows (sorted by most followed-brand matches)
    if (followedSet.size > 0) {
      const followedMatches = items
        .map((poll) => {
          const hits = poll.options.filter(
            (opt) => opt.brandSlug && followedSet.has(opt.brandSlug.toLowerCase())
          ).length;
          return { poll, hits };
        })
        .filter((entry) => entry.hits > 0)
        .sort((a, b) => b.hits - a.hits);
      for (const entry of followedMatches) {
        pushUnique(entry.poll);
      }
    }

    // 3. Featured Weekly Poll next
    if (featured && items.some((p) => p.id === featured.id)) {
      pushUnique(featured);
    }

    // 4. Remaining polls newest-first
    for (const poll of items) {
      pushUnique(poll);
    }

    return ordered;
  };

  const unvotedPool = pool.filter((p) => !votedSet.has(p.id));
  const votedPool = pool.filter((p) => votedSet.has(p.id));

  const rankedUnvoted = rankBucket(unvotedPool);
  const rankedVoted = rankBucket(votedPool);

  const selected: BrandPoll[] = [];
  for (const poll of [...rankedUnvoted, ...rankedVoted]) {
    if (selected.length >= limit) break;
    if (!selected.some((p) => p.id === poll.id)) {
      selected.push(poll);
    }
  }

  const selectedIds = new Set(selected.map((p) => p.id));
  const remainingUnvotedIds = rankedUnvoted
    .filter((p) => !selectedIds.has(p.id))
    .map((p) => p.id);

  return {
    polls: selected,
    unvotedOpenCount: unvotedPool.length,
    remainingUnvotedIds,
  };
}

export function getHomepagePolls(
  referenceNowMs = Date.now(),
  limit = 2
): BrandPoll[] {
  return selectPollsForVisitor({ referenceNowMs, limit }).polls;
}

export function getPollById(id: string): BrandPoll | undefined {
  return POLLS.find((p) => p.id === id);
}

export function formatPollStatusLabel(
  poll: BrandPoll,
  referenceNowMs: number
): { text: string; closed: boolean } {
  const closeTs = Date.parse(poll.closesAt);
  if (!Number.isFinite(closeTs) || !referenceNowMs) {
    return { text: "Live Poll", closed: false };
  }
  const diffMs = closeTs - referenceNowMs;
  if (diffMs <= 0) {
    return { text: "Final Results", closed: true };
  }
  const diffHours = Math.ceil(diffMs / (1000 * 60 * 60));
  if (diffHours < 24) {
    return { text: `Closes in ${diffHours}h`, closed: false };
  }
  const diffDays = Math.ceil(diffHours / 24);
  return { text: `${diffDays}d left`, closed: false };
}
