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

/**
 * Freshness Is King — Editorial Promotion Guard:
 * Single-day events (National Food Days, Black Friday, Christmas Day, 24h stunts, etc.)
 * must NEVER be featured, recommended, or promoted more than 24 hours after the day ends.
 * Explicitly expired deals/LTOs also drop out of all promotional/recommended surfaces
 * (while remaining findable in archives and search).
 */
export const SINGLE_DAY_EVENT_GRACE_MS = 24 * 60 * 60 * 1000;

export interface PromotableItemLike {
  title?: string | null;
  subtitle?: string | null;
  excerpt?: string | null;
  publishedAt?: string | null;
  publishedTimestamp?: string | null;
  ltoEndDate?: string | null;
  quickFacts?: {
    launchDate?: string | null;
    endDate?: string | null;
  } | null;
  editorialArticle?: {
    title?: string | null;
    subtitle?: string | null;
    excerpt?: string | null;
    publishedAt?: string | null;
    publishedTimestamp?: string | null;
    ltoEndDate?: string | null;
    quickFacts?: {
      launchDate?: string | null;
      endDate?: string | null;
    } | null;
  } | null;
  tags?: string[] | null;
}

export interface PromotionFreshnessResult {
  stale: boolean;
  reason: "single-day-passed" | "deal-expired" | null;
  expiredAtMs: number | null;
}

const SINGLE_DAY_EVENT_RE =
  /\b(?:national\s+[a-z0-9'’&\-\s]{2,32}\s+day|black\s+friday|cyber\s+monday|super\s+bowl\s+sunday|free\s+cone\s+day|free\s+slurpee\s+day|7-eleven\s+day|pi\s+day|valentine['’]?s\s+day|galentine['’]?s\s+day|st\.?\s+patrick['’]?s\s+day|april\s+fools['’]?\s+day|tax\s+day|cinco\s+de\s+mayo|mother['’]?s\s+day|father['’]?s\s+day|memorial\s+day|fourth\s+of\s+july|4th\s+of\s+july|independence\s+day|labor\s+day|halloween|thanksgiving\s+day|christmas\s+eve|christmas\s+day|new\s+year['’]?s\s+eve|new\s+year['’]?s\s+day|leap\s+day|one[\s-]day[\s-]only|24[\s-]hours?\s+only|for\s+24\s+hours|today\s+only)\b/i;

const FIXED_SINGLE_DAY_HOLIDAYS: Array<{ re: RegExp; month: number; day: number }> = [
  { re: /\bnew\s+year['’]?s\s+day\b/i, month: 0, day: 1 },
  { re: /\bvalentine['’]?s\s+day\b/i, month: 1, day: 14 },
  { re: /\bgalentine['’]?s\s+day\b/i, month: 1, day: 13 },
  { re: /\bpi\s+day\b/i, month: 2, day: 14 },
  { re: /\bst\.?\s+patrick['’]?s\s+day\b/i, month: 2, day: 17 },
  { re: /\bapril\s+fools['’]?\s+day\b/i, month: 3, day: 1 },
  { re: /\btax\s+day\b/i, month: 3, day: 15 },
  { re: /\bcinco\s+de\s+mayo\b/i, month: 4, day: 5 },
  { re: /\b(?:fourth|4th)\s+of\s+july\b|\bindependence\s+day\b/i, month: 6, day: 4 },
  { re: /\bfree\s+slurpee\s+day\b|\b7-eleven\s+day\b/i, month: 6, day: 11 },
  { re: /\bnational\s+coffee\s+day\b/i, month: 8, day: 29 },
  { re: /\bnational\s+taco\s+day\b/i, month: 9, day: 4 },
  { re: /\bhalloween\b/i, month: 9, day: 31 },
  { re: /\bnational\s+cookie\s+day\b/i, month: 11, day: 4 },
  { re: /\bchristmas\s+eve\b/i, month: 11, day: 24 },
  { re: /\bchristmas\s+day\b/i, month: 11, day: 25 },
  { re: /\bnew\s+year['’]?s\s+eve\b/i, month: 11, day: 31 },
];

function endOfUsCalendarDayMs(year: number, monthIdx: number, day: number): number | null {
  if (day < 1 || day > 31 || monthIdx < 0 || monthIdx > 11) return null;
  const ms = Date.UTC(year, monthIdx, day + 1, 4, 59, 59);
  return Number.isFinite(ms) ? ms : null;
}

function parseFirstCalendarDateMs(raw: string, fallbackYear: number, refMonth: number): number | null {
  const iso = raw.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) {
    return endOfUsCalendarDayMs(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  const m = raw.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i
  );
  if (!m) return null;
  const monthIdx = MONTHS[m[1].toLowerCase().replace(/\.$/, "")];
  const day = Number(m[2]);
  if (monthIdx === undefined || day < 1 || day > 31) return null;
  let year = m[3] ? Number(m[3]) : fallbackYear;
  if (!m[3] && refMonth >= 10 && monthIdx <= 1) year = fallbackYear + 1;
  return endOfUsCalendarDayMs(year, monthIdx, day);
}

function parseLatestEndDateMs(raw: string, fallbackYear: number, refMonth: number): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const isoOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoOnly) {
    return endOfUsCalendarDayMs(Number(isoOnly[1]), Number(isoOnly[2]) - 1, Number(isoOnly[3]));
  }
  const re =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*[-–—]\s*(\d{1,2})(?:st|nd|rd|th)?)?(?:,?\s*(\d{4}))?\b/gi;
  let latest: number | null = null;
  let match: RegExpExecArray | null;
  while ((match = re.exec(trimmed)) !== null) {
    const monthIdx = MONTHS[match[1].toLowerCase().replace(/\.$/, "")];
    const endDay = Number(match[3] || match[2]);
    let year = match[4] ? Number(match[4]) : fallbackYear;
    if (!match[4] && refMonth >= 10 && monthIdx <= 1) year = fallbackYear + 1;
    const candidate = endOfUsCalendarDayMs(year, monthIdx, endDay);
    if (candidate !== null && (latest === null || candidate > latest)) {
      latest = candidate;
    }
  }
  const slashRe = /\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/g;
  let slashMatch: RegExpExecArray | null;
  while ((slashMatch = slashRe.exec(trimmed)) !== null) {
    const monthIdx = Number(slashMatch[1]) - 1;
    const day = Number(slashMatch[2]);
    const rawYear = Number(slashMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const candidate = endOfUsCalendarDayMs(year, monthIdx, day);
    if (candidate !== null && (latest === null || candidate > latest)) {
      latest = candidate;
    }
  }
  return latest;
}

export function getPromotionFreshness(
  item: PromotableItemLike,
  nowMs = Date.now()
): PromotionFreshnessResult {
  const ed = item.editorialArticle;
  const title = (item.title || ed?.title || "").trim();
  const subtitle = (item.subtitle || ed?.subtitle || "").trim();
  const publishedRaw =
    item.publishedTimestamp ||
    ed?.publishedTimestamp ||
    item.publishedAt ||
    ed?.publishedAt ||
    "";
  const pubMs = Date.parse(publishedRaw);
  const pubDate = Number.isFinite(pubMs) ? new Date(pubMs) : new Date(nowMs);
  const pubYear = pubDate.getUTCFullYear();
  const pubMonth = pubDate.getUTCMonth();

  const launchDate = item.quickFacts?.launchDate || ed?.quickFacts?.launchDate || "";
  const endDateRaw =
    item.quickFacts?.endDate ||
    ed?.quickFacts?.endDate ||
    item.ltoEndDate ||
    ed?.ltoEndDate ||
    "";

  // 1. Single-day events & food holidays: drop from ALL promotional/recommended slots >24h after the day ends
  const eventSurfaceText = `${title} ${subtitle}`;
  if (SINGLE_DAY_EVENT_RE.test(eventSurfaceText)) {
    let eventEndMs =
      parseFirstCalendarDateMs(title, pubYear, pubMonth) ??
      (launchDate ? parseFirstCalendarDateMs(launchDate, pubYear, pubMonth) : null);

    if (eventEndMs === null) {
      for (const h of FIXED_SINGLE_DAY_HOLIDAYS) {
        if (h.re.test(eventSurfaceText)) {
          let year = pubYear;
          if (pubMonth >= 10 && h.month <= 1) year = pubYear + 1;
          else if (pubMonth <= 1 && h.month >= 10) year = pubYear - 1;
          eventEndMs = endOfUsCalendarDayMs(year, h.month, h.day);
          break;
        }
      }
    }

    if (eventEndMs === null && Number.isFinite(pubMs)) {
      eventEndMs = endOfUsCalendarDayMs(
        pubDate.getUTCFullYear(),
        pubDate.getUTCMonth(),
        pubDate.getUTCDate()
      );
    }

    if (eventEndMs !== null && nowMs > eventEndMs + SINGLE_DAY_EVENT_GRACE_MS) {
      return { stale: true, reason: "single-day-passed", expiredAtMs: eventEndMs };
    }
  }

  // 2. Explicitly expired deals / LTOs (past stated endDate / ltoEndDate)
  if (endDateRaw) {
    const explicitEndMs = parseLatestEndDateMs(endDateRaw, pubYear, pubMonth);
    if (explicitEndMs !== null && nowMs > explicitEndMs) {
      return { stale: true, reason: "deal-expired", expiredAtMs: explicitEndMs };
    }
  }

  // 3. Explicit expiration date stated directly in the headline (e.g. "Through Dec 11", "Ends Dec 9", "for Dec. 4")
  if (title) {
    const titleEndRe =
      /\b(?:through|thru|until|ends?|ending|valid\s+through|runs?\s+through|available\s+through)\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i;
    const tm = title.match(titleEndRe);
    if (tm) {
      const monthIdx = MONTHS[tm[1].toLowerCase().replace(/\.$/, "")];
      const day = Number(tm[2]);
      let year = tm[3] ? Number(tm[3]) : pubYear;
      if (!tm[3] && pubMonth >= 10 && monthIdx <= 1) year = pubYear + 1;
      const titleEndMs = endOfUsCalendarDayMs(year, monthIdx, day);
      if (titleEndMs !== null && nowMs > titleEndMs) {
        return { stale: true, reason: "deal-expired", expiredAtMs: titleEndMs };
      }
    }
  }

  return { stale: false, reason: null, expiredAtMs: null };
}

export function isStaleForPromotion(
  item: PromotableItemLike,
  nowMs = Date.now()
): boolean {
  return getPromotionFreshness(item, nowMs).stale;
}

export interface EndingSoonInfo {
  isEndingSoon: boolean;
  hoursLeft: number | null;
  label: string | null;
}

/**
 * Returns urgency metadata when an active (non-expired) deal or LTO ends within 48 hours,
 * allowing recommendation & For You surfaces to elevate time-sensitive offers right before they expire.
 */
export function getEndingSoonInfo(
  item: PromotableItemLike,
  nowMs = Date.now()
): EndingSoonInfo {
  const ed = item.editorialArticle;
  const endDateRaw =
    item.quickFacts?.endDate ||
    ed?.quickFacts?.endDate ||
    item.ltoEndDate ||
    ed?.ltoEndDate ||
    "";
  if (!endDateRaw) {
    return { isEndingSoon: false, hoursLeft: null, label: null };
  }
  const publishedRaw =
    item.publishedTimestamp ||
    ed?.publishedTimestamp ||
    item.publishedAt ||
    ed?.publishedAt ||
    "";
  const pubMs = Date.parse(publishedRaw);
  const pubDate = Number.isFinite(pubMs) ? new Date(pubMs) : new Date(nowMs);
  const endMs = parseLatestEndDateMs(
    endDateRaw,
    pubDate.getUTCFullYear(),
    pubDate.getUTCMonth()
  );
  if (endMs === null) {
    return { isEndingSoon: false, hoursLeft: null, label: null };
  }
  const diffMs = endMs - nowMs;
  if (diffMs <= 0 || diffMs > 48 * 60 * 60 * 1000) {
    return { isEndingSoon: false, hoursLeft: null, label: null };
  }
  const hoursLeft = Math.ceil(diffMs / (60 * 60 * 1000));
  const label =
    hoursLeft <= 1
      ? "Ends in <1h"
      : `Ends in ${hoursLeft}h`;
  return { isEndingSoon: true, hoursLeft, label };
}

const SHORT_MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * Format a verified/updated date string (ISO "2026-12-28T09:18:00Z", "2026-12-28",
 * or human "Dec 28, 2026") into punchy, hour-first freshness copy:
 *   - Exact timestamp < 60m         -> "Updated just now" / "Updated 42m ago"
 *   - Exact timestamp 1h–47h        -> "Updated Xh ago" (hours beat days!)
 *   - Exact timestamp 2–6 days      -> "Updated Xd ago"
 *   - Date-only matching sync day   -> uses syncTimestamp for exact "Updated Xh ago"
 *   - Date-only same day (no sync)  -> "Updated Today"
 *   - 7+ days ago                   -> "Updated Dec 28"
 */
export function formatUpdatedFreshnessLabel(
  rawDate?: string | null,
  nowMs = Date.now(),
  syncTimestamp?: string | null
): string {
  if (!rawDate || typeof rawDate !== "string") return "Updated Live";
  const trimmed = rawDate.trim();
  if (!trimmed) return "Updated Live";

  const formatFromExactMs = (exactMs: number): string => {
    const diffMs = Math.max(0, nowMs - exactMs);
    const diffMins = Math.floor(diffMs / (60 * 1000));
    if (diffMins < 60) {
      return diffMins <= 1 ? "Updated just now" : `Updated ${diffMins}m ago`;
    }
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 48) {
      return `Updated ${diffHours}h ago`;
    }
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays <= 6) {
      return `Updated ${diffDays}d ago`;
    }
    const d = new Date(exactMs);
    const nowYear = new Date(nowMs).getUTCFullYear();
    const monthLabel = SHORT_MONTH_NAMES[d.getUTCMonth()];
    return d.getUTCFullYear() === nowYear
      ? `Updated ${monthLabel} ${d.getUTCDate()}`
      : `Updated ${monthLabel} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  };

  // 1. Exact ISO timestamp with time component
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const exactMs = Date.parse(trimmed);
    if (Number.isFinite(exactMs)) return formatFromExactMs(exactMs);
  }

  const now = new Date(nowMs);
  const nowYear = now.getUTCFullYear();
  const nowDayUtc = Date.UTC(nowYear, now.getUTCMonth(), now.getUTCDate());

  let year: number | null = null;
  let monthIdx: number | null = null;
  let day: number | null = null;

  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    year = Number(iso[1]);
    monthIdx = Number(iso[2]) - 1;
    day = Number(iso[3]);
  } else {
    const human = trimmed.match(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i
    );
    if (human) {
      monthIdx = MONTHS[human[1].toLowerCase().replace(/\.$/, "")] ?? null;
      day = Number(human[2]);
      year = human[3] ? Number(human[3]) : nowYear;
    }
  }

  if (
    year === null ||
    monthIdx === null ||
    day === null ||
    monthIdx < 0 ||
    monthIdx > 11 ||
    day < 1 ||
    day > 31
  ) {
    return `Updated ${trimmed}`;
  }

  const targetDayUtc = Date.UTC(year, monthIdx, day);

  // 2. If date-only string matches the exact calendar day of our live sync timestamp,
  //    elevate to live hour-level freshness ("Updated 3h ago" instead of "Updated Today").
  if (syncTimestamp) {
    const syncMs = Date.parse(syncTimestamp);
    if (Number.isFinite(syncMs)) {
      const sd = new Date(syncMs);
      const syncDayUtc = Date.UTC(sd.getUTCFullYear(), sd.getUTCMonth(), sd.getUTCDate());
      if (syncDayUtc === targetDayUtc && nowMs >= syncMs) {
        return formatFromExactMs(syncMs);
      }
    }
  }

  const diffDays = Math.round((nowDayUtc - targetDayUtc) / (24 * 60 * 60 * 1000));

  if (diffDays <= 0) return "Updated Today";
  if (diffDays === 1) return "Updated Yesterday";
  if (diffDays <= 6) return `Updated ${diffDays}d ago`;

  const monthLabel = SHORT_MONTH_NAMES[monthIdx];
  return year === nowYear
    ? `Updated ${monthLabel} ${day}`
    : `Updated ${monthLabel} ${day}, ${year}`;
}
