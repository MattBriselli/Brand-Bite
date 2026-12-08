import Link from "next/link";
import { Compass, Flame, Home, Tag } from "lucide-react";
import { BRANDS } from "@/data/articles";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center shadow-sm space-y-5">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#c2410c]/12 text-[var(--accent-brand)] mx-auto">
          <Flame className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent-brand)]">
            404 · Off the Menu
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            That drop may have moved or sold out. Jump back into the live feed or browse all {BRANDS.length} tracked brands.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-brand)] px-5 py-2.5 text-sm font-extrabold text-white hover:opacity-95 transition-opacity"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            Back to Live Feed
          </Link>
          <Link
            href="/brands"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-4 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            All Brands
          </Link>
          <Link
            href="/deals"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-4 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            <Tag className="w-4 h-4" aria-hidden="true" />
            Deals
          </Link>
        </div>
      </div>
    </div>
  );
}
