"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Cake, Check, ChevronDown, ChevronUp, ExternalLink, Leaf, Link2 } from "lucide-react";
import { showCopyToast } from "@/components/CopyToastHost";
import { BrandLogo } from "@/components/BrandLogo";
import { recordShareClick } from "@/lib/telemetry";

interface BirthdayFreebie {
  brand: string;
  brandSlug: string;
  category: "coffee" | "sweets" | "food";
  perk: string;
  requirement: string;
  signupUrl: string;
  dairyFreeNote?: string;
}

export const BIRTHDAY_FREEBIES_LAST_VERIFIED = "2026-12-28";

const BIRTHDAY_FREEBIES: BirthdayFreebie[] = [
  {
    brand: "Starbucks",
    brandSlug: "starbucks",
    category: "coffee",
    perk: "1 free handcrafted drink or food item of any size",
    requirement: "Starbucks Rewards (join 7+ days ahead & make 1 Star-earning purchase/year)",
    signupUrl: "https://www.starbucks.com/rewards",
    dairyFreeNote: "Oat, almond, soy & coconut milk swaps included",
  },
  {
    brand: "Dutch Bros",
    brandSlug: "dutch-bros",
    category: "coffee",
    perk: "1 free drink of any size on your birthday",
    requirement: "Dutch Rewards app (valid for 30 days)",
    signupUrl: "https://www.dutchbros.com/rewards",
    dairyFreeNote: "Oat, almond & coconut milk + dairy-free Rebels",
  },
  {
    brand: "Baskin-Robbins",
    brandSlug: "baskin-robbins",
    category: "sweets",
    perk: "1 free 2.5 oz scoop (or swirl) via Birthday Club",
    requirement: "Baskin-Robbins Rewards / Birthday Club",
    signupUrl: "https://www.baskinrobbins.com/en/rewards",
    dairyFreeNote: "Works on Non-Dairy Cookies 'n Crème & Jamoca Chip",
  },
  {
    brand: "Dairy Queen",
    brandSlug: "dairy-queen",
    category: "sweets",
    perk: "BOGO Blizzard® coupon or birthday surprise offer",
    requirement: "DQ Rewards app (varies by franchise)",
    signupUrl: "https://www.dairyqueen.com/en-us/dq-rewards/",
  },
  {
    brand: "Crumbl",
    brandSlug: "crumbl",
    category: "sweets",
    perk: "1 free single cookie voucher",
    requirement: "Crumbl Rewards (Silver tier+ in app)",
    signupUrl: "https://crumblcookies.com/rewards",
  },
  {
    brand: "Krispy Kreme",
    brandSlug: "krispy-kreme",
    category: "sweets",
    perk: "Free 3-pack of Original Glazed® doughnuts",
    requirement: "Krispy Kreme Rewards (valid during birthday month)",
    signupUrl: "https://www.krispykreme.com/rewards",
  },
  {
    brand: "Ben & Jerry's",
    brandSlug: "ben-and-jerrys",
    category: "sweets",
    perk: "Free scoop at participating Scoop Shops",
    requirement: "Flavor Fanatics email club",
    signupUrl: "https://www.benjerry.com/about-us/flavor-fanatics",
    dairyFreeNote: "Great oat-milk non-dairy scoop selection",
  },
  {
    brand: "Jersey Mike's",
    brandSlug: "jersey-mikes",
    category: "food",
    perk: "Free regular sub (72 Shore Points credited)",
    requirement: "MyMike's email club (1 sub purchase in past year)",
    signupUrl: "https://www.jerseymikes.com/mymikes",
  },
  {
    brand: "Chick-fil-A",
    brandSlug: "chick-fil-a",
    category: "food",
    perk: "Free treat, dessert, or entree (scales by tier)",
    requirement: "Chick-fil-A One app (valid 30 days)",
    signupUrl: "https://www.chick-fil-a.com/one",
  },
  {
    brand: "IHOP",
    brandSlug: "ihop",
    category: "food",
    perk: "Free full stack of Original Buttermilk Pancakes",
    requirement: "IHOP International Bank of Pancakes (5 PanCoins)",
    signupUrl: "https://www.ihop.com/en/rewards",
  },
  {
    brand: "Denny's",
    brandSlug: "dennys",
    category: "food",
    perk: "Free Everyday Value Slam® during your birthday month",
    requirement: "Denny's Rewards app",
    signupUrl: "https://www.dennys.com/rewards",
  },
  {
    brand: "Red Robin",
    brandSlug: "red-robin",
    category: "food",
    perk: "Free Birthday Burger during your birthday month",
    requirement: "Red Robin Royalty (requires $4.99+ min spend / recent visit)",
    signupUrl: "https://www.redrobin.com/rewards",
  },
  {
    brand: "Panera Bread",
    brandSlug: "panera-bread",
    category: "food",
    perk: "Free pastry, bakery sweet, or $2 off order",
    requirement: "MyPanera Rewards",
    signupUrl: "https://www.panerabread.com/en-us/mypanera/meet-mypanera.html",
  },
  {
    brand: "Chipotle",
    brandSlug: "chipotle",
    category: "food",
    perk: "Free guacamole with $5+ entree purchase",
    requirement: "Chipotle Rewards",
    signupUrl: "https://www.chipotle.com/rewards",
    dairyFreeNote: "Guac is naturally vegan & dairy-free",
  },
];

const CATEGORY_TABS = [
  { id: "all", label: "All (14)" },
  { id: "sweets", label: "Ice Cream & Sweets" },
  { id: "coffee", label: "Coffee" },
  { id: "food", label: "Fast Food & Sit-Down" },
] as const;

export function BirthdayFreebiesGuide() {
  const [expanded, setExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [tab, setTab] = useState<(typeof CATEGORY_TABS)[number]["id"]>("all");

  // Auto-expand when a visitor lands directly via /deals#birthday-freebies
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#birthday-freebies") {
      setExpanded(true);
    }
  }, []);

  const handleCopySectionLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${window.location.pathname}#birthday-freebies`
        : "https://eatbrandbite.com/deals#birthday-freebies";
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard errors
    }
    try {
      window.history.replaceState(null, "", `${window.location.pathname}#birthday-freebies`);
    } catch {
      // Ignore history errors
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
    recordShareClick({ path: url, channel: "copy_title_link" });
    showCopyToast("Section link copied!");
  };

  const visible = useMemo(
    () =>
      tab === "all"
        ? BIRTHDAY_FREEBIES
        : BIRTHDAY_FREEBIES.filter((b) => b.category === tab),
    [tab]
  );

  return (
    <section
      id="birthday-freebies"
      aria-labelledby="birthday-freebies-heading"
      className="scroll-mt-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12"
    >
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div
          onClick={() => setExpanded((prev) => !prev)}
          role="button"
          tabIndex={0}
          aria-expanded={expanded}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setExpanded((prev) => !prev);
            }
          }}
          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-muted-card)]/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 shrink-0">
              <Cake className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="birthday-freebies-heading"
                  className="text-sm sm:text-base font-black text-[var(--text-primary)]"
                >
                  Evergreen Birthday Freebies Directory
                </h2>
                <button
                  type="button"
                  onClick={handleCopySectionLink}
                  aria-label="Copy link to Evergreen Birthday Freebies Directory"
                  title="Copy link to this section"
                  className="inline-flex items-center justify-center p-1 rounded-md text-[var(--text-secondary)] opacity-45 hover:opacity-100 hover:text-[var(--accent-brand)] transition-opacity cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
                <span className="inline-flex items-center rounded-full bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                  {BIRTHDAY_FREEBIES.length} chains
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Quick-reference rewards programs worth joining at least 1–2 weeks before your birthday.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent-brand)] shrink-0">
            {expanded ? "Hide" : "Browse"}
            {expanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </span>
        </div>

        {expanded && (
          <div className="border-t border-[var(--border-subtle)] px-5 py-4 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter birthday freebies">
              {CATEGORY_TABS.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? "bg-[var(--accent-brand)] text-white"
                        : "bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visible.map((item) => (
                <div
                  key={item.brandSlug}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]/50 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/brands/${item.brandSlug}`}
                        className="inline-flex items-center gap-2 text-sm font-black text-[var(--text-primary)] hover:text-[var(--accent-brand)] transition-colors min-w-0"
                      >
                        <BrandLogo slug={item.brandSlug} name={item.brand} size="xs" />
                        <span className="truncate">{item.brand}</span>
                      </Link>
                      <a
                        href={item.signupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-brand)] hover:underline shrink-0"
                      >
                        Join
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {item.perk}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      {item.requirement}
                    </p>
                  </div>

                  {item.dairyFreeNote && (
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <Leaf className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {item.dairyFreeNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
