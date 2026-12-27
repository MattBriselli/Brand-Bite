import type { Article } from "@/data/articles";

export type ContentTierId =
  | "matty-review"
  | "matty-original"
  | "brandbite-original"
  | "wire";

export interface ContentTierMeta {
  id: ContentTierId;
  /** Numeric priority: 4 (highest) = Matty B Review, 3 = Matty B Original, 2 = BrandBite Original, 1 = Aggregated Wire */
  rank: number;
  label: string;
  shortLabel: string;
  badgeHex: string;
  pillClasses: string;
}

export function isMattyBAuthor(author?: string | null): boolean {
  const norm = (author || "").trim().toLowerCase();
  return norm === "matty b" || norm === "matt briselli" || norm === "matt";
}

export function getArticleContentTier(
  article: Pick<Article, "type" | "author" | "review">
): ContentTierMeta {
  if (article.type === "Review" || Boolean(article.review)) {
    return {
      id: "matty-review",
      rank: 4,
      label: "Matty B Review",
      shortLabel: "★ Matty B Review",
      badgeHex: "#b45309",
      pillClasses:
        "bg-amber-500 text-zinc-950 ring-1 ring-amber-600/30 shadow-2xs",
    };
  }

  if (isMattyBAuthor(article.author)) {
    return {
      id: "matty-original",
      rank: 3,
      label: "Matty B Original",
      shortLabel: "✦ Matty B Original",
      badgeHex: "#e11d48",
      pillClasses:
        "bg-[var(--accent-brand)] text-white shadow-2xs",
    };
  }

  return {
    id: "brandbite-original",
    rank: 2,
    label: "BrandBite Original",
    shortLabel: "BrandBite Original",
    badgeHex: "#111827",
    pillClasses:
      "bg-[var(--accent-pop-bg)] text-[var(--accent-pop-text)] shadow-2xs",
  };
}
