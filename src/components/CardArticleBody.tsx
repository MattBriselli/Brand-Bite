"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Sparkles,
  Tag,
} from "lucide-react";
import type { Article } from "@/data/articles";
import { fetchArticleSubtitle } from "@/lib/upvotes";
import { recordPromoCodeCopy } from "@/lib/telemetry";
import { extractSpottedStores } from "@/lib/store-spotted";

interface CardArticleBodyProps {
  /** Present for BrandBite Originals */
  editorialArticle?: Article;
  /** Excerpt text (used for external wire dispatches & sightings) */
  excerpt: string;
  /** External source URL (for Quick Preview on wire dispatches) */
  wireUrl?: string;
  /** Source display name for attribution in Quick Preview */
  sourceName?: string;
}

function extractPromoCodes(paragraphs: string[]): string[] {
  const codes = new Set<string>();
  const regex = /`([A-Z0-9][A-Z0-9_-]{2,20})`/g;
  for (const p of paragraphs) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(p)) !== null) {
      codes.add(m[1]);
    }
  }
  return Array.from(codes);
}

function renderInlineRichText(text: string): React.ReactNode[] {
  // Supports inline markdown links [label](https://...), promo codes `CODE`, and **bold** spans
  const tokenRegex = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    if (match[1] && match[2]) {
      parts.push(
        <a
          key={`link-${keyIdx++}`}
          href={match[2]}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="font-bold text-[var(--accent-brand)] underline underline-offset-2 hover:opacity-80 transition-opacity"
        >
          {match[1]}
        </a>
      );
    } else if (match[3]) {
      parts.push(
        <code
          key={`code-${keyIdx++}`}
          className="mx-0.5 inline-block rounded border border-[var(--accent-brand)]/40 bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs font-extrabold tracking-wide text-[var(--accent-brand)]"
        >
          {match[3]}
        </code>
      );
    } else if (match[4]) {
      parts.push(
        <strong
          key={`bold-${keyIdx++}`}
          className="font-extrabold text-[var(--text-primary)]"
        >
          {match[4]}
        </strong>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function CardArticleBody({
  editorialArticle,
  excerpt,
  wireUrl,
  sourceName,
}: CardArticleBodyProps) {
  const [expanded, setExpanded] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewText, setPreviewText] = useState<string | null | undefined>(
    undefined
  );

  const promoCodes = useMemo(() => {
    if (!editorialArticle) return [];
    return extractPromoCodes(editorialArticle.body || []);
  }, [editorialArticle]);

  const handleCopyCode = async (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard API may be unavailable in non-HTTPS contexts
    }
    recordPromoCodeCopy({
      brandSlug: editorialArticle?.brandSlug || "industry-wire",
      promoCode: code,
      articleSlug: editorialArticle?.slug || "",
    });
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 1800);
  };

  const handleToggleWirePreview = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewOpen) {
      setPreviewOpen(false);
      return;
    }
    setPreviewOpen(true);
    if (previewText !== undefined || !wireUrl) return;
    setPreviewLoading(true);
    try {
      const sub = await fetchArticleSubtitle(wireUrl);
      setPreviewText(sub);
    } finally {
      setPreviewLoading(false);
    }
  };

  const spottedStores = useMemo(() => {
    const text = editorialArticle
      ? [
          editorialArticle.quickFacts?.whereToGet,
          editorialArticle.title,
          editorialArticle.subtitle,
          editorialArticle.excerpt,
          ...(editorialArticle.body || []),
        ]
          .filter(Boolean)
          .join(" ")
      : excerpt;
    return extractSpottedStores(text, {
      excludeBrandSlug: editorialArticle?.brandSlug,
      maxStores: 3,
    });
  }, [editorialArticle, excerpt]);

  const storeBadges = spottedStores.length > 0 ? (
    <div className="flex flex-wrap items-center gap-1.5">
      {spottedStores.map((store) => (
        <span
          key={store.id}
          className="inline-flex items-center gap-1 rounded-full border border-teal-500/35 bg-teal-500/10 px-2 py-0.5 text-[10px] font-extrabold text-teal-700 dark:text-teal-300"
        >
          <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
          Spotted at {store.shortLabel}
        </span>
      ))}
    </div>
  ) : null;

  // --- BrandBite Original: Clean 4-line card preview + inline "Continue reading" ---
  if (editorialArticle && Array.isArray(editorialArticle.body) && editorialArticle.body.length > 0) {
    const paragraphs = editorialArticle.body;
    const hasMore = paragraphs.length > 1 || (paragraphs[0]?.length || 0) > 220;
    const visibleParagraphs = expanded ? paragraphs : paragraphs.slice(0, 1);
    const remainingCount = Math.max(1, paragraphs.length - 1);

    return (
      <div className="space-y-2.5">
        {storeBadges}

        {promoCodes.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-[var(--accent-brand)]/60 bg-[var(--bg-muted-card)] px-2.5 py-2 text-xs">
            <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-brand)]">
              <Tag className="w-3 h-3 shrink-0" aria-hidden="true" />
              {promoCodes.length === 1 ? "Promo Code:" : "Promo Codes:"}
            </span>
            {promoCodes.slice(0, 3).map((code) => {
              const isCopied = copiedCode === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={(e) => handleCopyCode(e, code)}
                  title={`Copy promo code ${code}`}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-brand)]/40 bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wide text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                >
                  <span>{code}</span>
                  {isCopied ? (
                    <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-70" aria-hidden="true" />
                  )}
                </button>
              );
            })}
            {copiedCode && (
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                Copied!
              </span>
            )}
          </div>
        )}

        <div className="space-y-2 text-sm text-[var(--text-secondary)] leading-relaxed">
          {visibleParagraphs.map((para, idx) => (
            <p key={idx} className={expanded ? "" : "snippet"}>
              {renderInlineRichText(para)}
            </p>
          ))}
        </div>

        {hasMore && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((prev) => !prev);
            }}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent-brand)] hover:underline cursor-pointer pt-0.5"
          >
            {expanded ? (
              <>
                <span>Show less</span>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>
                  Continue reading ({remainingCount}{" "}
                  {remainingCount === 1 ? "more paragraph" : "more paragraphs"})
                </span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </>
            )}
          </button>
        )}
      </div>
    );
  }

  // --- External Wire Dispatch (or Community Sighting) ---
  const canQuickPreview = Boolean(
    wireUrl &&
      wireUrl.startsWith("https://") &&
      !wireUrl.startsWith("https://news.google.com/")
  );
  const normalizedExcerpt = excerpt.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normalizedPreview = (previewText || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const previewAddsNewInfo =
    Boolean(previewText) &&
    normalizedPreview.length > 20 &&
    !normalizedExcerpt.includes(normalizedPreview.slice(0, 48)) &&
    !normalizedPreview.includes(normalizedExcerpt.slice(0, 48));

  return (
    <div className="space-y-2">
      {storeBadges}
      <p
        className={`${
          previewOpen ? "" : "snippet"
        } text-sm text-[var(--text-secondary)] leading-relaxed`}
      >
        {renderInlineRichText(excerpt)}
      </p>

      {canQuickPreview && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleToggleWirePreview}
            aria-expanded={previewOpen}
            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>{previewOpen ? "Hide quick preview" : "Quick preview"}</span>
            {previewOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {previewOpen && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3 space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
              {previewLoading ? (
                <div className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-brand)]" aria-hidden="true" />
                  <span>Loading article preview…</span>
                </div>
              ) : previewAddsNewInfo && previewText ? (
                <p className="text-[var(--text-primary)]">{previewText}</p>
              ) : (
                <p>
                  Full details are on{" "}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {sourceName || "the original publisher"}
                  </span>{" "}
                  — open below or jump into comments here on BrandBite.
                </p>
              )}
              <a
                href={wireUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 font-bold text-[var(--accent-brand)] hover:underline"
              >
                <span>Open full {sourceName || "source"} article</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
