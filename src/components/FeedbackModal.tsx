"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, MessageSquarePlus, Send, X } from "lucide-react";

const FEEDBACK_ENDPOINT = "https://api.eatbrandbite.com/feedback";

const TOPICS = [
  { id: "idea", label: "Suggestion" },
  { id: "brand-request", label: "Missing Brand / Item" },
  { id: "bug", label: "Bug" },
  { id: "general", label: "Say Hi" },
] as const;

type FeedbackTopic = (typeof TOPICS)[number]["id"];

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const [topic, setTopic] = useState<FeedbackTopic>("idea");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    setError(null);
    if (sent) {
      setSent(false);
      setMessage("");
      setEmail("");
      setTopic("idea");
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sent, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 4) {
      setError("Please enter a quick note (at least a few words).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(FEEDBACK_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          message: trimmed,
          email: email.trim() || undefined,
          pagePath:
            typeof window !== "undefined" ? window.location.pathname : "/",
          website: website.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setError(
          data?.error ||
            "Couldn't send right now — please try again or email hello@eatbrandbite.com."
        );
        return;
      }
      setSent(true);
    } catch {
      setError(
        "Couldn't reach the server — please try again or email hello@eatbrandbite.com."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brandbite-feedback-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88dvh] flex flex-col rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquarePlus
              className="w-4 h-4 text-[var(--accent-brand)] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="brandbite-feedback-title"
              className="text-base font-black tracking-tight"
            >
              Send Feedback
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close feedback form"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-muted-card)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto overscroll-contain">
          {sent ? (
            <div className="py-4 text-center space-y-3">
              <CheckCircle2
                className="w-10 h-10 text-emerald-500 mx-auto"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-base font-black text-[var(--text-primary)]">
                  Feedback sent — thank you!
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Your note went straight to the EatBrandBite inbox. We read every single one.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex items-center justify-center rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Got an idea, spotted a bug, or want us to add a brand or menu tracker? Drop a quick note below.
              </p>

              {/* Topic selector */}
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Feedback topic"
              >
                {TOPICS.map((item) => {
                  const active = topic === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTopic(item.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                          : "bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Message */}
              <div className="space-y-1">
                <label
                  htmlFor="brandbite-feedback-message"
                  className="block text-xs font-bold text-[var(--text-primary)]"
                >
                  Your message
                </label>
                <textarea
                  id="brandbite-feedback-message"
                  required
                  rows={4}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us what we should add, fix, or track next..."
                  className="theme-input w-full rounded-xl border px-3 py-2 text-sm leading-relaxed focus:outline-none resize-y"
                />
              </div>

              {/* Optional reply email */}
              <div className="space-y-1">
                <label
                  htmlFor="brandbite-feedback-email"
                  className="block text-xs font-bold text-[var(--text-primary)]"
                >
                  Your email{" "}
                  <span className="font-normal text-[var(--text-secondary)]">
                    (optional — only if you want a reply)
                  </span>
                </label>
                <input
                  id="brandbite-feedback-email"
                  type="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="theme-input w-full rounded-xl border px-3 py-2 text-sm focus:outline-none"
                />
              </div>

              {/* Honeypot field for bots */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                aria-hidden="true"
                className="hidden"
              />

              {error && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-red-600 dark:text-red-400"
                >
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl px-3.5 py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] disabled:opacity-60 px-4 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {submitting ? "Sending..." : "Send Feedback"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
}
