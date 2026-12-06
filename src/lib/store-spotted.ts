export interface SpottedStore {
  id: string;
  label: string;
  shortLabel: string;
}

export const QUICK_PICK_STORES: SpottedStore[] = [
  { id: "target", label: "Target", shortLabel: "Target" },
  { id: "walmart", label: "Walmart", shortLabel: "Walmart" },
  { id: "kroger", label: "Kroger", shortLabel: "Kroger" },
  { id: "publix", label: "Publix", shortLabel: "Publix" },
  { id: "whole-foods", label: "Whole Foods", shortLabel: "Whole Foods" },
  { id: "trader-joes", label: "Trader Joe's", shortLabel: "Trader Joe's" },
  { id: "costco", label: "Costco", shortLabel: "Costco" },
  { id: "aldi", label: "Aldi", shortLabel: "Aldi" },
];

interface StoreMatcher extends SpottedStore {
  pattern: RegExp;
  brandSlug?: string;
}

const STORE_MATCHERS: StoreMatcher[] = [
  {
    id: "target",
    label: "Target",
    shortLabel: "Target",
    brandSlug: "target",
    // Require grocery/retail context so Title Case verbs ("Chains Target Budget Diners") never false-positive
    pattern:
      /(?:\b(?:at|in|from|via|spotted\s+at|found\s+at|available\s+at|hitting|exclusively\s+at|super)\s+target\b|\btarget\s+(?:stores?|locations?|aisles?|supercenters?|grocery|exclusive|circle)\b|\bTarget(?=\s*(?:,|&|\+|\/|\band\b|\bor\b|\.|!|\)|$)))/,
  },
  {
    id: "walmart",
    label: "Walmart",
    shortLabel: "Walmart",
    brandSlug: "walmart",
    pattern: /\bwalmart\b/i,
  },
  {
    id: "kroger",
    label: "Kroger",
    shortLabel: "Kroger",
    brandSlug: "kroger",
    pattern: /\bkroger(?:\s+family|\s+stores?)?\b/i,
  },
  {
    id: "publix",
    label: "Publix",
    shortLabel: "Publix",
    brandSlug: "publix",
    pattern: /\bpublix\b/i,
  },
  {
    id: "whole-foods",
    label: "Whole Foods",
    shortLabel: "Whole Foods",
    brandSlug: "whole-foods",
    pattern: /\bwhole\s+foods(?:\s+market)?\b/i,
  },
  {
    id: "trader-joes",
    label: "Trader Joe's",
    shortLabel: "Trader Joe's",
    brandSlug: "trader-joes",
    pattern: /\btrader\s+joe['’]?s\b/i,
  },
  {
    id: "costco",
    label: "Costco",
    shortLabel: "Costco",
    brandSlug: "costco",
    pattern: /\bcostco\b/i,
  },
  {
    id: "aldi",
    label: "Aldi",
    shortLabel: "Aldi",
    brandSlug: "aldi",
    pattern: /\baldi\b/i,
  },
  {
    id: "sams-club",
    label: "Sam's Club",
    shortLabel: "Sam's Club",
    brandSlug: "sams-club",
    pattern: /\bsam['’]?s\s+club\b/i,
  },
  {
    id: "sprouts",
    label: "Sprouts",
    shortLabel: "Sprouts",
    brandSlug: "sprouts",
    pattern: /(?<!brussels\s+|bean\s+|alfalfa\s+|broccoli\s+)\bsprouts(?:\s+farmers\s+market)?\b/i,
  },
  {
    id: "wegmans",
    label: "Wegmans",
    shortLabel: "Wegmans",
    brandSlug: "wegmans",
    pattern: /\bwegmans\b/i,
  },
  {
    id: "heb",
    label: "H-E-B",
    shortLabel: "H-E-B",
    brandSlug: "heb",
    pattern: /\bh-e-b\b|\bheb\s+stores?\b/i,
  },
  {
    id: "safeway",
    label: "Safeway",
    shortLabel: "Safeway",
    brandSlug: "safeway",
    pattern: /\bsafeway\b/i,
  },
  {
    id: "albertsons",
    label: "Albertsons",
    shortLabel: "Albertsons",
    brandSlug: "albertsons",
    pattern: /\balbertsons\b/i,
  },
  {
    id: "meijer",
    label: "Meijer",
    shortLabel: "Meijer",
    brandSlug: "meijer",
    pattern: /\bmeijer\b/i,
  },
  {
    id: "7-eleven",
    label: "7-Eleven",
    shortLabel: "7-Eleven",
    brandSlug: "7-eleven",
    pattern: /\b7-eleven\b/i,
  },
  {
    id: "wawa",
    label: "Wawa",
    shortLabel: "Wawa",
    brandSlug: "wawa",
    pattern: /\bwawa\b/i,
  },
  {
    id: "walgreens",
    label: "Walgreens",
    shortLabel: "Walgreens",
    brandSlug: "walgreens",
    pattern: /\bwalgreens\b/i,
  },
  {
    id: "cvs",
    label: "CVS",
    shortLabel: "CVS",
    brandSlug: "cvs",
    pattern: /\bcvs(?:\s+pharmacy)?\b/i,
  },
];

/**
 * Extract canonical grocery / retail stores mentioned in article copy,
 * quickFacts.whereToGet, or reader sighting locations.
 *
 * Optionally pass `excludeBrandSlug` to avoid showing redundant store badges
 * when an item is already specifically about that retailer's own private label.
 */
export function extractSpottedStores(
  text: string,
  options?: { excludeBrandSlug?: string; maxStores?: number }
): SpottedStore[] {
  if (!text || typeof text !== "string") return [];
  const excluded = (options?.excludeBrandSlug || "").toLowerCase();
  const limit = options?.maxStores ?? 6;
  const found: SpottedStore[] = [];

  for (const store of STORE_MATCHERS) {
    if (excluded && store.brandSlug === excluded) continue;
    if (store.pattern.test(text)) {
      found.push({
        id: store.id,
        label: store.label,
        shortLabel: store.shortLabel,
      });
      if (found.length >= limit) break;
    }
  }

  return found;
}
