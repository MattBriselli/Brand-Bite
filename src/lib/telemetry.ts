"use client";

const API_BASE = (
  process.env.NEXT_PUBLIC_SIGHTINGS_API_URL || "https://api.eatbrandbite.com/sightings"
).replace(/\/sightings\/?$/, "");

export type AuthFunnelStep =
  | "interstitial_shown"
  | "auth_started"
  | "handle_shown"
  | "completed";

/**
 * Returns true in SSR or automated WebDriver browsers (Playwright, Puppeteer, Selenium, etc.)
 * so telemetry beacons are never sent from synthetic runs.
 */
export function isAutomatedBrowser(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof navigator !== "undefined" && navigator.webdriver === true) {
    return true;
  }
  return false;
}

export function sendTelemetryBeacon(
  endpointPath: string,
  payload: Record<string, unknown>,
  options?: { preferSendBeacon?: boolean }
): void {
  if (isAutomatedBrowser()) return;

  const url = `${API_BASE}${endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`}`;
  const body = JSON.stringify(payload);

  if (options?.preferSendBeacon) {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([body], { type: "text/plain" });
        if (navigator.sendBeacon(url, blob)) return;
      }
    } catch {
      // Fall through to fetch
    }
  }

  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {
    // Non-blocking telemetry
  });
}

export function recordPromoCodeCopy(params: {
  brandSlug?: string;
  promoCode: string;
  articleSlug?: string;
}): void {
  const promoCode = (params.promoCode || "").trim().toUpperCase().slice(0, 40);
  if (promoCode.length < 2) return;

  sendTelemetryBeacon("/telemetry/promo-copy", {
    brandSlug: (params.brandSlug || "industry-wire").trim().toLowerCase().slice(0, 64),
    promoCode,
    articleSlug: (params.articleSlug || "").trim().toLowerCase().slice(0, 120),
  });
}

export function recordAuthFunnelStep(step: AuthFunnelStep): void {
  sendTelemetryBeacon("/telemetry/auth-funnel", { step });
}

export function recordSearchQuery(params: {
  query: string;
  resultsCount: number;
}): void {
  const cleaned = (params.query || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 80);
  if (cleaned.length < 2) return;

  sendTelemetryBeacon("/telemetry/search", {
    query: cleaned,
    zeroResults: params.resultsCount === 0,
  });
}

export function recordNewsletterSignup(placement: string): void {
  const cleanPlacement = (placement || "").trim().toLowerCase().slice(0, 40);
  if (!cleanPlacement) return;

  sendTelemetryBeacon(
    "/telemetry/newsletter-signup",
    { placement: cleanPlacement },
    { preferSendBeacon: true }
  );
}

export function recordShareClick(params: {
  path?: string;
  channel: string;
}): void {
  const fallbackPath =
    typeof window !== "undefined" ? window.location.pathname || "/" : "/";
  const path = (params.path || fallbackPath).trim().slice(0, 200);
  const channel = (params.channel || "copy_link").trim().toLowerCase().slice(0, 32);

  sendTelemetryBeacon("/telemetry/share", { path, channel });
}

export type OutboundSurface =
  | "tracker_product"
  | "tracker_menu"
  | "deals"
  | "specials"
  | "review"
  | "brand_hub"
  | "other";

export function recordOutboundClick(params: {
  surface: OutboundSurface;
  brandSlug?: string;
  itemSlug?: string;
  targetUrl: string;
}): void {
  if (!params.targetUrl) return;
  const brandSlug = (params.brandSlug || "unknown")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 64);
  const itemSlug = (params.itemSlug || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 96);

  sendTelemetryBeacon(
    "/telemetry/outbound-click",
    {
      surface: params.surface,
      brandSlug: brandSlug || "unknown",
      itemSlug,
      targetUrl: params.targetUrl.slice(0, 260),
    },
    { preferSendBeacon: true }
  );
}
