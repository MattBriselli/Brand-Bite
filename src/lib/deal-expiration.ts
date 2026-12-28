const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

export const ENDING_SOON_WINDOW_MS = 48 * 60 * 60 * 1000;

/**
 * Convert a calendar date (year, 0-indexed month, day) to end-of-day US Eastern
 * (next day 04:59:59Z) so dated US fast-food deals stay active through the full
 * stated day.
 */
function endOfUsDayUtcMs(year: number, monthIndex: number, day: number): number | null {
  if (day < 1 || day > 31 || monthIndex < 0 || monthIndex > 11) return null;
  const ms = Date.UTC(year, monthIndex, day + 1, 4, 59, 59);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Parse an ISO timestamp, ISO date ("2026-12-06"), or human end-date string
 * ("Dec 9, 2026", "Through Dec 11 (Dunkin' Fridays)", "Dec 4 (select promos through Dec 23)")
 * into an epoch millisecond timestamp.
 *
 * When multiple concrete dates appear in a single string, uses the latest date
 * so multi-deal roundups do not disappear while later deals are still active.
 */
export function parseDealExpirationMs(
  raw?: string | null,
  fallbackYear?: number
): number | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Full ISO timestamp with time component
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  // Plain ISO date: YYYY-MM-DD
  const isoDate = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDate) {
    return endOfUsDayUtcMs(
      Number(isoDate[1]),
      Number(isoDate[2]) - 1,
      Number(isoDate[3])
    );
  }

  // Human month + day mentions (including same-month ranges like "Dec 3–11" or "Dec 9, 2026")
  const nowDate = new Date();
  const defaultYear =
    fallbackYear && Number.isFinite(fallbackYear)
      ? fallbackYear
      : nowDate.getUTCFullYear();
  const datePattern =
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*[-–—]\s*(\d{1,2})(?:st|nd|rd|th)?)?(?:,?\s*(\d{4}))?\b/gi;

  let latestMs: number | null = null;
  let match: RegExpExecArray | null;
  while ((match = datePattern.exec(trimmed)) !== null) {
    const monthKey = match[1].toLowerCase().replace(/\.$/, "");
    const monthIndex = MONTH_INDEX[monthKey];
    const startDay = Number(match[2]);
    const endDay = match[3] ? Number(match[3]) : startDay;
    let year = match[4] ? Number(match[4]) : defaultYear;
    // Handle late-year mentions of Jan/Feb without an explicit year (e.g. "Through Jan 5" in Dec)
    if (!match[4] && nowDate.getUTCMonth() >= 10 && monthIndex <= 1) {
      year = defaultYear + 1;
    }
    const candidate = endOfUsDayUtcMs(year, monthIndex, endDay);
    if (candidate !== null && (latestMs === null || candidate > latestMs)) {
      latestMs = candidate;
    }
  }

  // US numeric slash dates: "12/20/26", "12/31/2026", "1/5/27"
  const slashPattern = /\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/g;
  let slashMatch: RegExpExecArray | null;
  while ((slashMatch = slashPattern.exec(trimmed)) !== null) {
    const monthIndex = Number(slashMatch[1]) - 1;
    const day = Number(slashMatch[2]);
    const rawYear = Number(slashMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const candidate = endOfUsDayUtcMs(year, monthIndex, day);
    if (candidate !== null && (latestMs === null || candidate > latestMs)) {
      latestMs = candidate;
    }
  }

  return latestMs;
}

export interface DealUrgency {
  isExpired: boolean;
  isEndingSoon: boolean;
  hoursLeft: number | null;
  label: string | null;
}

export function getDealUrgency(
  expiresAtMs: number | null | undefined,
  nowMs: number
): DealUrgency {
  if (expiresAtMs == null || !Number.isFinite(expiresAtMs)) {
    return {
      isExpired: false,
      isEndingSoon: false,
      hoursLeft: null,
      label: null,
    };
  }

  const diffMs = expiresAtMs - nowMs;
  if (diffMs <= 0) {
    return {
      isExpired: true,
      isEndingSoon: false,
      hoursLeft: 0,
      label: "Ended",
    };
  }

  const hoursLeft = Math.ceil(diffMs / (60 * 60 * 1000));
  const isEndingSoon = diffMs <= ENDING_SOON_WINDOW_MS;

  let label: string;
  if (hoursLeft <= 1) {
    label = "Ends in <1h";
  } else if (hoursLeft < 24) {
    label = `Ends in ${hoursLeft}h`;
  } else if (hoursLeft <= 48) {
    label = "Ends tomorrow";
  } else {
    const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
    if (daysLeft <= 7) {
      label = `${daysLeft}d left`;
    } else {
      // Subtract 6h from end-of-US-day UTC so formatted date matches the US calendar date
      const displayDate = new Date(expiresAtMs - 6 * 60 * 60 * 1000);
      label = `Ends ${displayDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })}`;
    }
  }

  return {
    isExpired: false,
    isEndingSoon,
    hoursLeft,
    label,
  };
}
