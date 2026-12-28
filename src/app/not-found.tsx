import Link from "next/link";
import { Compass, Flame, Home, Tag } from "lucide-react";
import { BRANDS } from "@/data/articles";

export default function NotFound() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="max-w-lg w-full overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-md">
        <div className="relative h-32 sm:h-36 w-full overflow-hidden bg-[#181512]">
          <img
            src="/brandbite-bluesky-banner.jpg"
            alt="BrandBite tracked food and snack brands"
            className="h-full w-full object-cover object-center opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-surface)] via-black/30 to-black/15" />
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
            <div className="h-16 w-16 rounded-2xl border-2 border-[var(--bg-surface)] bg-[#181512] p-1 shadow-lg">
              <img
                src="/brandbite-avatar.svg"
                alt="BrandBite"
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        </div>

        <div className="px-6 pb-7 pt-4 sm:px-8 sm:pb-8 text-center space-y-5">
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-brand)]/12 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              404 · Off the Menu
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight">
              We couldn&apos;t find that page
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-md mx-auto">
              That drop may have moved, expired, or sold out. Jump back into the live feed or browse all {BRANDS.length} tracked brands.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              href="/"
              className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--pill-active-bg)] px-5 py-2.5 text-sm font-extrabold text-[var(--pill-active-text)] hover:opacity-95 transition-opacity"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              Back to Live Feed
            </Link>
            <Link
              href="/brands"
              className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-4 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              All Brands
            </Link>
            <Link
              href="/deals"
              className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-4 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <Tag className="w-4 h-4 shrink-0" aria-hidden="true" />
              Deals
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
