"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { PseudonymAvatar } from "@/components/PseudonymAvatar";
import { lockBodyScroll } from "@/lib/modal-layer";
import { recordAuthFunnelStep, recordShareClick } from "@/lib/telemetry";
import {
  detectInAppBrowser,
  fetchAuthConfig,
  launchGoogleOAuthPopup,
  loadGoogleOAuthScript,
  registerAuthInterstitialHandler,
  requestEmailLoginCode,
  verifyEmailLoginCode,
  type SignInOptions,
  type SignInResult,
} from "@/lib/google-auth";

interface SamplePersona {
  handle: string;
  seed: string;
}

const SAMPLE_PERSONA_SETS: SamplePersona[][] = [
  [
    { handle: "Crispy Waffle", seed: "pseudo:crispy-waffle-01" },
    { handle: "Velvet Churro", seed: "pseudo:velvet-churro-02" },
    { handle: "Zesty Dumpling", seed: "pseudo:zesty-dumpling-03" },
    { handle: "Maple Croissant", seed: "pseudo:maple-croissant-04" },
    { handle: "Spicy Nacho", seed: "pseudo:spicy-nacho-05" },
  ],
  [
    { handle: "Sizzling Slider", seed: "pseudo:sizzling-slider-06" },
    { handle: "Matcha Mochi", seed: "pseudo:matcha-mochi-07" },
    { handle: "Caramel Pretzel", seed: "pseudo:caramel-pretzel-08" },
    { handle: "Smoky Brisket", seed: "pseudo:smoky-brisket-09" },
    { handle: "Glazed Beignet", seed: "pseudo:glazed-beignet-10" },
  ],
  [
    { handle: "Toasty Bagel", seed: "pseudo:toasty-bagel-11" },
    { handle: "Fizzy Sundae", seed: "pseudo:fizzy-sundae-12" },
    { handle: "Crunchy Taco", seed: "pseudo:crunchy-taco-13" },
    { handle: "Honey Biscuit", seed: "pseudo:honey-biscuit-14" },
    { handle: "Truffle Tater", seed: "pseudo:truffle-tater-15" },
  ],
];

interface PendingAuthRequest {
  options: SignInOptions;
  resolve: (result: SignInResult) => void;
}

export function PseudonymAuthModalHost() {
  const [pending, setPending] = useState<PendingAuthRequest | null>(null);
  const [setIdx, setSetIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [launching, setLaunching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inAppBrowser, setInAppBrowser] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // 6-Digit Email Code sign-in state
  const [emailCodeEnabled, setEmailCodeEnabled] = useState(false);
  const [emailFlowOpen, setEmailFlowOpen] = useState(false);
  const [emailStep, setEmailStep] = useState<"email" | "code">("email");
  const [emailInput, setEmailInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailInfo, setEmailInfo] = useState<string | null>(null);

  useEffect(() => {
    return registerAuthInterstitialHandler((options) => {
      return new Promise<SignInResult>((resolve) => {
        setErrorMsg(null);
        setLaunching(false);
        setCopiedLink(false);
        setEmailStep("email");
        setCodeInput("");
        setEmailInfo(null);
        setEmailBusy(false);
        const detectedApp = detectInAppBrowser();
        setInAppBrowser(detectedApp);
        setEmailFlowOpen(Boolean(detectedApp));
        setPending({ options, resolve });
        recordAuthFunnelStep("interstitial_shown");
      });
    });
  }, []);

  // Preload Google Identity Services + check whether Email Code delivery is active on the Worker
  useEffect(() => {
    if (!pending) return;
    void loadGoogleOAuthScript();
    let active = true;
    void fetchAuthConfig().then((cfg) => {
      if (active) setEmailCodeEnabled(cfg.emailCodeEnabled);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !launching && !emailBusy) {
        e.preventDefault();
        e.stopPropagation();
        pending.resolve({ ok: false, error: "Sign-in cancelled.", cancelled: true });
        setPending(null);
      }
    };
    const releaseScrollLock = lockBodyScroll();
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      releaseScrollLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pending, launching, emailBusy]);

  if (!pending || typeof document === "undefined") return null;

  const personas = SAMPLE_PERSONA_SETS[setIdx % SAMPLE_PERSONA_SETS.length];
  const featured = personas[selectedIdx % personas.length];
  const actionLabel = pending.options.actionLabel || "follow brands, get alerts & join in";

  const handleCancel = () => {
    if (launching || emailBusy) return;
    pending.resolve({ ok: false, error: "Sign-in cancelled.", cancelled: true });
    setPending(null);
  };

  const handleCopyCurrentUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback ignored
    }
    recordShareClick({
      path: window.location.pathname,
      channel: "in_app_copy_link",
    });
  };

  const handleContinueWithGoogle = () => {
    if (launching || emailBusy) return;
    setLaunching(true);
    setErrorMsg(null);
    recordAuthFunnelStep("auth_started");

    void launchGoogleOAuthPopup().then((result) => {
      setLaunching(false);
      if (result.ok) {
        if (result.session?.handle) {
          recordAuthFunnelStep("handle_shown");
        }
        recordAuthFunnelStep("completed");
        pending.resolve(result);
        setPending(null);
      } else if (result.cancelled) {
        setErrorMsg("Google popup closed before finishing — try again anytime.");
      } else {
        setErrorMsg(result.error || "Sign-in could not be completed. Please try again.");
      }
    });
  };

  const handleRequestEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailBusy) return;
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    setEmailBusy(true);
    setErrorMsg(null);
    setEmailInfo(null);
    recordAuthFunnelStep("auth_started");
    try {
      const res = await requestEmailLoginCode(trimmed);
      if (!res.ok) {
        setErrorMsg(res.error || "Could not send sign-in code right now.");
        return;
      }
      setEmailStep("code");
      setCodeInput("");
      setEmailInfo(`We sent a 6-digit code to ${trimmed}. Check your inbox (and spam folder).`);
    } finally {
      setEmailBusy(false);
    }
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailBusy) return;
    const digits = codeInput.replace(/\D/g, "").slice(0, 6);
    if (digits.length !== 6) {
      setErrorMsg("Enter all 6 digits from your email.");
      return;
    }
    setEmailBusy(true);
    setErrorMsg(null);
    try {
      const result = await verifyEmailLoginCode(emailInput.trim().toLowerCase(), digits);
      if (result.ok) {
        if (result.session?.handle) {
          recordAuthFunnelStep("handle_shown");
        }
        recordAuthFunnelStep("completed");
        pending.resolve(result);
        setPending(null);
      } else {
        setErrorMsg(result.error || "Incorrect or expired code. Please try again.");
      }
    } finally {
      setEmailBusy(false);
    }
  };

  const handleShuffleExamples = () => {
    setSetIdx((prev) => (prev + 1) % SAMPLE_PERSONA_SETS.length);
    setSelectedIdx(0);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pseudonym-auth-title"
      onClick={handleCancel}
    >
      <div
        className="relative w-full max-w-[460px] max-h-[94dvh] flex flex-col rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Brand Accent Bar + Sticky Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[var(--border-subtle)] bg-[var(--bg-muted-card)] space-y-3.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
              <ShieldCheck
                className="w-3.5 h-3.5 text-[var(--pill-active-bg)] dark:text-emerald-400"
                aria-hidden="true"
              />
              100% Pseudonymized
            </span>
            <button
              type="button"
              onClick={handleCancel}
              disabled={launching || emailBusy}
              aria-label="Close sign-in privacy notice"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1">
            <h2
              id="pseudonym-auth-title"
              className="text-lg sm:text-xl font-black tracking-tight text-[var(--text-primary)] leading-snug"
            >
              Stay anonymous while you {actionLabel}
            </h2>
            <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
              Follow favorite brands, sync across devices, and get drop alerts under a random foodie handle — never your real name or email.
            </p>
          </div>

          {/* Balanced Account Visual Showcase */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)] inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                Account Preview
              </span>
              <button
                type="button"
                onClick={handleShuffleExamples}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] hover:border-[var(--accent-brand)]/40 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                Shuffle
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2 justify-items-center">
              {personas.map((persona, idx) => {
                const isActive = idx === selectedIdx;
                return (
                  <button
                    key={persona.seed}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    title={`Preview ${persona.handle}`}
                    className={`rounded-full p-0.5 transition-all cursor-pointer ${
                      isActive
                        ? "ring-2 ring-[var(--accent-brand)] scale-105"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  >
                    <PseudonymAvatar
                      seed={persona.seed}
                      name={persona.handle}
                      size={40}
                    />
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-3 py-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <PseudonymAvatar
                  seed={featured.seed}
                  name={featured.handle}
                  size={28}
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-[var(--text-primary)] truncate leading-tight">
                    {featured.handle}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    Real name &amp; email never shown
                  </div>
                </div>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--text-primary)]">
                <Lock className="w-3 h-3 text-[var(--accent-brand)]" aria-hidden="true" />
                One-way ID
              </span>
            </div>
          </div>
        </div>

        {/* Body & Sign-In Actions */}
        <div className="px-5 py-4 space-y-3.5 overflow-y-auto">
          {/* In-App Browser Banner (Instagram, Threads, TikTok, Facebook block Google OAuth popups) */}
          {inAppBrowser && (
            <div className="rounded-2xl border border-amber-500/45 bg-amber-500/10 p-3.5 space-y-2">
              <div className="flex items-start gap-2">
                <ExternalLink
                  className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1 text-xs leading-snug">
                  <p className="font-extrabold text-amber-900 dark:text-amber-200">
                    Viewing inside {inAppBrowser}? Open in Safari or Chrome for Google Sign-In
                  </p>
                  <p className="text-amber-800/90 dark:text-amber-300/90">
                    Tap the <strong>•••</strong> or share menu in {inAppBrowser} and choose{" "}
                    <strong>Open in Safari / Chrome</strong>
                    {emailCodeEnabled
                      ? " — or use the 6-digit email code below right here!"
                      : " (your followed brands are already saved on this device)."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyCurrentUrl}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-600/35 bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--text-primary)] hover:border-[var(--accent-brand)] transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    Link copied! Paste in Safari or Chrome
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                    Copy page link to open in Safari / Chrome
                  </>
                )}
              </button>
            </div>
          )}

          <ul className="space-y-2 text-xs">
            <li className="flex items-start gap-2">
              <EyeOff
                className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-[var(--text-secondary)] leading-snug">
                <strong className="text-[var(--text-primary)]">Zero-PII sign-in:</strong> We never ask for your real name or photo, and we discard your email immediately after deriving your private random handle.
              </p>
            </li>
          </ul>

          {errorMsg && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
              {errorMsg}
            </div>
          )}

          {emailInfo && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {emailInfo}
            </div>
          )}

          <div className="space-y-2.5">
            {/* Primary Google Sign-In */}
            <button
              type="button"
              onClick={handleContinueWithGoogle}
              disabled={launching || emailBusy}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-5 py-3 text-sm font-extrabold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-65"
            >
              {launching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Connecting with Google…
                </>
              ) : (
                <>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white p-0.5">
                    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.29 14.28A7.21 7.21 0 0 1 4.91 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4-3.1Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.29 6.62l4 3.1c.94-2.84 3.59-4.95 6.71-4.95Z"
                      />
                    </svg>
                  </span>
                  <span>Continue with Google</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>

            {/* 6-Digit Email Code Sign-In (auto-enabled as soon as transactional email delivery is active) */}
            {emailCodeEnabled && (
              <div className="pt-1">
                {!emailFlowOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailFlowOpen(true);
                      setErrorMsg(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-[var(--accent-brand)]" aria-hidden="true" />
                    <span>Or sign in with a 6-digit email code</span>
                  </button>
                ) : emailStep === "email" ? (
                  <form
                    onSubmit={handleRequestEmailCode}
                    className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="brandbite-otp-email"
                        className="text-xs font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                        Sign in with 6-digit email code
                      </label>
                      <button
                        type="button"
                        onClick={() => setEmailFlowOpen(false)}
                        className="text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="brandbite-otp-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        className="theme-input flex-1 min-w-0 rounded-xl border px-3 py-2 text-sm font-medium focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={emailBusy}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] px-3.5 py-2 text-xs font-extrabold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        {emailBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          "Send Code"
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Works inside Instagram, Threads, Safari &amp; any inbox — we discard your email immediately after verifying.
                    </p>
                  </form>
                ) : (
                  <form
                    onSubmit={handleVerifyEmailCode}
                    className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="brandbite-otp-code"
                        className="text-xs font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                        Enter 6-digit code
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEmailStep("email");
                          setErrorMsg(null);
                          setEmailInfo(null);
                        }}
                        className="text-[11px] font-bold text-[var(--accent-brand)] hover:underline cursor-pointer"
                      >
                        Change email
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="brandbite-otp-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={codeInput}
                        onChange={(e) =>
                          setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        placeholder="123456"
                        className="theme-input flex-1 min-w-0 rounded-xl border px-3 py-2 text-center font-mono text-base font-black tracking-[0.3em] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={emailBusy || codeInput.length !== 6}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] text-white px-4 py-2 text-xs font-extrabold hover:bg-[var(--accent-brand-hover)] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {emailBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          "Verify"
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleCancel}
                disabled={launching || emailBusy}
                className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Not now
              </button>
              <Link
                href="/privacy"
                onClick={handleCancel}
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] underline underline-offset-4 transition-colors"
              >
                Privacy details →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
