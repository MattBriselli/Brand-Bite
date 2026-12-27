import type { BrandCatalogItem, CatalogItemStatus } from "@/data/brand-catalogs";

const MONTHS: Record<string, number> = {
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

/**
 * Returns true if a URL is merely a bare root homepage (e.g. "https://crumblcookies.com/"),
 * which is NOT a significant item-level link.
 */
export function isBareHomepageUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return trimmed === "/";
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname.replace(/\/+$/, "");
    return path === "" && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

/**
 * Returns true when a URL points to a meaningful destination (internal article/page
 * or specific external product/announcement URL, never a bare root homepage).
 */
export function isSignificantUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return trimmed.length > 1;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  return !isBareHomepageUrl(trimmed);
}

/**
 * Parse an ISO date ("2027-01-12") or ISO timestamp into end-of-day UTC milliseconds.
 */
export function parseIsoEndOfDayMs(iso?: string | null): number | null {
  if (!iso || typeof iso !== "string") return null;
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-").map(Number);
    return Date.UTC(y, m - 1, d, 23, 59, 59);
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Extract an explicit expiration/end date (end-of-day UTC ms) from a human-readable
 * `windowLabel` such as:
 *   - "Drops Dec 7 – Dec 13"          -> Dec 13 (end of range)
 *   - "Hostess® Collab • Nov 30 – Dec 5" -> Dec 5 (end of range)
 *   - "Limited Collab • Through Dec 6" -> Dec 6
 *   - "Upcoming • Drops Dec 10"        -> Dec 10
 *   - "Online Exclusive • Launches Jan 12, 2027" -> Jan 12, 2027
 *   - "Dec Blizzard of the Month • Through Jan 3" -> Jan 3 (next year if Dec -> Jan rollover)
 *
 * Returns null if no concrete end/launch day is stated (e.g. "Holiday 2026 Limited").
 */
export function parseWindowEndDateMs(
  windowLabel?: string | null,
  referenceDateMs = Date.now()
): number | null {
  if (!windowLabel || typeof windowLabel !== "string") return null;
  const text = windowLabel.trim();
  if (!text) return null;

  const refDate = new Date(referenceDateMs);
  const refYear = refDate.getUTCFullYear();
  const refMonth = refDate.getUTCMonth();

  const resolveYear = (monthIdx: number, explicitYear?: string): number => {
    if (explicitYear) return Number(explicitYear);
    // Handle Dec -> Jan year boundary (e.g. "Nov 2 – Jan 3" or "Through Jan 3" viewed in Dec)
    if (refMonth >= 9 && monthIdx <= 2) return refYear + 1;
    // Handle Jan looking back at Dec ("Drops Dec 7 – Dec 13" viewed in Jan)
    if (refMonth <= 1 && monthIdx >= 10) return refYear - 1;
    return refYear;
  };

  // 1. Explicit date range: "Nov 30 – Dec 5" / "Dec 7 – Dec 13, 2026" / "Nov 2 – Jan 3"
  const rangeRe =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})\s*[–—-]\s*(?:(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?(\d{1,2})(?:,?\s*(202\d))?\b/i;
  const rm = text.match(rangeRe);
  if (rm) {
    const startMonth = MONTHS[rm[1].toLowerCase()];
    const endMonth = rm[3] ? MONTHS[rm[3].toLowerCase()] : startMonth;
    const endDay = Number(rm[4]);
    if (endMonth !== undefined && endDay >= 1 && endDay <= 31) {
      let year = resolveYear(endMonth, rm[5]);
      // If startMonth > endMonth (e.g., Nov 2 – Jan 3) and explicit year was omitted, ensure end is after start
      if (!rm[5] && startMonth !== undefined && endMonth < startMonth && refMonth >= 9) {
        year = refYear + 1;
      }
      return Date.UTC(year, endMonth, endDay, 23, 59, 59);
    }
  }

  // 2. Explicit "Through / Until / Ends / Drops / Launches + Month Day (optional Year)"
  const singleVerbRe =
    /\b(?:through|thru|until|ends?|ending|drops?|dropping|launches?|launching|arrives?|arriving)\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(202\d))?\b/i;
  const sm = text.match(singleVerbRe);
  if (sm) {
    const monthIdx = MONTHS[sm[1].toLowerCase()];
    const day = Number(sm[2]);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      const year = resolveYear(monthIdx, sm[3]);
      return Date.UTC(year, monthIdx, day, 23, 59, 59);
    }
  }

  // 3. Weekly rotating drop phrasing: "Dec 3 Drop" (expires 7 days after drop date)
  const dropAfterRe =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:,?\s*(202\d))?\s+drop\b/i;
  const dm = text.match(dropAfterRe);
  if (dm) {
    const monthIdx = MONTHS[dm[1].toLowerCase()];
    const day = Number(dm[2]);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      const year = resolveYear(monthIdx, dm[3]);
      return Date.UTC(year, monthIdx, day + 7, 23, 59, 59);
    }
  }

  return null;
}

/**
 * Runtime self-destruct resolver for catalog items:
 * Ensures an expired "upcoming" or past-window "new-drop" NEVER renders as live/upcoming
 * even between scheduled garbage-collection runs.
 */
export function resolveCatalogItemStatus(
  item: Pick<BrandCatalogItem, "status" | "expiresAt" | "launchesAt" | "windowLabel">,
  nowMs = Date.now()
): CatalogItemStatus {
  if (item.status === "permanent" || item.status === "archived" || item.status === "rotating") {
    return item.status;
  }

  const explicitExpiry = parseIsoEndOfDayMs(item.expiresAt);
  if (explicitExpiry !== null && nowMs > explicitExpiry) {
    return "archived";
  }

  if (item.status === "upcoming") {
    const explicitLaunch = parseIsoEndOfDayMs(item.launchesAt);
    if (explicitLaunch !== null && nowMs > explicitLaunch) {
      return "archived";
    }
    const windowEnd = parseWindowEndDateMs(item.windowLabel, nowMs);
    if (windowEnd !== null && nowMs > windowEnd) {
      return "archived";
    }
  }

  if (item.status === "new-drop") {
    const windowEnd = parseWindowEndDateMs(item.windowLabel, nowMs);
    if (windowEnd !== null && nowMs > windowEnd) {
      return "archived";
    }
  }

  return item.status;
}
