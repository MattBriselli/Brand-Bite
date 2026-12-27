"use client";

import { useEffect, useState } from "react";
import {
  attemptAutoReloadOnce,
  isStaleDeployError,
  triggerCleanReload,
} from "@/components/ErrorFallbackView";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>
          {stale
            ? "Fresh Menu Ready — BrandBite"
            : "Kitchen Hiccup — BrandBite"}
        </title>
        <style>{`
          :root {
            --bb-bg: #faf7f2;
            --bb-card: #ffffff;
            --bb-muted: #f5efe6;
            --bb-border: #e7dfd3;
            --bb-text: #1c1917;
            --bb-sub: #57534e;
            --bb-accent: #c2410c;
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --bb-bg: #12100e;
              --bb-card: #1c1917;
              --bb-muted: #292524;
              --bb-border: #332e2a;
              --bb-text: #faf7f2;
              --bb-sub: #a8a29e;
              --bb-accent: #ea580c;
            }
          }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px 16px;
            background: var(--bb-bg);
            color: var(--bb-text);
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            -webkit-font-smoothing: antialiased;
          }
          .bb-card {
            width: 100%;
            max-width: 500px;
            background: var(--bb-card);
            border: 1px solid var(--bb-border);
            border-radius: 24px;
            overflow: hidden;
            box-shadow: 0 12px 32px rgba(0, 0, 0, 0.08);
          }
          .bb-hero {
            position: relative;
            height: 140px;
            background: #181512;
            overflow: hidden;
          }
          .bb-hero img.bb-banner {
            width: 100%;
            height: 100%;
            object-fit: cover;
            opacity: 0.85;
            display: block;
          }
          .bb-hero-scrim {
            position: absolute;
            inset: 0;
            background: linear-gradient(to top, var(--bb-card), rgba(0, 0, 0, 0.28) 55%, rgba(0, 0, 0, 0.12));
          }
          .bb-avatar-wrap {
            position: absolute;
            bottom: 12px;
            left: 50%;
            transform: translateX(-50%);
            width: 64px;
            height: 64px;
            border-radius: 16px;
            border: 2px solid var(--bb-card);
            background: #181512;
            padding: 4px;
            box-shadow: 0 6px 18px rgba(0, 0, 0, 0.24);
          }
          .bb-avatar-wrap img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            display: block;
          }
          .bb-body {
            padding: 16px 28px 32px;
            text-align: center;
          }
          .bb-pill {
            display: inline-block;
            padding: 5px 12px;
            border-radius: 999px;
            background: rgba(194, 65, 12, 0.13);
            color: var(--bb-accent);
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.08em;
            text-transform: uppercase;
          }
          .bb-title {
            margin: 12px 0 8px;
            font-size: 26px;
            line-height: 1.18;
            font-weight: 900;
            letter-spacing: -0.02em;
          }
          .bb-copy {
            margin: 0 auto 22px;
            max-width: 400px;
            font-size: 14px;
            line-height: 1.55;
            color: var(--bb-sub);
          }
          .bb-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            justify-content: center;
          }
          .bb-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 11px 20px;
            border-radius: 12px;
            font-size: 14px;
            font-weight: 800;
            text-decoration: none;
            cursor: pointer;
            border: none;
          }
          .bb-btn-primary {
            background: var(--bb-accent);
            color: #ffffff;
          }
          .bb-btn-secondary {
            background: var(--bb-muted);
            color: var(--bb-text);
            border: 1px solid var(--bb-border);
          }
          .bb-links {
            margin-top: 16px;
            font-size: 12px;
            font-weight: 700;
            color: var(--bb-sub);
          }
          .bb-links a {
            color: var(--bb-sub);
            text-decoration: none;
            margin: 0 8px;
          }
          .bb-links a:hover {
            color: var(--bb-accent);
          }
          .bb-details {
            margin-top: 18px;
            text-align: left;
          }
          .bb-details summary {
            cursor: pointer;
            font-size: 11px;
            font-weight: 600;
            color: var(--bb-sub);
            text-align: center;
          }
          .bb-details pre {
            margin: 8px 0 0;
            padding: 10px 12px;
            border-radius: 10px;
            background: var(--bb-muted);
            font-size: 11px;
            white-space: pre-wrap;
            word-break: break-word;
            color: var(--bb-sub);
          }
        `}</style>
      </head>
      <body>
        <main className="bb-card">
          <div className="bb-hero">
            <img
              src="/brandbite-bluesky-banner.jpg"
              alt="BrandBite tracked food and snack brands"
              className="bb-banner"
            />
            <div className="bb-hero-scrim" />
            <div className="bb-avatar-wrap">
              <img src="/brandbite-avatar.svg" alt="BrandBite" />
            </div>
          </div>
          <div className="bb-body">
            <span className="bb-pill">
              {stale ? "Fresh Batch Just Dropped" : "Kitchen Hiccup"}
            </span>
            <h1 className="bb-title">
              {reloading
                ? "Grabbing the fresh menu…"
                : stale
                  ? "We just updated the menu!"
                  : "Oops — we dropped the tray on that one"}
            </h1>
            <p className="bb-copy">
              {reloading
                ? "Refreshing this tab so you get the latest drops, deals, and reviews."
                : stale
                  ? "This tab was holding onto an older version of BrandBite. Tap Refresh below to load the latest drops, deals, and reviews."
                  : "Something went sideways loading this page, and it's on us. Give it a quick refresh or jump back into the live feed."}
            </p>
            <div className="bb-actions">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={reloading}
                className="bb-btn bb-btn-primary"
              >
                {reloading
                  ? "Refreshing…"
                  : stale
                    ? "Refresh for Latest"
                    : "Refresh Page"}
              </button>
              <a href="/" className="bb-btn bb-btn-secondary">
                Back to Live Feed
              </a>
            </div>
            <div className="bb-links">
              <a href="/deals">Deals &amp; Codes</a>
              ·
              <a href="/brands">All Brands</a>
              ·
              <a href="/trackers">Menu Trackers</a>
            </div>
            {error?.message && (
              <details className="bb-details">
                <summary>Technical details</summary>
                <pre>
                  {error.name ? `${error.name}: ` : ""}
                  {error.message}
                </pre>
              </details>
            )}
          </div>
        </main>
      </body>
    </html>
  );
}
