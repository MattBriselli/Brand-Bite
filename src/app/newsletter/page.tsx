import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail, Sparkles } from "lucide-react";
import { WeeklyBiteSignup } from "@/components/WeeklyBiteSignup";

export const metadata: Metadata = {
  title: "The Weekly Bite Newsletter — Free Friday Fast-Food & Snack Digest | BrandBite",
  description:
    "Get the best fast-food menu launches, snack aisle finds, verified promo codes, and weekend deals delivered free every Friday morning.",
  alternates: {
    canonical: "/newsletter",
  },
  openGraph: {
    title: "The Weekly Bite Newsletter | BrandBite",
    description:
      "Get the best fast-food menu launches, snack aisle finds, verified promo codes, and weekend deals delivered free every Friday morning.",
    url: "https://eatbrandbite.com/newsletter",
    siteName: "BrandBite",
    type: "website",
  },
};

export default function NewsletterPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to BrandBite
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            Free Friday Digest
          </span>
        </div>

        <h1 className="hero-headline font-black text-[var(--text-primary)]">
          The Weekly Bite Newsletter
        </h1>

        <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl">
          One upbeat, easy-to-skim Friday email rounding up the week&apos;s biggest fast-food menu drops, grocery snack finds, rotating specials, and active promo codes — zero fluff, unsubscribe in one click anytime.
        </p>
      </div>

      <WeeklyBiteSignup placement="home_banner" />

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[var(--accent-brand)]" aria-hidden="true" />
            Can&apos;t wait until Friday?
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Browse the Live Feed for real-time menu launches, deals, and grocery drops right now.
          </p>
        </div>
        <Link
          href="/live"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors"
        >
          Open Live Feed →
        </Link>
      </div>
    </div>
  );
}
