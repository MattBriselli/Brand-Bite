"use client";

import React from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { SOCIAL_PROFILES } from "@/data/socials";
import { trackSocialClick } from "@/lib/analytics";
import { getActiveSeasonalTheme } from "@/config/seasonal-theme";

export function HomeSocialFollowBar() {
  return (
    <section
      aria-label="Follow BrandBite on social media"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3 shadow-xs"
    >
      <div className="min-w-0">
        <p className="text-sm font-extrabold text-[var(--text-primary)]">
          {getActiveSeasonalTheme().bannerEmoji} Save yourself 47 tabs of menu news
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          Follow BrandBite for daily drive-thru drops, limited-time menus &amp; fun snack launches.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {SOCIAL_PROFILES.filter((p) => Boolean(p.url)).map((profile) => (
          <a
            key={profile.id}
            href={profile.url!}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackSocialClick(profile.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors"
          >
            <span>{profile.label}</span>
            <span className="hidden sm:inline text-[var(--text-secondary)] font-medium">
              {profile.handle}
            </span>
            <ExternalLink className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
          </a>
        ))}
        <Link
          href="/newsletter"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:opacity-90 px-3 py-1.5 text-xs font-bold text-white transition-opacity"
        >
          Weekly Newsletter
        </Link>
      </div>
    </section>
  );
}
