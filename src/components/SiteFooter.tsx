"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, MessageSquarePlus } from "lucide-react";
import { BrandBiteMark } from "@/components/BrandBiteMark";
import { SOCIAL_PROFILES } from "@/data/socials";
import { BRANDS } from "@/data/articles";
import { BRAND_CATALOGS } from "@/data/brand-catalogs";
import { trackSocialClick } from "@/lib/analytics";
import { WeeklyBiteSignup } from "@/components/WeeklyBiteSignup";
import { FeedbackModal } from "@/components/FeedbackModal";
import { getActiveSeasonalTheme } from "@/config/seasonal-theme";

export function SiteFooter() {
  const pathname = usePathname();
  const isNewsletterPage = pathname === "/newsletter" || pathname === "/newsletter/";
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const seasonalTheme = getActiveSeasonalTheme();

  const handleLimitedTimeClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      typeof window !== "undefined" &&
      (window.location.pathname === "/" ||
        window.location.pathname === "/live" ||
        window.location.pathname === "/live/")
    ) {
      e.preventDefault();
      window.dispatchEvent(
        new CustomEvent("brandbite:apply-filter", {
          detail: { type: "Limited-Time Offer" },
        })
      );
      document.getElementById("feed")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <footer
      className="mt-auto border-t border-[var(--border-footer)] bg-[var(--bg-footer)] text-[#d6cfc7]"
      style={{ overflowAnchor: "none" }}
    >
      {seasonalTheme.showRibbon && (
        <div className="holiday-ribbon" aria-hidden="true" />
      )}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8 space-y-10">
        {/* Compact Footer Newsletter Signup (hidden on /newsletter to avoid duplicate form) */}
        {!isNewsletterPage && <WeeklyBiteSignup placement="footer" compact />}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pt-2">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <BrandBiteMark className="w-10 h-10 shrink-0" />
              <span className="text-xl font-black tracking-tight text-white">
                BRAND<span className="text-[#f97316]">BITE</span>
              </span>
            </div>
            <p className="text-sm text-[#a8a096] leading-relaxed">
              Live fast-food menu news, weekly rotating specials, brand crossovers, weekly polls, verified promo codes, and full-context BrandBite Originals across {BRANDS.length} chains &amp; snack brands.
            </p>
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2f523d] bg-[#1b2f23] hover:border-[#f97316] hover:text-white px-3.5 py-2 text-xs font-extrabold text-[#f3ece4] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-[#f97316]" aria-hidden="true" />
              Send Feedback
            </button>
          </div>

          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3">
              Sections
            </h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/live" className="hover:text-white transition-colors">
                  Live Fast Food &amp; Snack Feed
                </Link>
              </li>
              <li>
                <a href="/live.xml" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                  Live Wire RSS Feed (.xml)
                </a>
              </li>
              <li>
                <Link href="/newsletter" className="hover:text-white transition-colors">
                  The Weekly Bite Newsletter
                </Link>
              </li>
              <li>
                <Link
                  href="/?type=Limited-Time+Offer#feed"
                  onClick={handleLimitedTimeClick}
                  className="hover:text-white transition-colors"
                >
                  Limited-Time Offers
                </Link>
              </li>
              <li>
                <Link href="/deals" className="hover:text-white transition-colors">
                  Deals &amp; Promo Codes
                </Link>
              </li>
              <li>
                <Link href="/specials" className="hover:text-white transition-colors">
                  Specials On Now (Weekly Drops)
                </Link>
              </li>
              <li>
                <Link href="/trackers" className="hover:text-white transition-colors">
                  Interactive Menu Trackers ({Object.keys(BRAND_CATALOGS).length})
                </Link>
              </li>
              <li>
                <Link href="/polls" className="hover:text-white transition-colors">
                  Weekly Polls &amp; Matchups
                </Link>
              </li>
              <li>
                <Link href="/taste" className="hover:text-white transition-colors">
                  Taste Profiles &amp; Twins
                </Link>
              </li>
              <li>
                <Link href="/crossovers" className="hover:text-white transition-colors">
                  Brand Crossovers &amp; Collabs
                </Link>
              </li>
              <li>
                <Link href="/map" className="hover:text-white transition-colors">
                  Global Drops Map
                </Link>
              </li>
              <li>
                <Link href="/reviews" className="hover:text-white transition-colors">
                  Original Reviews &amp; Rubric
                </Link>
              </li>
              <li>
                <Link href="/brands" className="hover:text-white transition-colors">
                  Brands A–Z Directory
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-white transition-colors">
                  About BrandBite &amp; Editorial Standards
                </Link>
              </li>
              <li>
                <Link href="/press" className="hover:text-white transition-colors">
                  Press &amp; Brand Inquiries
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3">
              Popular Chains
            </h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/brands/ihop" className="hover:text-white transition-colors">
                  IHOP
                </Link>
              </li>
              <li>
                <Link href="/brands/taco-bell" className="hover:text-white transition-colors">
                  Taco Bell
                </Link>
              </li>
              <li>
                <Link href="/brands/crumbl" className="hover:text-white transition-colors">
                  Crumbl
                </Link>
              </li>
              <li>
                <Link href="/brands/burger-king" className="hover:text-white transition-colors">
                  Burger King
                </Link>
              </li>
              <li>
                <Link href="/brands/mcdonalds" className="hover:text-white transition-colors">
                  McDonald&apos;s
                </Link>
              </li>
              <li>
                <Link href="/brands/dunkin" className="hover:text-white transition-colors">
                  Dunkin&apos;
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3">
              Follow BrandBite
            </h2>
            <ul className="space-y-2.5 text-sm">
              {SOCIAL_PROFILES.map((profile) => (
                <li key={profile.id}>
                  {profile.url ? (
                    <a
                      href={profile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackSocialClick(profile.id)}
                      className="inline-flex items-center gap-1.5 text-white hover:text-[#f97316] font-semibold transition-colors"
                    >
                      <span>{profile.label}</span>
                      <span className="text-xs text-[#a8a096]">({profile.handle})</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="block">
                      <strong className="text-white">{profile.label}:</strong>{" "}
                      <span className="text-xs text-[#a8a096]">{profile.handle}</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-[#2c2621] py-5 px-4 text-center text-xs text-[#a8a096] space-y-1.5">
        <p>
          &copy; {new Date().getFullYear()} BrandBite. Syndicated headlines and thumbnails belong to their respective publishers and restaurant chains.
        </p>
        <p className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/about" className="hover:text-white underline underline-offset-4 transition-colors">
            About BrandBite
          </Link>
          <span aria-hidden="true">•</span>
          <Link href="/privacy" className="hover:text-white underline underline-offset-4 transition-colors">
            Privacy &amp; Advertising Disclosure
          </Link>
          <span aria-hidden="true">•</span>
          <button
            type="button"
            onClick={() => setFeedbackOpen(true)}
            className="hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
          >
            Send Feedback
          </button>
          <span aria-hidden="true">•</span>
          <a href="mailto:hello@eatbrandbite.com" className="hover:text-white underline underline-offset-4 transition-colors">
            Press &amp; Newsroom Tips: hello@eatbrandbite.com
          </a>
        </p>
      </div>
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </footer>
  );
}
