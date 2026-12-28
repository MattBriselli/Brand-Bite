"use client";

import { readGoogleSession } from "@/lib/google-auth";

const API_BASE = (
  process.env.NEXT_PUBLIC_SIGHTINGS_API_URL || "https://api.eatbrandbite.com/sightings"
).replace(/\/sightings\/?$/, "");

export const ANALYTICS_OPT_OUT_KEY = "ignore_analytics";
const OWNER_COOKIE_NAME = "bb_owner";

function setOwnerCookie(enabled: boolean): void {
  if (typeof document === "undefined") return;
  try {
    const host = (window.location?.hostname || "").toLowerCase();
    const isProdDomain = host === "eatbrandbite.com" || host.endsWith(".eatbrandbite.com");
    const domainPart = isProdDomain ? "; Domain=.eatbrandbite.com" : "";
    const securePart = window.location?.protocol === "https:" ? "; Secure" : "";
    const maxAge = enabled ? 31536000 : 0;
    const value = enabled ? "1" : "";
    document.cookie = `${OWNER_COOKIE_NAME}=${value}; Path=/${domainPart}; Max-Age=${maxAge}; SameSite=Lax${securePart}`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

function hasOwnerCookie(): boolean {
  if (typeof document === "undefined") return false;
  try {
    return /(?:^|;\s*)bb_owner=1(?:;|$)/.test(document.cookie || "");
  } catch {
    return false;
  }
}

export type AuthFunnelStep =
  | "interstitial_shown"
  | "auth_started"
  | "handle_shown"
  | "completed";

/**
 * Syncs `?ignore_analytics=1` / `?ignore_analytics=0` query param into localStorage
 * and strips the parameter from the address bar so it is never accidentally shared.
 */
export function syncAnalyticsOptOutFromUrl(): "muted" | "enabled" | null {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get(ANALYTICS_OPT_OUT_KEY);
    if (param !== "1" && param !== "0") return null;
    if (param === "1") {
      localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1");
      setOwnerCookie(true);
    } else {
      localStorage.removeItem(ANALYTICS_OPT_OUT_KEY);
      setOwnerCookie(false);
    }
    url.searchParams.delete(ANALYTICS_OPT_OUT_KEY);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    return param === "1" ? "muted" : "enabled";
  } catch {
    return null;
  }
}

export function isAnalyticsIgnored(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === "1") return true;
  } catch {
    // Fall through to cookie check
  }
  return hasOwnerCookie();
}

/**
 * True whenever this browser is explicitly marked as an owner device (`ignore_analytics=1`)
 * or signed into BrandBite as an owner (`session.isAuthor === true`).
 */
export function isOwnerAnalyticsSession(): boolean {
  if (isAnalyticsIgnored()) return true;
  try {
    return Boolean(readGoogleSession()?.isAuthor);
  } catch {
    return false;
  }
}

const PROD_TELEMETRY_HOSTS = new Set(["eatbrandbite.com", "www.eatbrandbite.com"]);

/**
 * Returns true on localhost, LAN IPs, Firebase staging (`*.web.app` / `*.firebaseapp.com`),
 * or any non-production hostname so local dev and bug bashes never pollute production analytics.
 */
export function isNonProductionHost(): boolean {
  if (typeof window === "undefined") return true;
  const host = (window.location?.hostname || "").toLowerCase();
  return !PROD_TELEMETRY_HOSTS.has(host);
}

/**
 * Returns true in SSR or automated/headless browsers (Playwright, Puppeteer, Selenium,
 * HeadlessChrome, etc.) so telemetry beacons are never sent from synthetic runs.
 */
export function isAutomatedBrowser(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof navigator !== "undefined") {
    if (navigator.webdriver === true) return true;
    const ua = navigator.userAgent || "";
    if (/HeadlessChrome|Playwright|Puppeteer|Selenium|PhantomJS/i.test(ua)) {
      return true;
    }
  }
  const w = window as unknown as Record<string, unknown>;
  if (
    "__playwright__binding__" in w ||
    "__pwInitScripts" in w ||
    "__puppeteer_evaluation_script__" in w ||
    "callPhantom" in w ||
    "_phantom" in w
  ) {
    return true;
  }
  return false;
}

export function sendTelemetryBeacon(
  endpointPath: string,
  payload: Record<string, unknown>,
  options?: { preferSendBeacon?: boolean }
): void {
  if (isNonProductionHost() || isAutomatedBrowser() || isOwnerAnalyticsSession()) return;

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

function mirrorToGa4(eventName: string, params?: Record<string, string>): void {
  if (isNonProductionHost() || isAutomatedBrowser() || isOwnerAnalyticsSession()) return;
  if (typeof window === "undefined") return;
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== "function") return;
  try {
    gtag("event", eventName, params);
  } catch {
    // Ignore analytics runtime errors (e.g., ad blockers)
  }
}

export function recordPromoCodeCopy(params: {
  brandSlug?: string;
  promoCode: string;
  articleSlug?: string;
}): void {
  const promoCode = (params.promoCode || "").trim().toUpperCase().slice(0, 40);
  if (promoCode.length < 2) return;

  const brandSlug = (params.brandSlug || "industry-wire").trim().toLowerCase().slice(0, 64);
  const articleSlug = (params.articleSlug || "").trim().toLowerCase().slice(0, 120);

  sendTelemetryBeacon("/telemetry/promo-copy", {
    brandSlug,
    promoCode,
    articleSlug,
  });
  mirrorToGa4("promo_code_copy", {
    brand_slug: brandSlug,
    promo_code: promoCode,
    ...(articleSlug ? { article_slug: articleSlug } : {}),
  });
}

export function recordAuthFunnelStep(step: AuthFunnelStep): void {
  sendTelemetryBeacon("/telemetry/auth-funnel", { step });
  mirrorToGa4("auth_funnel_step", { step });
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
  mirrorToGa4("share_click", { path: path.slice(0, 100), channel });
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
  skipGa4?: boolean;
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
  if (!params.skipGa4) {
    mirrorToGa4("outbound_click", {
      surface: params.surface,
      brand_slug: brandSlug || "unknown",
      ...(itemSlug ? { item_slug: itemSlug } : {}),
      destination_url: params.targetUrl.slice(0, 100),
    });
  }
}

export type UiClickElementType =
  | "nav"
  | "link"
  | "outbound"
  | "button"
  | "tab"
  | "card"
  | "brand_logo"
  | "cta"
  | "copy"
  | "other";

export interface UiClickEvent {
  pagePath: string;
  section: string;
  elementType: UiClickElementType;
  label: string;
  targetPath: string;
}

const CLICKABLE_SELECTOR =
  'a[href], button, [role="button"], [role="menuitem"], [role="tab"], [data-track-click]';

function slugifySection(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 48) || "page"
  );
}

function cleanLabelText(raw: string): string {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (!collapsed || collapsed.includes("@")) return "";
  return collapsed.slice(0, 64);
}

function resolveClickSection(el: Element): string {
  const explicit = el.closest("[data-track-section]");
  if (explicit) {
    const val = explicit.getAttribute("data-track-section");
    if (val) return slugifySection(val);
  }
  if (el.closest('[role="dialog"], [aria-modal="true"]')) return "modal";
  if (el.closest("header")) return "header";
  if (el.closest("footer")) return "footer";
  const nav = el.closest("nav");
  if (nav) {
    const navLabel = nav.getAttribute("aria-label") || nav.id || "";
    return navLabel ? slugifySection(`nav_${navLabel}`) : "nav";
  }
  const section = el.closest("section[id]");
  if (section?.id) return slugifySection(section.id);
  if (el.closest("aside")) return "sidebar";
  if (el.closest("main")) return "main";
  return "page";
}

function resolveTargetPath(el: Element): { targetPath: string; isExternal: boolean } {
  const explicitTarget = el.getAttribute("data-track-target");
  if (explicitTarget) {
    return { targetPath: explicitTarget.trim().slice(0, 100), isExternal: false };
  }
  if (el.tagName.toLowerCase() === "a") {
    const rawHref = (el.getAttribute("href") || "").trim();
    if (!rawHref || rawHref.startsWith("javascript:")) {
      return { targetPath: "", isExternal: false };
    }
    if (rawHref.startsWith("#")) {
      return { targetPath: rawHref.slice(0, 64), isExternal: false };
    }
    if (rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
      return { targetPath: rawHref.split(":")[0], isExternal: true };
    }
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "https://eatbrandbite.com";
      const currentHost =
        typeof window !== "undefined" ? window.location.hostname.toLowerCase().replace(/^www\./, "") : "eatbrandbite.com";
      const parsed = new URL(rawHref, origin);
      const targetHost = parsed.hostname.toLowerCase().replace(/^www\./, "");
      const isInternal = targetHost === "eatbrandbite.com" || targetHost === currentHost;
      if (isInternal) {
        const cleanPath = (parsed.pathname || "/").replace(/\.html$/i, "") || "/";
        return { targetPath: cleanPath.slice(0, 100), isExternal: false };
      }
      return { targetPath: `ext:${targetHost.slice(0, 96)}`, isExternal: true };
    } catch {
      return { targetPath: "", isExternal: false };
    }
  }
  return { targetPath: "", isExternal: false };
}

function resolveElementType(
  el: Element,
  section: string,
  isExternal: boolean,
  label: string,
  targetPath: string
): UiClickElementType {
  const explicitType = (el.getAttribute("data-track-type") || "").trim().toLowerCase();
  if (
    explicitType === "nav" ||
    explicitType === "link" ||
    explicitType === "outbound" ||
    explicitType === "button" ||
    explicitType === "tab" ||
    explicitType === "card" ||
    explicitType === "brand_logo" ||
    explicitType === "cta" ||
    explicitType === "copy"
  ) {
    return explicitType;
  }
  if (isExternal) return "outbound";
  if (el.getAttribute("role") === "tab") return "tab";
  if (/copy/i.test(label) || /copy/i.test(el.getAttribute("aria-label") || "")) return "copy";
  if (
    section === "header_nav" ||
    section === "header_more" ||
    section === "mobile_nav" ||
    section === "header_brand" ||
    section.startsWith("nav_")
  ) {
    return "nav";
  }
  if (section === "brand_shelf" || (targetPath.startsWith("/brands/") && el.querySelector("img"))) {
    return "brand_logo";
  }
  if (el.hasAttribute("data-card-id") || Boolean(el.closest("[data-card-id]"))) {
    return "card";
  }
  if (el.tagName.toLowerCase() === "a") return "link";
  if (el.tagName.toLowerCase() === "button" || el.getAttribute("role") === "button") {
    return "button";
  }
  return "other";
}

export function extractUiClickFromEvent(
  eventTarget: EventTarget | null,
  currentPath: string
): UiClickEvent | null {
  if (!(eventTarget instanceof Element)) return null;
  if (eventTarget.closest('[data-no-track="true"]')) return null;

  const clickable = eventTarget.closest(CLICKABLE_SELECTOR);
  if (!clickable) return null;
  if (clickable.hasAttribute("disabled") || clickable.getAttribute("aria-disabled") === "true") {
    return null;
  }
  const tag = clickable.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return null;

  const pagePath = (currentPath || "/").split("?")[0].split("#")[0].replace(/\.html$/i, "") || "/";
  if (pagePath === "/drops-inbox" || pagePath.startsWith("/drops-inbox/")) return null;

  const section = resolveClickSection(clickable);
  const { targetPath, isExternal } = resolveTargetPath(clickable);

  const imgAlt = clickable.querySelector("img[alt]")?.getAttribute("alt") || "";
  const label =
    cleanLabelText(clickable.getAttribute("data-track-label") || "") ||
    cleanLabelText(clickable.getAttribute("aria-label") || "") ||
    cleanLabelText(clickable.getAttribute("title") || "") ||
    cleanLabelText(clickable.textContent || "") ||
    cleanLabelText(imgAlt) ||
    "(unlabeled)";

  const elementType = resolveElementType(clickable, section, isExternal, label, targetPath);

  return {
    pagePath: pagePath.slice(0, 100),
    section,
    elementType,
    label,
    targetPath,
  };
}

let lastUiClickSig = "";
let lastUiClickAt = 0;

export function recordUiClick(event: UiClickEvent): void {
  const sig = `${event.pagePath}|${event.section}|${event.elementType}|${event.label}|${event.targetPath}`;
  const now = Date.now();
  if (sig === lastUiClickSig && now - lastUiClickAt < 400) return;
  lastUiClickSig = sig;
  lastUiClickAt = now;

  // On localhost / non-prod, expose last captured clicks on window for local QA without sending any prod beacons
  if (typeof window !== "undefined" && isNonProductionHost()) {
    const w = window as unknown as {
      __BB_LAST_CLICK_EVENT?: UiClickEvent;
      __BB_CLICK_LOG?: UiClickEvent[];
    };
    w.__BB_LAST_CLICK_EVENT = event;
    w.__BB_CLICK_LOG = [...(w.__BB_CLICK_LOG || []).slice(-24), event];
    return;
  }

  sendTelemetryBeacon(
    "/telemetry/ui-click",
    {
      pagePath: event.pagePath,
      section: event.section,
      elementType: event.elementType,
      label: event.label,
      targetPath: event.targetPath,
    },
    { preferSendBeacon: true }
  );

  mirrorToGa4("ui_click", {
    page_path: event.pagePath,
    section: event.section,
    element_type: event.elementType,
    label: event.label,
    ...(event.targetPath ? { target_path: event.targetPath } : {}),
  });
}
