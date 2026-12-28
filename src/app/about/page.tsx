import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Sparkles,
  CheckCircle2,
  Star,
  Flame,
  ShieldCheck,
  Mail,
  ArrowRight,
  Heart,
} from "lucide-react";
import { BRANDS } from "@/data/articles";
import { CopyableTitle } from "@/components/CopyableTitle";

export const metadata: Metadata = {
  title: "About BrandBite — Fast-Food & Snack Drops, Taste Ratings & Editorial Standards",
  description:
    "Learn how BrandBite tracks fast-food menu launches, grocery snack finds, rotating weekly specials, verified promo codes, and community flavor ratings.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    title: "About BrandBite — Editorial Standards & How It Works",
    description:
      "Independent fast-food & snack discovery hub with live menu tracking, original photography, community flavor ratings, and verified promo codes.",
    url: "https://eatbrandbite.com/about",
    siteName: "BrandBite",
    type: "website",
  },
};

export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <header className="space-y-4">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-muted-card)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          About BrandBite
        </span>
        <CopyableTitle
          as="h1"
          href="/about"
          className="hero-headline font-black text-[var(--text-primary)]"
        >
          Your Personal Hub for Fast-Food Drops, Grocery Finds &amp; Flavor Ratings
        </CopyableTitle>
        <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
          EatBrandBite is an independent food-discovery publication built for people who genuinely love spotting new drive-thru releases, limited-time grocery snacks, rotating bakery menus, and deals worth claiming — without wading through pop-up clutter or rage-bait.
        </p>

        {/* Real first-hand BrandBite photography strip (Rule 4: Photos First) */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-2">
          <Link
            href="/reviews/ben-and-jerrys-razz-up-crackling-fudge-ice-cream-2026"
            className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)] shadow-2xs"
          >
            <img
              src="/images/posts/ben-and-jerrys-razz-up-2026.jpg"
              alt="Ben & Jerry's Razz Up Limited Batch pint taste test"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-2 text-[11px] font-extrabold text-white truncate">
              First-Hand Taste Tests
            </span>
          </Link>
          <Link
            href="/reviews/entenmanns-hot-cocoa-marshmallow-donuts-review-2026"
            className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)] shadow-2xs"
          >
            <img
              src="/images/posts/entenmanns-hot-cocoa-marshmallow-donuts-review-2026.jpg"
              alt="Entenmann's Hot Cocoa & Marshmallow Donuts photographed on the table"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-2 text-[11px] font-extrabold text-white truncate">
              Real Table Photos
            </span>
          </Link>
          <Link
            href="/reviews/2026-holiday-fast-food-and-snack-drops"
            className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-subtle)] shadow-2xs"
          >
            <img
              src="/images/posts/christmas-2026-roundup.jpg"
              alt="Seasonal grocery aisle snack finds rounded up on BrandBite"
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-2 text-[11px] font-extrabold text-white truncate">
              Grocery Aisle Finds
            </span>
          </Link>
        </div>
      </header>

      <section id="what-you-can-do" className="scroll-mt-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-4">
        <CopyableTitle
          as="h2"
          anchor="what-you-can-do"
          className="text-xl font-black text-[var(--text-primary)] inline-flex items-center gap-2"
        >
          <Flame className="w-5 h-5 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
          What You Can Do on BrandBite
        </CopyableTitle>
        <ul className="space-y-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" aria-hidden="true" />
            <span>
              <strong className="text-[var(--text-primary)]">Track Live Menu Drops &amp; Weekly Specials:</strong>{" "}
              Follow rotating lineups like Crumbl&apos;s weekly cookies, Salt &amp; Straw, Jeni&apos;s, Insomnia Cookies, PopUp Bagels, and {BRANDS.length} national chains &amp; snack brands in one clean feed.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <Star className="w-4 h-4 text-amber-500 shrink-0 mt-1" aria-hidden="true" />
            <span>
              <strong className="text-[var(--text-primary)]">Rate Flavors &amp; Build Your Personal Brand Hub:</strong>{" "}
              Log 1–5 star ratings and tasting notes on weekly cookies, pints, and menu drops, follow your favorite chains, and customize which modules appear on your homepage.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <Heart className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-1" aria-hidden="true" />
            <span>
              <strong className="text-[var(--text-primary)]">Smarter Recommendations &amp; Fun Weekly Polls:</strong>{" "}
              Even without an account, BrandBite adapts to what you browse and rate — surfacing new flavors you&apos;re likely to enjoy alongside quick community matchups.
            </span>
          </li>
        </ul>
      </section>

      <section id="editorial-standards" className="scroll-mt-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-4">
        <CopyableTitle
          as="h2"
          anchor="editorial-standards"
          className="text-xl font-black text-[var(--text-primary)] inline-flex items-center gap-2"
        >
          <ShieldCheck className="w-5 h-5 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
          Our Editorial &amp; Quality Standards
        </CopyableTitle>
        <div className="space-y-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
          <p>
            <strong className="text-[var(--text-primary)]">Verified Details, Zero Clickbait:</strong>{" "}
            Every BrandBite Original puts real specifics up front — exact flavor names, prices, launch and end dates, participating stores, verified promo codes, and direct links to official brand pages so you can actually find or claim what we cover.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">Real Photography &amp; Honest Reviews:</strong>{" "}
            Every review is tasted and photographed directly by EatBrandBite with honest scores and zero calorie counting. Original posts from EatBrandBite and the BrandBite Desk are clearly labeled alongside our live news wire.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">Dairy-Free &amp; Oat-Milk Watch:</strong>{" "}
            Whenever we cover ice cream, milkshakes, lattes, cold foam, or bakery treats, we make a point to check and call out dairy-free and oat-milk options whenever brands offer them.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">Upbeat, Useful, Zero Rage-Bait:</strong>{" "}
            BrandBite focuses on food discovery, fun collaborations, and real deals — we deliberately keep outrage bait and doom-scrolling out of our spotlight feeds.
          </p>
        </div>
      </section>

      <section id="get-in-touch" className="scroll-mt-24 rounded-2xl border theme-band p-6 sm:p-8 space-y-4">
        <CopyableTitle
          as="h2"
          anchor="get-in-touch"
          className="text-lg font-black text-[var(--text-primary)] inline-flex items-center gap-2"
        >
          <Mail className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
          Get in Touch
        </CopyableTitle>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          Spotted a new snack in the grocery aisle, have a menu correction, or want to send an official press release? Reach our editorial desk anytime at{" "}
          <a
            href="mailto:hello@eatbrandbite.com"
            className="font-bold text-[var(--accent-brand)] underline underline-offset-2"
          >
            hello@eatbrandbite.com
          </a>{" "}
          or visit our{" "}
          <Link href="/press" className="font-bold text-[var(--accent-brand)] underline underline-offset-2">
            Press &amp; Newsroom page
          </Link>
          . You can also review our{" "}
          <Link href="/privacy" className="font-bold text-[var(--accent-brand)] underline underline-offset-2">
            Privacy &amp; Advertising Disclosure
          </Link>
          .
        </p>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <Link
            href="/specials"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-[var(--pill-active-text)] transition-colors"
          >
            Rate Weekly Specials
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/reviews"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors"
          >
            Read BrandBite Originals
          </Link>
          <Link
            href="/polls"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-4 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors"
          >
            Vote in Weekly Polls
          </Link>
        </div>
      </section>
    </div>
  );
}
