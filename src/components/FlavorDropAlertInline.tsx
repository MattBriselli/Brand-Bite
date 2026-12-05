"use client";

import React, { useState } from "react";
import { Bell, CheckCircle2, Mail, X } from "lucide-react";
import { NEWSLETTER_FORM_ACTION } from "@/data/socials";
import { recordNewsletterSignup } from "@/lib/telemetry";
import {
  markDropAlertEmailSaved,
  useDropAlertEmailSaved,
  type WatchedFlavorItem,
} from "@/lib/taste-profile";

interface FlavorDropAlertInlineProps {
  watchedItems: WatchedFlavorItem[];
  compact?: boolean;
}

export function FlavorDropAlertInline({
  watchedItems,
  compact = false,
}: FlavorDropAlertInlineProps) {
  const { saved, hydrated } = useDropAlertEmailSaved();
  const [dismissed, setDismissed] = useState(false);
  const [email, setEmail] = useState("");
  const [submittedLocal, setSubmittedLocal] = useState(false);

  if (!hydrated || saved || dismissed || watchedItems.length === 0) {
    return null;
  }

  const first = watchedItems[0];
  const extraCount = watchedItems.length - 1;
  const headline =
    extraCount > 0
      ? `Email me when ${first.name} + ${extraCount} more hit menus`
      : `Email me when ${first.name} hits menus`;

  if (submittedLocal) {
    return (
      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          Drop alerts enabled! You&apos;ll get The Weekly Bite plus alerts for your watched flavors.
        </span>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!email.trim() || !email.includes("@")) {
      e.preventDefault();
      return;
    }
    recordNewsletterSignup("flavor_watchlist");
    markDropAlertEmailSaved();
    if (!NEWSLETTER_FORM_ACTION) {
      e.preventDefault();
      setSubmittedLocal(true);
    }
  };

  return (
    <div
      className={`rounded-xl border border-[var(--accent-brand)]/35 bg-[var(--accent-brand)]/6 ${
        compact ? "p-3 space-y-2" : "p-3.5 sm:p-4 space-y-2.5"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <Bell
            className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[var(--text-primary)] leading-snug">
              {headline}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
              Free drop alerts + Friday&apos;s Weekly Bite — 1-click unsubscribe anytime.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss drop alert email prompt"
          className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <form
        method="POST"
        action={NEWSLETTER_FORM_ACTION || undefined}
        target="_blank"
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
      >
        <div className="relative flex-1 min-w-0">
          <Mail
            className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="email"
            name="email_address"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-label="Email address for flavor drop alerts"
            className="theme-input w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-xs focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-3.5 py-1.5 text-xs font-extrabold text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          Notify Me
        </button>
      </form>
    </div>
  );
}
