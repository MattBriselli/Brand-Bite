"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { GA_MEASUREMENT_ID } from "@/lib/analytics";
import { AUTH_CHANGED_EVENT, readGoogleSession } from "@/lib/google-auth";
import {
  extractUiClickFromEvent,
  isAutomatedBrowser,
  isNonProductionHost,
  isOwnerAnalyticsSession,
  recordUiClick,
  syncAnalyticsOptOutFromUrl,
} from "@/lib/telemetry";
import { showCopyToast } from "@/components/CopyToastHost";

const CF_BEACON_TOKEN =
  process.env.NEXT_PUBLIC_CF_BEACON_TOKEN || "65135ae112da4219a160fd70c7e49f83";

const TELEMETRY_URL = "https://api.eatbrandbite.com/telemetry/pageview";
const VISITOR_KEY = "brandbite:pv-vid";

function getPersistentVisitorId(): string {
  const makeId = () =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  try {
    let vid = localStorage.getItem(VISITOR_KEY);
    if (!vid) {
      vid = makeId();
      localStorage.setItem(VISITOR_KEY, vid);
    }
    return vid;
  } catch {
    try {
      let sid = sessionStorage.getItem(VISITOR_KEY);
      if (!sid) {
        sid = makeId();
        sessionStorage.setItem(VISITOR_KEY, sid);
      }
      return sid;
    } catch {
      return "";
    }
  }
}

export function AnalyticsProvider() {
  const pathname = usePathname();
  const [analyticsReady, setAnalyticsReady] = useState(false);
  const [excludeThirdParty, setExcludeThirdParty] = useState(true);

  useEffect(() => {
    const toggled = syncAnalyticsOptOutFromUrl();
    if (toggled === "muted") {
      showCopyToast("Owner mode ON — excluded from public traffic (tracked under Owner toggle).");
    } else if (toggled === "enabled") {
      showCopyToast("Public analytics re-enabled on this device.");
    }

    const syncExclusion = () => {
      setExcludeThirdParty(
        isNonProductionHost() || isAutomatedBrowser() || isOwnerAnalyticsSession()
      );
      setAnalyticsReady(true);
    };
    syncExclusion();
    window.addEventListener(AUTH_CHANGED_EVENT, syncExclusion);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, syncExclusion);
  }, []);

  useEffect(() => {
    if (!pathname || isNonProductionHost() || isAutomatedBrowser()) return;
    if (pathname === "/drops-inbox" || pathname.startsWith("/drops-inbox/")) return;
    syncAnalyticsOptOutFromUrl();
    const session = readGoogleSession();
    const authState = isOwnerAnalyticsSession()
      ? "owner"
      : session
        ? "logged_in"
        : "logged_out";
    const sessionId = getPersistentVisitorId();
    fetch(TELEMETRY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathname, authState, sessionId }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  // Global site-wide delegated click tracking (captures nav, shelves, cards, CTAs & outbound taps)
  useEffect(() => {
    const onDocumentClick = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const currentPath =
        pathname || (typeof window !== "undefined" ? window.location.pathname : "/");
      const clickEvent = extractUiClickFromEvent(e.target, currentPath);
      if (clickEvent) {
        recordUiClick(clickEvent);
      }
    };
    document.addEventListener("click", onDocumentClick, { capture: true });
    return () => document.removeEventListener("click", onDocumentClick, { capture: true });
  }, [pathname]);

  const loadThirdParty = analyticsReady && !excludeThirdParty;

  return (
    <>
      {loadThirdParty && GA_MEASUREMENT_ID && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
            strategy="afterInteractive"
          />
          <Script id="brandbite-ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('js', new Date());
              gtag('config', '${GA_MEASUREMENT_ID}');
            `}
          </Script>
        </>
      )}

      {loadThirdParty && CF_BEACON_TOKEN && (
        <Script
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon={JSON.stringify({ token: CF_BEACON_TOKEN })}
          strategy="afterInteractive"
        />
      )}
    </>
  );
}
