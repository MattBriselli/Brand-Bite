"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { PseudonymAvatar } from "@/components/PseudonymAvatar";
import {
  launchGoogleOAuthPopup,
  loadGoogleOAuthScript,
  registerAuthInterstitialHandler,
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

  useEffect(() => {
    return registerAuthInterstitialHandler((options) => {
      return new Promise<SignInResult>((resolve) => {
        setErrorMsg(null);
        setLaunching(false);
        setPending({ options, resolve });
      });
    });
  }, []);

  // Preload Google Identity Services as soon as the interstitial opens so clicking
  // "Continue with Google" triggers requestAccessToken() synchronously in the click gesture.
  useEffect(() => {
    if (!pending) return;
    void loadGoogleOAuthScript();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !launching) {
        pending.resolve({ ok: false, error: "Sign-in cancelled.", cancelled: true });
        setPending(null);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pending, launching]);

  if (!pending) return null;

  const personas = SAMPLE_PERSONA_SETS[setIdx % SAMPLE_PERSONA_SETS.length];
  const featured = personas[selectedIdx % personas.length];
  const actionLabel = pending.options.actionLabel || "upvote posts & join in";

  const handleCancel = () => {
    if (launching) return;
    pending.resolve({ ok: false, error: "Sign-in cancelled.", cancelled: true });
    setPending(null);
  };

  const handleContinueWithGoogle = () => {
    if (launching) return;
    setLaunching(true);
    setErrorMsg(null);

    void launchGoogleOAuthPopup().then((result) => {
      setLaunching(false);
      if (result.ok) {
        pending.resolve(result);
        setPending(null);
      } else if (result.cancelled) {
        setErrorMsg("Google popup closed before finishing — try again anytime.");
      } else {
        setErrorMsg(result.error || "Sign-in could not be completed. Please try again.");
      }
    });
  };

  const handleShuffleExamples = () => {
    setSetIdx((prev) => (prev + 1) % SAMPLE_PERSONA_SETS.length);
    setSelectedIdx(0);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs"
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
              disabled={launching}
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
              You stay totally anonymous when you {actionLabel}
            </h2>
            <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
              Google only confirms you&apos;re human — we assign you a random foodie handle &amp; illustrated avatar instead.
            </p>
          </div>

          {/* Balanced Account Visual Showcase */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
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

            {/* Evenly distributed 5-avatar strip */}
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
                      size={44}
                    />
                  </button>
                );
              })}
            </div>

            {/* Selected persona bar */}
            <div className="rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <PseudonymAvatar
                  seed={featured.seed}
                  name={featured.handle}
                  size={32}
                />
                <div className="min-w-0">
                  <div className="text-sm font-black text-[var(--text-primary)] truncate leading-tight">
                    {featured.handle}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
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

        {/* Concise Privacy Promises + CTA (scrollable only on tiny phones) */}
        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          <ul className="space-y-2.5 text-xs sm:text-[13px]">
            <li className="flex items-start gap-2.5">
              <EyeOff
                className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-[var(--text-secondary)] leading-snug">
                <strong className="text-[var(--text-primary)]">Email-only check:</strong> We never ask for your real name or Google photo, and we never store or display your email.
              </p>
            </li>
            <li className="flex items-start gap-2.5">
              <Lock
                className="w-4 h-4 text-[var(--accent-brand)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-[var(--text-secondary)] leading-snug">
                <strong className="text-[var(--text-primary)]">True pseudonymization:</strong> Your sign-in is immediately converted via a one-way cryptographic hash into a private random persona that can&apos;t be traced back.
              </p>
            </li>
          </ul>

          {errorMsg && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleContinueWithGoogle}
              disabled={launching}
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

            <div className="flex items-center justify-between gap-3 pt-0.5">
              <button
                type="button"
                onClick={handleCancel}
                disabled={launching}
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
    </div>
  );
}
