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
  tagline: string;
}

const SAMPLE_PERSONA_SETS: SamplePersona[][] = [
  [
    { handle: "Crispy Waffle", seed: "pseudo:crispy-waffle-01", tagline: "Upvoted 3 drops" },
    { handle: "Velvet Churro", seed: "pseudo:velvet-churro-02", tagline: "Top snack spotter" },
    { handle: "Zesty Dumpling", seed: "pseudo:zesty-dumpling-03", tagline: "Drive-thru scout" },
    { handle: "Maple Croissant", seed: "pseudo:maple-croissant-04", tagline: "Dessert fan" },
    { handle: "Spicy Nacho", seed: "pseudo:spicy-nacho-05", tagline: "Deal hunter" },
  ],
  [
    { handle: "Sizzling Slider", seed: "pseudo:sizzling-slider-06", tagline: "Burger critic" },
    { handle: "Matcha Mochi", seed: "pseudo:matcha-mochi-07", tagline: "Oat milk fan" },
    { handle: "Caramel Pretzel", seed: "pseudo:caramel-pretzel-08", tagline: "Snack sleuth" },
    { handle: "Smoky Brisket", seed: "pseudo:smoky-brisket-09", tagline: "Menu tracker" },
    { handle: "Glazed Beignet", seed: "pseudo:glazed-beignet-10", tagline: "Bakery regular" },
  ],
  [
    { handle: "Toasty Bagel", seed: "pseudo:toasty-bagel-11", tagline: "Early riser" },
    { handle: "Fizzy Sundae", seed: "pseudo:fizzy-sundae-12", tagline: "Pint collector" },
    { handle: "Crunchy Taco", seed: "pseudo:crunchy-taco-13", tagline: "Late-night run" },
    { handle: "Honey Biscuit", seed: "pseudo:honey-biscuit-14", tagline: "Breakfast pro" },
    { handle: "Truffle Tater", seed: "pseudo:truffle-tater-15", tagline: "Fry enthusiast" },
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
  const actionLabel = pending.options.actionLabel || "upvote posts & join the conversation";

  const handleCancel = () => {
    if (launching) return;
    pending.resolve({ ok: false, error: "Sign-in cancelled.", cancelled: true });
    setPending(null);
  };

  const handleContinueWithGoogle = () => {
    if (launching) return;
    setLaunching(true);
    setErrorMsg(null);

    // Invoke synchronously inside click handler so browsers never block the Google popup
    void launchGoogleOAuthPopup().then((result) => {
      setLaunching(false);
      if (result.ok) {
        pending.resolve(result);
        setPending(null);
      } else if (result.cancelled) {
        setErrorMsg("Google sign-in popup was closed before finishing. Try again anytime.");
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
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pseudonym-auth-title"
      onClick={handleCancel}
    >
      <div
        className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close Button */}
        <button
          type="button"
          onClick={handleCancel}
          disabled={launching}
          aria-label="Close sign-in privacy notice"
          className="absolute top-4 right-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Visual Showcase Header */}
        <div className="px-6 pt-6 pb-5 border-b border-[var(--border-subtle)] bg-gradient-to-br from-orange-500/10 via-amber-500/5 to-transparent space-y-4">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            100% Pseudonymized Accounts
          </div>

          <div className="space-y-1.5 pr-6">
            <h2
              id="pseudonym-auth-title"
              className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)] leading-tight"
            >
              Stay totally anonymous while you {actionLabel}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Before Google opens, here&apos;s our promise: we <strong className="text-[var(--text-primary)]">fully pseudonymize</strong> every account. You get a fun illustrated avatar and foodie handle — never your real name, email, or photo.
            </p>
          </div>

          {/* Cool Account Visuals Preview Card */}
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-brand)] inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                How Your Account Looks on BrandBite
              </span>
              <button
                type="button"
                onClick={handleShuffleExamples}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] px-2 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-brand)] hover:border-[var(--accent-brand)]/40 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                Shuffle
              </button>
            </div>

            {/* Interactive Avatar Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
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
                          : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      <PseudonymAvatar
                        seed={persona.seed}
                        name={persona.handle}
                        size={42}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Highlighted Transformation Pill */}
            <div className="rounded-xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <PseudonymAvatar
                  seed={featured.seed}
                  name={featured.handle}
                  size={36}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-black text-[var(--text-primary)] truncate">
                      {featured.handle}
                    </span>
                    <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                      Example handle
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Real Google email &amp; name: <strong className="text-emerald-700 dark:text-emerald-400">Never shown or stored</strong>
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                <Lock className="w-3 h-3" aria-hidden="true" />
                One-way hash
              </span>
            </div>
          </div>
        </div>

        {/* Plain-English Pseudonymization Breakdown + Actions */}
        <div className="px-6 py-5 space-y-5">
          <ul className="space-y-3 text-xs sm:text-sm">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">Email-only bot check:</strong> Google only confirms you&apos;re a real person. We never ask for your real name or Google profile picture, and we <strong className="text-[var(--text-primary)]">never store your email</strong>.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">What pseudonymization does:</strong> Our server immediately scrambles your sign-in through a one-way cryptographic hash into a random foodie handle &amp; illustrated avatar — nobody (not even us) can reverse it back to your email.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--accent-brand)]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">One tap across BrandBite:</strong> Upvote Originals right from the headline, vote on drops, and drop comments while staying completely anonymous.
              </p>
            </li>
          </ul>

          {errorMsg && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleContinueWithGoogle}
              disabled={launching}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#c2410c] hover:bg-[#9a3412] px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-65"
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

            <div className="flex items-center justify-between gap-3 pt-1">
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
                How our privacy works →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
