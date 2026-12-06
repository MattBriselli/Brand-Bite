"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  ExternalLink,
  Inbox,
  Lock,
  Mail,
  MailOpen,
  MinusSquare,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  AUTH_CHANGED_EVENT,
  clearGoogleSession,
  readGoogleSession,
  signInWithGoogleEmailOnly,
  type GoogleUserSession,
} from "@/lib/google-auth";
import { showCopyToast } from "@/components/CopyToastHost";

const API_BASE = "https://api.eatbrandbite.com";

interface DropEmailItem {
  id: string;
  fromAddress: string;
  fromName: string | null;
  senderDomain: string | null;
  subject: string;
  receivedAt: string;
  textBody: string;
  links: string[];
  images: string[];
  codes: string[];
  isConfirmation: boolean;
  processed: boolean;
}

type InboxFilter = "all" | "confirm" | "codes" | "unread";

function isConfirmUrl(url: string): boolean {
  return /(confirm|verify|opt[-_]?in|activate|subscribe|validate|token)/i.test(
    url
  );
}

/**
 * Repairs legacy Latin-1-decoded UTF-8 mojibake (e.g. "â­" -> "⭐", "ï»¿Í" spacers)
 * and strips invisible email preheader characters so messages always render cleanly.
 */
function cleanEmailDisplayText(input: string): string {
  let s = String(input || "");
  if (/[ÃÂâðï]/.test(s)) {
    try {
      const bytes = new Uint8Array(s.length);
      let allByte = true;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c > 0xff) {
          allByte = false;
          break;
        }
        bytes[i] = c;
      }
      if (allByte) {
        const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
        if (!decoded.includes("\uFFFD")) {
          s = decoded;
        }
      }
    } catch {
      // Keep original on error
    }
  }
  return s
    .replace(/(?:ï»¿|Í|\uFEFF|\u034F|\u200B|\u200C|\u200D|\u2060|\u00AD|\u2800)+/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(String(url || "").trim());
}

function isDisplayableLink(url: string): boolean {
  if (!isSafeHttpUrl(url)) return false;
  return !/\.(ttf|woff2?|eot|otf|css|js|ico)(\?|$)|fonts\.gstatic\.com|fonts\.googleapis\.com|\/wf\/open\b/i.test(
    url
  );
}

function formatRelative(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function DropsInboxClient() {
  const [session, setSession] = useState<GoogleUserSession | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [emails, setEmails] = useState<DropEmailItem[]>([]);
  const [inboxAddress, setInboxAddress] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [copiedAddr, setCopiedAddr] = useState(false);
  const readerPaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSession(readGoogleSession());
    setHydrated(true);
    const onAuth = (e: Event) => {
      const custom = e as CustomEvent<GoogleUserSession | null>;
      setSession(custom.detail ?? readGoogleSession());
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
  }, []);

  const loadEmails = useCallback(async (idToken: string) => {
    setLoading(true);
    setError(null);
    setAuthError(null);
    setForbidden(false);
    try {
      const res = await fetch(`${API_BASE}/drop-emails?limit=100`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.status === 401) {
        clearGoogleSession();
        setSession(null);
        setInboxAddress("");
        setAuthError(
          "Your session needs a fresh sign-in. Click below to sign in again."
        );
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        setEmails([]);
        setInboxAddress("");
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        inboxAddress?: string;
        emails?: DropEmailItem[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not load inbox.");
        return;
      }
      if (typeof data.inboxAddress === "string") {
        setInboxAddress(data.inboxAddress);
      }
      const list = data.emails || [];
      setEmails(list);
      setCheckedIds((prev) => {
        if (prev.size === 0) return prev;
        const valid = new Set(list.map((e) => e.id));
        const next = new Set<string>();
        prev.forEach((id) => {
          if (valid.has(id)) next.add(id);
        });
        return next;
      });
      setSelectedId((prev) =>
        prev && list.some((e) => e.id === prev) ? prev : list[0]?.id || null
      );
    } catch {
      setError("Network error while loading drops inbox.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !session?.idToken) return;
    void loadEmails(session.idToken);
  }, [hydrated, session?.idToken, loadEmails]);

  const counts = useMemo(() => {
    let confirm = 0;
    let codes = 0;
    let unread = 0;
    for (const e of emails) {
      if (e.isConfirmation) confirm++;
      if (e.codes.length > 0) codes++;
      if (!e.processed) unread++;
    }
    return { total: emails.length, confirm, codes, unread };
  }, [emails]);

  const cleanedById = useMemo(() => {
    const map = new Map<
      string,
      { subject: string; from: string; body: string; links: string[]; images: string[] }
    >();
    for (const e of emails) {
      map.set(e.id, {
        subject: cleanEmailDisplayText(e.subject),
        from: cleanEmailDisplayText(e.fromName || e.senderDomain || e.fromAddress),
        body: cleanEmailDisplayText(e.textBody),
        links: (e.links || []).filter(isDisplayableLink),
        images: (e.images || []).filter(isSafeHttpUrl),
      });
    }
    return map;
  }, [emails]);

  const visibleEmails = useMemo(() => {
    const q = query.trim().toLowerCase();
    return emails.filter((e) => {
      if (filter === "confirm" && !e.isConfirmation) return false;
      if (filter === "codes" && e.codes.length === 0) return false;
      if (filter === "unread" && e.processed) return false;
      if (q) {
        const cleaned = cleanedById.get(e.id);
        const hay = `${cleaned?.from || ""} ${e.fromAddress} ${cleaned?.subject || e.subject} ${cleaned?.body || e.textBody} ${e.codes.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [emails, filter, query, cleanedById]);

  // Only operate bulk actions on checked emails that are currently visible
  const visibleCheckedIds = useMemo(() => {
    if (checkedIds.size === 0) return [] as string[];
    return visibleEmails.filter((e) => checkedIds.has(e.id)).map((e) => e.id);
  }, [visibleEmails, checkedIds]);

  const allVisibleSelected =
    visibleEmails.length > 0 && visibleCheckedIds.length === visibleEmails.length;
  const someVisibleSelected =
    visibleCheckedIds.length > 0 && visibleCheckedIds.length < visibleEmails.length;

  // Reset two-tap bulk delete confirmation whenever selection changes
  useEffect(() => {
    setConfirmBulkDelete(false);
  }, [visibleCheckedIds.length, filter, query]);

  const selected = useMemo(
    () => visibleEmails.find((e) => e.id === selectedId) || visibleEmails[0] || null,
    [visibleEmails, selectedId]
  );

  const handleSignIn = async () => {
    setAuthError(null);
    const res = await signInWithGoogleEmailOnly({
      actionLabel: "open the private owner inbox",
    });
    if (res.ok) {
      setForbidden(false);
      setSession(res.session);
    } else if (!res.cancelled) {
      setAuthError(res.error || "Sign-in did not complete. Please try again.");
    }
  };

  const handleSwitchAccount = async () => {
    clearGoogleSession();
    setSession(null);
    setForbidden(false);
    setEmails([]);
    setCheckedIds(new Set());
    setInboxAddress("");
    await handleSignIn();
  };

  const handleCopyAddress = async () => {
    if (!inboxAddress) return;
    try {
      await navigator.clipboard.writeText(inboxAddress);
      setCopiedAddr(true);
      showCopyToast(`Copied ${inboxAddress}!`);
      window.setTimeout(() => setCopiedAddr(false), 2000);
    } catch {
      showCopyToast(inboxAddress);
    }
  };

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (allVisibleSelected) {
      // Deselect all visible emails
      setCheckedIds((prev) => {
        const next = new Set(prev);
        for (const e of visibleEmails) next.delete(e.id);
        return next;
      });
    } else {
      // Select all visible emails
      setCheckedIds((prev) => {
        const next = new Set(prev);
        for (const e of visibleEmails) next.add(e.id);
        return next;
      });
    }
  };

  const handleMarkProcessed = async (ids: string[], processed: boolean) => {
    if (!session?.idToken || ids.length === 0) return;
    const idSet = new Set(ids);
    const prevEmails = emails;
    setBulkBusy(ids.length > 1);
    setEmails((prev) =>
      prev.map((e) => (idSet.has(e.id) ? { ...e, processed } : e))
    );
    try {
      const res = await fetch(`${API_BASE}/drop-emails`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.idToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ids, processed }),
      });
      if (res.status === 401) {
        clearGoogleSession();
        setSession(null);
        setAuthError("Your session expired. Sign in again to update emails.");
        return;
      }
      if (!res.ok) throw new Error("Update failed");
      if (ids.length > 1) {
        setCheckedIds((prev) => {
          const next = new Set(prev);
          for (const id of ids) next.delete(id);
          return next;
        });
        showCopyToast(
          `Marked ${ids.length} email${ids.length === 1 ? "" : "s"} as ${processed ? "Done" : "New"}.`
        );
      }
    } catch {
      setEmails(prevEmails);
      showCopyToast("Couldn't update email — please try again.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDeleteIds = async (ids: string[]) => {
    if (!session?.idToken || ids.length === 0) return;
    const idSet = new Set(ids);
    const prevEmails = emails;
    const prevSelected = selectedId;
    const prevChecked = checkedIds;

    // Pick next visible email cleanly when deleting the currently viewed message
    const remainingVisible = visibleEmails.filter((e) => !idSet.has(e.id));
    const nextEmails = emails.filter((e) => !idSet.has(e.id));

    setBulkBusy(ids.length > 1);
    setEmails(nextEmails);
    setCheckedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
    if (selectedId && idSet.has(selectedId)) {
      setSelectedId(remainingVisible[0]?.id || nextEmails[0]?.id || null);
    }

    try {
      const res =
        ids.length === 1
          ? await fetch(
              `${API_BASE}/drop-emails?id=${encodeURIComponent(ids[0])}`,
              {
                method: "DELETE",
                headers: { Authorization: `Bearer ${session.idToken}` },
              }
            )
          : await fetch(`${API_BASE}/drop-emails`, {
              method: "DELETE",
              headers: {
                Authorization: `Bearer ${session.idToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ ids }),
            });

      if (res.status === 401) {
        clearGoogleSession();
        setSession(null);
        setAuthError("Your session expired. Sign in again to delete emails.");
        return;
      }
      if (!res.ok) throw new Error("Delete failed");
      setConfirmBulkDelete(false);
      showCopyToast(
        ids.length === 1
          ? "Deleted email."
          : `Deleted ${ids.length} emails.`
      );
    } catch {
      setEmails(prevEmails);
      setSelectedId(prevSelected);
      setCheckedIds(prevChecked);
      showCopyToast("Couldn't delete email — please try again.");
    } finally {
      setBulkBusy(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-[var(--text-secondary)]">
        Loading private inbox...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-brand)]/10 text-[var(--accent-brand)] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-black text-[var(--text-primary)]">
              Private Owner Inbox
            </h1>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Sign in with your BrandBite owner Google account to view incoming brand newsletters, confirmation links, and promo codes.
            </p>
          </div>
          {authError && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
              {authError}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2.5 text-sm font-extrabold text-white transition-colors cursor-pointer"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            Sign In to Open Inbox
          </button>
        </div>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 text-center space-y-4 shadow-sm">
          <Lock className="w-8 h-8 text-[var(--accent-brand)] mx-auto" aria-hidden="true" />
          <div className="space-y-1.5">
            <h1 className="text-lg font-black text-[var(--text-primary)]">
              Private Owner Inbox
            </h1>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Signed in as <strong className="text-[var(--text-primary)]">{session.handle}</strong>, which doesn&apos;t have owner access yet. Sign out and sign back in with an authorized owner email to refresh your permissions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSwitchAccount()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2.5 text-sm font-extrabold text-white transition-colors cursor-pointer"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            Sign Out &amp; Sign In Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[var(--accent-brand)]">
              <Inbox className="w-4 h-4" aria-hidden="true" />
              Private Brand Drops Web Inbox
            </span>
            {inboxAddress && (
              <button
                type="button"
                onClick={() => void handleCopyAddress()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-0.5 text-xs font-mono font-bold text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <span>{inboxAddress}</span>
                {copiedAddr ? (
                  <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="w-3 h-3 text-[var(--text-secondary)]" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
          <h1 className="text-2xl font-black text-[var(--text-primary)] tracking-tight">
            Incoming Brand Newsletters &amp; Confirmations
          </h1>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => session?.idToken && void loadEmails(session.idToken)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-brand)] px-3.5 py-2 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {loading ? "Refreshing..." : "Refresh Inbox"}
        </button>
      </header>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${counts.total})` },
              { id: "confirm", label: `Confirmations (${counts.confirm})` },
              { id: "codes", label: `Promo Codes (${counts.codes})` },
              { id: "unread", label: `New (${counts.unread})` },
            ] as const
          ).map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(pill.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                    : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-auto">
          <Search
            className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search brands, codes, subjects..."
            className="theme-input w-full sm:w-64 rounded-xl border pl-8 pr-8 py-1.5 text-xs focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear inbox search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Bulk Selection & Actions Bar */}
      {visibleEmails.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              aria-pressed={allVisibleSelected}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                allVisibleSelected || someVisibleSelected
                  ? "bg-[var(--accent-brand)]/15 text-[var(--accent-brand)]"
                  : "bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              {allVisibleSelected ? (
                <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
              ) : someVisibleSelected ? (
                <MinusSquare className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {allVisibleSelected
                  ? `Deselect All (${visibleEmails.length})`
                  : `Select All (${visibleEmails.length})`}
              </span>
            </button>

            {visibleCheckedIds.length > 0 && (
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                {visibleCheckedIds.length} selected
              </span>
            )}
          </div>

          {visibleCheckedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleMarkProcessed(visibleCheckedIds, true)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Mark Done ({visibleCheckedIds.length})
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleMarkProcessed(visibleCheckedIds, false)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-[var(--accent-brand)] px-2.5 py-1 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <MailOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Mark New
              </button>
              {confirmBulkDelete ? (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleDeleteIds(visibleCheckedIds)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 px-2.5 py-1 text-xs font-extrabold text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Confirm Delete ({visibleCheckedIds.length})
                </button>
              ) : (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 px-2.5 py-1 text-xs font-extrabold text-red-700 dark:text-red-300 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Delete ({visibleCheckedIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCheckedIds(new Set());
                  setConfirmBulkDelete(false);
                }}
                className="rounded-lg px-2 py-1 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-bold text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Split Mail Client Layout */}
      {visibleEmails.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-12 text-center space-y-3">
          <Mail className="w-8 h-8 text-[var(--text-secondary)] mx-auto opacity-60" aria-hidden="true" />
          <p className="text-sm font-black text-[var(--text-primary)]">
            {emails.length === 0
              ? "No emails received yet"
              : "No emails match that filter"}
          </p>
          {emails.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] px-4 py-2 text-xs font-extrabold text-white transition-colors cursor-pointer"
            >
              Reset Filter &amp; Search
            </button>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
              Sign up for brand newsletters using{" "}
              <strong className="text-[var(--text-primary)]">
                {inboxAddress || "your private drops address"}
              </strong>{" "}
              — confirmation links, promo codes, product photos, and text will appear here within seconds!
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
          {/* Left Message List */}
          <div className="min-w-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] max-h-[72vh] overflow-y-auto overflow-x-hidden">
            {visibleEmails.map((item) => {
              const active = selected?.id === item.id;
              const checked = checkedIds.has(item.id);
              const cleaned = cleanedById.get(item.id);
              const displaySubject = cleaned?.subject || item.subject;
              const displayFrom =
                cleaned?.from || item.fromName || item.senderDomain || item.fromAddress;
              return (
                <div
                  key={item.id}
                  className={`flex items-start gap-2.5 p-3.5 transition-colors ${
                    active
                      ? "bg-[var(--accent-brand)]/10 border-l-4 border-l-[var(--accent-brand)]"
                      : checked
                      ? "bg-[var(--accent-brand)]/[0.05]"
                      : "hover:bg-[var(--bg-muted-card)]/70"
                  } ${item.processed ? "opacity-75" : ""}`}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-label={`Select email ${displaySubject}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleChecked(item.id);
                    }}
                    className={`mt-0.5 shrink-0 rounded p-0.5 transition-colors cursor-pointer ${
                      checked
                        ? "text-[var(--accent-brand)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Square className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      if (typeof window !== "undefined" && window.innerWidth < 1024) {
                        window.requestAnimationFrame(() => {
                          readerPaneRef.current?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          });
                        });
                      }
                    }}
                    className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
                      <span className="font-black text-[var(--text-primary)] truncate">
                        {displayFrom}
                      </span>
                      <span className="text-[var(--text-secondary)] shrink-0 tabular-nums">
                        {formatRelative(item.receivedAt)}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[var(--text-primary)] line-clamp-2 leading-snug break-words">
                      {displaySubject}
                    </p>
                    <div className="flex flex-wrap items-center gap-1 text-[10px] font-extrabold">
                      {item.isConfirmation && (
                        <span className="rounded bg-emerald-600 text-white px-1.5 py-0.5">
                          Confirm Signup
                        </span>
                      )}
                      {item.codes.length > 0 && (
                        <span className="rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 px-1.5 py-0.5">
                          {item.codes.length} Code{item.codes.length > 1 ? "s" : ""}
                        </span>
                      )}
                      {item.images.length > 0 && (
                        <span className="rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] px-1.5 py-0.5">
                          {item.images.length} Photo{item.images.length > 1 ? "s" : ""}
                        </span>
                      )}
                      {item.processed && (
                        <span className="text-[var(--text-secondary)] font-semibold">
                          ✓ Done
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Right Reader Pane */}
          {selected && (() => {
            const cleaned = cleanedById.get(selected.id);
            const cleanSubject = cleaned?.subject || selected.subject;
            const cleanFrom = cleaned?.from || selected.fromName || selected.senderDomain || "";
            const cleanBody = cleaned?.body || "";
            const cleanLinks = cleaned?.links || [];
            const visiblePhotos = (cleaned?.images || [])
              .slice(0, 8)
              .filter((img) => !brokenImages[img]);

            return (
              <div
                ref={readerPaneRef}
                className="min-w-0 w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5 shadow-xs scroll-mt-20"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4 min-w-0">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
                      {selected.isConfirmation && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 text-white px-2 py-0.5 text-[11px] font-extrabold shrink-0">
                          <Sparkles className="w-3 h-3" aria-hidden="true" />
                          Confirmation Email
                        </span>
                      )}
                      <span className="font-bold text-[var(--text-primary)] break-words">
                        {cleanFrom}
                      </span>
                      <span className="text-[var(--text-secondary)] text-[11px] break-all">
                        &lt;{selected.fromAddress}&gt;
                      </span>
                      <span className="text-[var(--text-secondary)] text-[11px] shrink-0">
                        • {formatRelative(selected.receivedAt)}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)] leading-snug break-words [overflow-wrap:anywhere]">
                      {cleanSubject}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handleMarkProcessed([selected.id], !selected.processed)
                      }
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                        selected.processed
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)]"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {selected.processed ? "Done" : "Mark Done"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteIds([selected.id])}
                      aria-label="Delete email"
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:border-red-500 hover:text-red-600 px-2.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Quick Action: Promo Codes */}
                {selected.codes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[var(--text-secondary)] inline-flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                      Extracted Codes:
                    </span>
                    {selected.codes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(code);
                            showCopyToast(`Copied ${code}!`);
                          } catch {
                            showCopyToast(code);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-mono font-black text-amber-800 dark:text-amber-300 cursor-pointer hover:bg-amber-500/20"
                      >
                        {code}
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick Action: Extracted Links (Confirmation links highlighted first!) */}
                {cleanLinks.length > 0 && (
                  <div className="space-y-2 min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      Extracted Links ({cleanLinks.length})
                    </p>
                    <div className="flex flex-wrap gap-2 min-w-0">
                      {[...cleanLinks]
                        .sort(
                          (a, b) =>
                            Number(isConfirmUrl(b)) - Number(isConfirmUrl(a))
                        )
                        .slice(0, 12)
                        .map((link, idx) => {
                          const confirm = selected.isConfirmation && isConfirmUrl(link);
                          let hostLabel = link;
                          try {
                            const u = new URL(link);
                            hostLabel = `${u.hostname.replace(/^www\./, "")}${
                              u.pathname.length > 26
                                ? u.pathname.slice(0, 26) + "…"
                                : u.pathname
                            }`;
                          } catch {
                            // fallback
                          }
                          return (
                            <a
                              key={idx}
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`max-w-full inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                                confirm
                                  ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                                  : "border border-[var(--border-strong)] bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                              }`}
                            >
                              <span className="truncate">
                                {confirm ? "Confirm Link: " : ""}
                                {hostLabel}
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Extracted Product Images */}
                {visiblePhotos.length > 0 && (
                  <div className="space-y-2 min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      Extracted Photos ({visiblePhotos.length})
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {visiblePhotos.map((img, idx) => (
                        <a
                          key={img}
                          href={img}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-muted-card)] aspect-square block hover:border-[var(--accent-brand)] transition-colors"
                        >
                          <img
                            src={img}
                            alt={`Email photo ${idx + 1}`}
                            loading="lazy"
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [img]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Readable Email Text */}
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                    Message Text
                  </p>
                  <div className="w-full max-w-full overflow-x-hidden overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted-card)]/60 p-4 text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-h-[420px]">
                    {cleanBody || "(No plain text content)"}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
