"use client";

import React, { useState } from "react";
import { Star } from "lucide-react";
import {
  MAX_FOLLOWED_BRANDS,
  toggleFollowBrand,
  usePersonalization,
} from "@/lib/personalization";
import { showCopyToast } from "@/components/CopyToastHost";

interface FollowBrandButtonProps {
  brandSlug: string;
  brandName: string;
  size?: "xs" | "sm" | "md";
  className?: string;
  stopPropagation?: boolean;
}

export function FollowBrandButton({
  brandSlug,
  brandName,
  size = "md",
  className = "",
  stopPropagation = false,
}: FollowBrandButtonProps) {
  const { followedBrands } = usePersonalization();
  const [busy, setBusy] = useState(false);

  const normalized = brandSlug.trim().toLowerCase();
  if (!normalized || normalized === "industry-wire") return null;

  const isFollowing = followedBrands.includes(normalized);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (busy) return;
    setBusy(true);
    try {
      const res = await toggleFollowBrand(normalized);
      if (res.capped) {
        showCopyToast(`You can follow up to ${MAX_FOLLOWED_BRANDS} brands at a time.`);
      } else if (res.following) {
        showCopyToast(
          res.signedIn
            ? `Following ${brandName} — synced to your BrandBite account!`
            : `Following ${brandName} on this device — Sign in anytime to sync & get alerts.`
        );
      } else {
        showCopyToast(`Unfollowed ${brandName}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const sizeClasses =
    size === "xs"
      ? "px-2 py-0.5 text-[11px] gap-1 rounded-lg"
      : size === "sm"
      ? "px-2.5 py-1 text-xs gap-1.5 rounded-xl"
      : "px-3.5 py-2 text-xs sm:text-sm gap-1.5 rounded-xl";

  const iconClasses = size === "xs" ? "w-3 h-3" : "w-3.5 h-3.5";

  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={isFollowing}
      aria-label={isFollowing ? `Unfollow ${brandName}` : `Follow ${brandName}`}
      title={
        isFollowing
          ? `Following ${brandName} — click to unfollow`
          : `Follow ${brandName} for personalized feed & alerts`
      }
      onClick={handleClick}
      className={`inline-flex items-center justify-center font-extrabold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${sizeClasses} ${
        isFollowing
          ? "border border-[var(--accent-brand)] bg-[var(--accent-brand)] text-white shadow-2xs hover:bg-[var(--accent-brand-hover)]"
          : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
      } ${className}`}
    >
      <Star
        className={`${iconClasses} shrink-0 ${isFollowing ? "fill-current" : ""}`}
        aria-hidden="true"
      />
      <span>{isFollowing ? "Following" : "Follow"}</span>
    </button>
  );
}
