"use client";

import { useEffect, useState } from "react";
import { Compass, Home, RefreshCw, Sparkles, Tag, UtensilsCrossed } from "lucide-react";

const STALE_RELOAD_KEY = "brandbite:stale-reload-ts";
const STALE_RELOAD_WINDOW_MS = 15_000;

export function isStaleDeployError(error?: Error | null): boolean {
  const text = `${error?.name || ""} ${error?.message || ""}`.toLowerCase();
  return (
    text.includes("chunkloaderror") ||
    text.includes("loading chunk") ||
    text.includes("loading css chunk") ||
    text.includes("failed to fetch dynamically imported module") ||
    text.includes("importing a module script failed") ||
    text.includes("error loading dynamically imported module") ||
    text.includes("failed to load script") ||
    text.includes("minified react error #418") ||
    text.includes("minified react error #423") ||
    text.includes("minified react error #425")
  );
}

export function triggerCleanReload(): void {
  try {
    sessionStorage.setItem(STALE_RELOAD_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors in private browsing.
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("_bb_r");
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

export function attemptAutoReloadOnce(error?: Error | null): boolean {
  if (!isStaleDeployError(error)) return false;
  try {
    const last = Number(sessionStorage.getItem(STALE_RELOAD_KEY) || "0");
    if (Date.now() - last < STALE_RELOAD_WINDOW_MS) {
      return false;
    }
    sessionStorage.setItem(STALE_RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

interface ErrorFallbackViewProps {
  error?: Error & { digest?: string };
  reset?: () => void;
}

export function ErrorFallbackView({ error, reset }: ErrorFallbackViewProps) {
  const stale = isStaleDeployError(error);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (attemptAutoReloadOnce(error)) {
      setReloading(true);
    }
  }, [error]);

  const handleRefresh = () => {
    setReloading(true);
    triggerCleanReload();
  };

  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4 py-12 sm:py-16">
      <div className="max-w-lg w-full overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-md">
        {/* Visual brand mosaic header */}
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

        {/* Body */}
        <div className="px-6 pb-7 pt-4 sm:px-8 sm:pb-8 text-center space-y-5">
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-brand)]/12 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-brand)]">
              {stale ? (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Fresh Batch Just Dropped
                </>
              ) : (
                <>
                  <UtensilsCrossed className="w-3.5 h-3.5" aria-hidden="true" />
                  Kitchen Hiccup
                </>
              )}
            </span>

            <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)] tracking-tight">
              {reloading
                ? "Grabbing the fresh menu…"
                : stale
                  ? "We just updated the menu!"
                  : "Oops — we dropped the tray on that one"}
            </h1>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-md mx-auto">
              {reloading
                ? "Refreshing this tab so you get the latest drops, deals, and reviews."
                : stale
                  ? "This tab was holding onto an older version of BrandBite. Tap Refresh below to load the latest drops, deals, and reviews."
                  : "Something went sideways loading this page, and it's on us. Give it a quick refresh or jump back into the live feed."}
            </p>
          </div>

          {/* Primary & secondary recovery actions */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={reloading}
              className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-brand)] px-5 py-2.5 text-sm font-extrabold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${reloading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {reloading ? "Refreshing…" : stale ? "Refresh for Latest" : "Refresh Page"}
            </button>

            {reset && !stale && (
              <button
                type="button"
                onClick={() => reset()}
                className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-4 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                Try Again
              </button>
            )}

            <a
              href="/"
              className="w-full sm:w-auto whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-4 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              Live Feed
            </a>
          </div>

          <div className="flex items-center justify-center gap-4 pt-1 text-xs font-bold text-[var(--text-secondary)]">
            <a
              href="/deals"
              className="inline-flex items-center gap-1 hover:text-[var(--accent-brand)] transition-colors"
            >
              <Tag className="w-3.5 h-3.5" aria-hidden="true" />
              Deals &amp; Codes
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/brands"
              className="inline-flex items-center gap-1 hover:text-[var(--accent-brand)] transition-colors"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              All Brands
            </a>
          </div>

          {error?.message && (
            <details className="pt-2 text-left">
              <summary className="cursor-pointer text-[11px] font-semibold text-[var(--text-muted)] text-center hover:text-[var(--text-secondary)]">
                Technical details
              </summary>
              <p className="mt-2 rounded-xl bg-[var(--bg-muted-card)] p-3 font-mono text-[11px] text-[var(--text-secondary)] break-words">
                {error.name ? `${error.name}: ` : ""}
                {error.message}
              </p>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
