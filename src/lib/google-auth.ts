"use client";

export const GOOGLE_CLIENT_ID =
  "499185967239-g258c625t7g4se7tsvs1nbhk3n7hlvut.apps.googleusercontent.com";
export const AUTH_STORAGE_KEY = "brandbite:pseudo-auth-v4";
export const AUTH_CHANGED_EVENT = "brandbite:google-auth-changed";

export interface GoogleUserSession {
  /** Signed 180-day zero-PII BrandBite session token (or Google OAuth2 fallback) */
  idToken: string;
  pseudoId: string;
  handle: string;
  avatarSeed: string;
  isAuthor: boolean;
  exp: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            include_granted_scopes?: boolean;
            callback: (res: GoogleTokenResponse) => void;
            error_callback?: (err: { type?: string }) => void;
          }) => GoogleTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

let refreshInFlight = false;

export function readGoogleSession(): GoogleUserSession | null {
  if (typeof window === "undefined") return null;
  try {
    // Clean up legacy sessionStorage keys if present
    sessionStorage.removeItem("brandbite:google-comment-auth");
    sessionStorage.removeItem("brandbite:pseudo-auth-v2");
    sessionStorage.removeItem("brandbite:pseudo-auth-v3");

    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GoogleUserSession;
    if (
      parsed.idToken &&
      parsed.pseudoId &&
      parsed.handle &&
      parsed.exp &&
      parsed.exp * 1000 > Date.now() + 60_000
    ) {
      // Sliding renewal: if sticky session has <150 days left, silently refresh in background
      const renewThresholdMs = 150 * 24 * 60 * 60 * 1000;
      if (
        !refreshInFlight &&
        parsed.idToken.startsWith("bb1.") &&
        parsed.exp * 1000 - Date.now() < renewThresholdMs
      ) {
        refreshInFlight = true;
        exchangeAccessTokenForPseudonym(parsed.idToken)
          .catch(() => null)
          .finally(() => {
            refreshInFlight = false;
          });
      }
      return parsed;
    }
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function saveGoogleSession(session: GoogleUserSession): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    document.documentElement.dataset.auth = "in";
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT, { detail: session }));
}

export function clearGoogleSession(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem("brandbite:pseudo-auth-v3");
    sessionStorage.removeItem("brandbite:pseudo-auth-v2");
    sessionStorage.removeItem("brandbite:google-comment-auth");
    delete document.documentElement.dataset.auth;
  } catch {
    // Ignore
  }
  window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT, { detail: null }));
}

// Keep login/logout state synced across browser tabs automatically
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === AUTH_STORAGE_KEY) {
      window.dispatchEvent(
        new CustomEvent(AUTH_CHANGED_EVENT, { detail: readGoogleSession() })
      );
    }
  });
}

/**
 * Loads the Google Identity Services script (idempotent) for OAuth2 Token Client.
 */
export function loadGoogleOAuthScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.google?.accounts?.oauth2) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      if (window.google?.accounts?.oauth2) {
        resolve(true);
        return;
      }
      existing.addEventListener("load", () => resolve(Boolean(window.google?.accounts?.oauth2)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.oauth2));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

/**
 * Exchanges a Google OAuth2 access token (scoped strictly to `openid email`)
 * for a server-derived, one-way HMAC pseudonym.
 */
export async function exchangeAccessTokenForPseudonym(
  accessToken: string,
  expiresInSec = 3600
): Promise<GoogleUserSession | null> {
  if (!accessToken) return null;
  const exp = Math.floor(Date.now() / 1000) + Math.max(300, Number(expiresInSec) || 3600);

  try {
    const res = await fetch("https://api.eatbrandbite.com/auth/session", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok || !data?.profile?.pseudoId || !data?.profile?.handle) {
      return null;
    }
    const sessionToken =
      typeof data.sessionToken === "string" && data.sessionToken.startsWith("bb1.")
        ? data.sessionToken
        : accessToken;
    const resolvedExp =
      typeof data.expiresAt === "number" && Number.isFinite(data.expiresAt)
        ? data.expiresAt
        : exp;
    const session: GoogleUserSession = {
      idToken: sessionToken,
      pseudoId: String(data.profile.pseudoId),
      handle: String(data.profile.handle),
      avatarSeed: String(data.profile.avatarSeed || data.profile.pseudoId),
      isAuthor: Boolean(data.profile.isAuthor),
      exp: resolvedExp,
    };
    saveGoogleSession(session);
    return session;
  } catch {
    return null;
  }
}

export interface SignInOptions {
  /** Short verb phrase explaining why sign-in was triggered (e.g. "upvote posts", "leave a comment"). */
  actionLabel?: string;
  /** Internal escape hatch used by the interstitial modal itself after the user clicks Continue. */
  skipInterstitial?: boolean;
}

export type SignInResult =
  | { ok: true; session: GoogleUserSession }
  | { ok: false; error: string; cancelled?: boolean };

type InterstitialHandler = (options: SignInOptions) => Promise<SignInResult>;

let authInterstitialHandler: InterstitialHandler | null = null;

/**
 * Registers the global pre-login pseudonymization interstitial modal host.
 * Returns an unregister cleanup function.
 */
export function registerAuthInterstitialHandler(
  handler: InterstitialHandler
): () => void {
  authInterstitialHandler = handler;
  return () => {
    if (authInterstitialHandler === handler) {
      authInterstitialHandler = null;
    }
  };
}

/**
 * Directly opens the minimal-scope Google OAuth2 popup (`openid email` ONLY — no name or photo).
 * Call this synchronously inside a user click event handler (such as the interstitial's Continue button)
 * so browsers never block the popup.
 */
export function launchGoogleOAuthPopup(): Promise<SignInResult> {
  if (typeof window === "undefined") {
    return Promise.resolve({ ok: false, error: "Sign-in is only available in the browser." });
  }

  const runWithOAuth2 = (
    oauth2: NonNullable<NonNullable<Window["google"]>["accounts"]>["oauth2"]
  ): Promise<SignInResult> =>
    new Promise((resolve) => {
      if (!oauth2) {
        resolve({
          ok: false,
          error: "Google Sign-In could not load right now. Please try again.",
        });
        return;
      }

      let settled = false;
      const finish = (result: SignInResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      const client = oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: "openid email",
        include_granted_scopes: false,
        callback: async (tokenResponse) => {
          if (!tokenResponse?.access_token || tokenResponse.error) {
            finish({
              ok: false,
              error: "Sign-in was cancelled or could not be completed.",
              cancelled: true,
            });
            return;
          }
          const session = await exchangeAccessTokenForPseudonym(
            tokenResponse.access_token,
            Number(tokenResponse.expires_in || 3600)
          );
          if (!session) {
            finish({
              ok: false,
              error: "Could not initialize your pseudonymized session. Please try again.",
            });
            return;
          }
          finish({ ok: true, session });
        },
        error_callback: () => {
          finish({
            ok: false,
            error: "Sign-in popup was closed before completing.",
            cancelled: true,
          });
        },
      });

      client.requestAccessToken();
    });

  // Fast path: GIS script is already loaded — invoke requestAccessToken() synchronously in the click gesture!
  if (window.google?.accounts?.oauth2) {
    return runWithOAuth2(window.google.accounts.oauth2);
  }

  return loadGoogleOAuthScript().then((loaded) => {
    if (!loaded || !window.google?.accounts?.oauth2) {
      return {
        ok: false,
        error: "Google Sign-In could not load right now. Please try again.",
      };
    }
    return runWithOAuth2(window.google.accounts.oauth2);
  });
}

/**
 * Triggers a minimal-scope Google OAuth2 sign-in (`openid email` ONLY — no name or photo).
 * When the global pseudonymization interstitial modal is mounted, shows the explainer first.
 */
export async function signInWithGoogleEmailOnly(
  options: SignInOptions = {}
): Promise<SignInResult> {
  if (!options.skipInterstitial && authInterstitialHandler) {
    return authInterstitialHandler(options);
  }
  return launchGoogleOAuthPopup();
}

/**
 * Detects embedded social in-app WebViews (Instagram, Threads, Facebook, TikTok, etc.)
 * where Google OAuth blocks popups (`disallowed_useragent`). Returns the host app name or null.
 */
export function detectInAppBrowser(): string | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent || "";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/Barcelona/i.test(ua)) return "Threads";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook";
  if (/BytedanceWebview|Musical_ly|TikTok/i.test(ua)) return "TikTok";
  if (/LinkedInApp/i.test(ua)) return "LinkedIn";
  if (/Snapchat/i.test(ua)) return "Snapchat";
  if (/Line\//i.test(ua)) return "LINE";
  return null;
}

export interface AuthConfig {
  googleEnabled: boolean;
  emailCodeEnabled: boolean;
  maxFollowedBrands: number;
}

let cachedAuthConfig: AuthConfig | null = null;
let authConfigPromise: Promise<AuthConfig> | null = null;

export async function fetchAuthConfig(): Promise<AuthConfig> {
  if (cachedAuthConfig) return cachedAuthConfig;
  if (authConfigPromise) return authConfigPromise;
  authConfigPromise = fetch("https://api.eatbrandbite.com/auth/config")
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const cfg: AuthConfig = {
        googleEnabled: data?.googleEnabled !== false,
        emailCodeEnabled: Boolean(data?.emailCodeEnabled),
        maxFollowedBrands: Number(data?.maxFollowedBrands || 250),
      };
      cachedAuthConfig = cfg;
      return cfg;
    })
    .catch(() => ({
      googleEnabled: true,
      emailCodeEnabled: false,
      maxFollowedBrands: 250,
    }))
    .finally(() => {
      authConfigPromise = null;
    });
  return authConfigPromise;
}

export async function requestEmailLoginCode(
  email: string
): Promise<{ ok: boolean; error?: string; code?: string }> {
  try {
    const res = await fetch("https://api.eatbrandbite.com/auth/email/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        code: data?.code,
        error: data?.error || "Could not send sign-in code. Please try again.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Network error — please check your connection and try again.",
    };
  }
}

export async function verifyEmailLoginCode(
  email: string,
  code: string
): Promise<SignInResult> {
  try {
    const res = await fetch("https://api.eatbrandbite.com/auth/email/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        code: code.replace(/\D/g, "").slice(0, 6),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.profile?.pseudoId || !data?.sessionToken) {
      return {
        ok: false,
        error: data?.error || "Invalid or expired code. Please try again.",
      };
    }
    const session: GoogleUserSession = {
      idToken: String(data.sessionToken),
      pseudoId: String(data.profile.pseudoId),
      handle: String(data.profile.handle),
      avatarSeed: String(data.profile.avatarSeed || data.profile.pseudoId),
      isAuthor: Boolean(data.profile.isAuthor),
      exp: Number(data.expiresAt || Math.floor(Date.now() / 1000) + 180 * 86400),
    };
    saveGoogleSession(session);
    return { ok: true, session };
  } catch {
    return {
      ok: false,
      error: "Network error — please try again.",
    };
  }
}

