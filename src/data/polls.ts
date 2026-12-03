import generatedPollsData from "./generated-polls.json";

export type PollKind = "weekly" | "matchup" | "flash";

export interface PollOption {
  id: string;
  label: string;
  emoji?: string;
  brandSlug?: string;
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
      },
      {
        id: "popeyes",
        label: "Popeyes Cajun Fries",
        emoji: "🌶️",
        brandSlug: "popeyes",
      },
      {
        id: "chick-fil-a",
        label: "Chick-fil-A Waffle Potato Fries",
        emoji: "🧇",
        brandSlug: "chick-fil-a",
      },
      {
        id: "wendys",
        label: "Wendy’s Hot & Crispy Fries",
        emoji: "🧂",
        brandSlug: "wendys",
      },
      {
        id: "culvers",
        label: "Culver’s Crinkle Cut Fries",
        emoji: "✨",
        brandSlug: "culvers",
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

export function getHomepagePolls(
  referenceNowMs = Date.now(),
  limit = 2
): BrandPoll[] {
  const openPolls = POLLS.filter((p) => !isPollClosed(p, referenceNowMs));
  const pool = openPolls.length > 0 ? openPolls : POLLS;
  const featured = getFeaturedWeeklyPoll(referenceNowMs);
  const ordered: BrandPoll[] = [];
  if (featured && pool.some((p) => p.id === featured.id)) {
    ordered.push(featured);
  }
  for (const poll of pool) {
    if (ordered.length >= limit) break;
    if (!ordered.some((p) => p.id === poll.id)) {
      ordered.push(poll);
    }
  }
  return ordered.slice(0, limit);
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
