"use client";

import React, { useEffect, useState } from "react";
import { Star, Trash2, Check } from "lucide-react";
import {
  makeRatingKey,
  removeFlavorRating,
  saveFlavorRating,
  useRatings,
  type CommunityRatingAggregate,
} from "@/lib/taste-profile";
import { showCopyToast } from "@/components/CopyToastHost";

interface FlavorStarRaterProps {
  itemId: string;
  flavorKey?: string;
  label: string;
  brand: string;
  brandSlug: string;
  category?: string;
  community?: CommunityRatingAggregate | null;
  compact?: boolean;
  allowNote?: boolean;
}

export function FlavorStarRater({
  itemId,
  flavorKey = "overall",
  label,
  brand,
  brandSlug,
  category,
  community,
  compact = false,
  allowNote = true,
}: FlavorStarRaterProps) {
  const { ratings } = useRatings();
  const ratingKey = makeRatingKey(itemId, flavorKey);
  const saved = ratings[ratingKey] || null;

  const [hovered, setHovered] = useState<number>(0);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(saved?.note || "");

  useEffect(() => {
    setNoteDraft(saved?.note || "");
  }, [saved?.note, ratingKey]);

  const activeStars = hovered || saved?.rating || 0;

  const handleRate = async (stars: number) => {
    await saveFlavorRating({
      itemId,
      flavorKey,
      label,
      brand,
      brandSlug,
      rating: stars,
      note: noteDraft,
      category,
    });
    showCopyToast(`Rated ${label} ${stars}/5★`);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saved) return;
    await saveFlavorRating({
      itemId,
      flavorKey,
      label,
      brand,
      brandSlug,
      rating: saved.rating,
      note: noteDraft,
      category,
    });
    setNoteOpen(false);
    showCopyToast("Saved your tasting note!");
  };

  if (compact) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[var(--text-primary)] leading-snug truncate">
              {label}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-[var(--text-secondary)]">
              {saved ? (
                <span className="text-amber-600 dark:text-amber-400 font-bold">
                  Your score: {saved.rating}/5★
                </span>
              ) : (
                <span>Tap stars to rate</span>
              )}
              {community && community.count > 0 && (
                <span>
                  • Avg {community.avg.toFixed(1)}★ ({community.count})
                </span>
              )}
            </div>
          </div>

          <div
            className="inline-flex items-center gap-0.5 shrink-0"
            role="group"
            aria-label={`Rate ${label} from 1 to 5 stars`}
            onMouseLeave={() => setHovered(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStars;
              return (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${label} ${star} out of 5 stars`}
                  aria-pressed={saved?.rating === star}
                  onMouseEnter={() => setHovered(star)}
                  onClick={() => void handleRate(star)}
                  className="p-0.5 rounded transition-transform hover:scale-110 cursor-pointer"
                >
                  <Star
                    className={`w-4 h-4 ${
                      filled
                        ? "text-amber-500 fill-amber-400"
                        : "text-[var(--text-secondary)]/45"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
            {saved && (
              <button
                type="button"
                aria-label={`Remove rating for ${label}`}
                title="Clear rating"
                onClick={() => {
                  removeFlavorRating(ratingKey);
                  setNoteOpen(false);
                  showCopyToast("Cleared rating.");
                }}
                className="ml-1 p-1 rounded text-[var(--text-secondary)] hover:text-red-500 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {allowNote && saved && !noteOpen && (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            {saved.note ? (
              <p className="text-[var(--text-secondary)] italic truncate">
                &ldquo;{saved.note}&rdquo;
              </p>
            ) : (
              <span className="text-[var(--text-secondary)]">Want to remember why?</span>
            )}
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="text-[var(--accent-brand)] font-bold hover:underline shrink-0 cursor-pointer"
            >
              {saved.note ? "Edit note" : "+ Add note"}
            </button>
          </div>
        )}

        {allowNote && saved && noteOpen && (
          <form onSubmit={handleSaveNote} className="flex items-center gap-1.5 pt-0.5">
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              maxLength={140}
              placeholder="Quick tasting note (e.g. super gooey, too sweet)..."
              className="theme-input flex-1 min-w-0 rounded-lg border px-2.5 py-1 text-xs focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-brand)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer shrink-0"
            >
              <Check className="w-3 h-3" aria-hidden="true" />
              Save
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
            {saved ? `Your Tasting Score: ${saved.rating}/5★` : "Tried this drop? Log your score"}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {community && community.count > 0
              ? `Community avg ${community.avg.toFixed(1)}★ (${community.count} ${
                  community.count === 1 ? "rating" : "ratings"
                }) • Powers your recommendations`
              : "Saves to My Ratings & sharpens your personal recommendations"}
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1"
          role="group"
          aria-label={`Rate ${label} from 1 to 5 stars`}
          onMouseLeave={() => setHovered(0)}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= activeStars;
            return (
              <button
                key={star}
                type="button"
                aria-label={`Rate ${star} out of 5 stars`}
                aria-pressed={saved?.rating === star}
                onMouseEnter={() => setHovered(star)}
                onClick={() => void handleRate(star)}
                className="p-1 rounded-lg hover:bg-[var(--bg-subtle)] transition-transform hover:scale-110 cursor-pointer"
              >
                <Star
                  className={`w-5 h-5 ${
                    filled
                      ? "text-amber-500 fill-amber-400"
                      : "text-[var(--text-secondary)]/45"
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
          {saved && (
            <button
              type="button"
              aria-label="Clear rating"
              title="Clear rating"
              onClick={() => {
                removeFlavorRating(ratingKey);
                setNoteOpen(false);
                showCopyToast("Cleared rating.");
              }}
              className="ml-1 p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {allowNote && saved && !noteOpen && (
        <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-[var(--border-subtle)]">
          {saved.note ? (
            <p className="text-[var(--text-secondary)] italic truncate">
              &ldquo;{saved.note}&rdquo;
            </p>
          ) : (
            <span className="text-[var(--text-secondary)]">Add a quick tasting note to your log</span>
          )}
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="text-[var(--accent-brand)] font-bold hover:underline shrink-0 cursor-pointer"
          >
            {saved.note ? "Edit note" : "+ Add note"}
          </button>
        </div>
      )}

      {allowNote && saved && noteOpen && (
        <form onSubmit={handleSaveNote} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            maxLength={140}
            placeholder="Quick tasting note..."
            className="theme-input flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-brand)] px-3 py-1.5 text-xs font-bold text-white cursor-pointer shrink-0"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Save
          </button>
        </form>
      )}
    </div>
  );
}
