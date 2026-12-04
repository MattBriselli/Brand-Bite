"use client";

import { readGoogleSession } from "@/lib/google-auth";

const API_BASE = (
  process.env.NEXT_PUBLIC_SIGHTINGS_API_URL || "https://api.eatbrandbite.com/sightings"
).replace(/\/sightings\/?$/, "");

const CLIENT_ID_STORAGE_KEY = "brandbite:poll-client-id";
const LOCAL_VOTES_STORAGE_KEY = "brandbite:poll-votes";
export const POLL_VOTED_EVENT = "brandbite:poll-voted";

export interface PollTally {
  total: number;
  counts: Record<string, number>;
}

export function getPollClientId(): string {
  if (typeof window === "undefined") return "";
  try {
    let cid = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!cid || cid.length < 8) {
      cid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `bb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, cid);
    }
    return cid;
  } catch {
    return "";
  }
}

export function readLocalPollVotes(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_VOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalPollVote(pollId: string, optionId: string): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readLocalPollVotes();
    existing[pollId] = optionId;
    localStorage.setItem(LOCAL_VOTES_STORAGE_KEY, JSON.stringify(existing));
    window.dispatchEvent(
      new CustomEvent(POLL_VOTED_EVENT, { detail: { pollId, optionId } })
    );
  } catch {
    // Ignore storage errors
  }
}

export async function fetchPollResults(pollIds: string[]): Promise<{
  results: Record<string, PollTally>;
  userVotes: Record<string, string>;
}> {
  if (pollIds.length === 0) return { results: {}, userVotes: {} };
  try {
    const clientId = getPollClientId();
    const session = readGoogleSession();
    const params = new URLSearchParams({ ids: pollIds.join(",") });
    if (clientId) params.set("clientId", clientId);

    const headers: Record<string, string> = { Accept: "application/json" };
    if (session?.idToken) {
      headers.Authorization = `Bearer ${session.idToken}`;
    }

    const res = await fetch(`${API_BASE}/polls?${params.toString()}`, {
      method: "GET",
      headers,
      cache: "no-store",
    });
    if (!res.ok) return { results: {}, userVotes: {} };
    const data = await res.json();
    if (!data?.ok) return { results: {}, userVotes: {} };

    const serverVotes = (data.userVotes && typeof data.userVotes === "object"
      ? data.userVotes
      : {}) as Record<string, string>;

    // Sync any server-known votes (e.g. signed-in across devices) into local cache
    if (typeof window !== "undefined" && Object.keys(serverVotes).length > 0) {
      try {
        const merged = { ...readLocalPollVotes(), ...serverVotes };
        localStorage.setItem(LOCAL_VOTES_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Ignore storage errors
      }
    }

    return {
      results: (data.results && typeof data.results === "object" ? data.results : {}) as Record<
        string,
        PollTally
      >,
      userVotes: serverVotes,
    };
  } catch {
    return { results: {}, userVotes: {} };
  }
}

export async function submitPollVote(
  pollId: string,
  optionId: string
): Promise<{
  ok: boolean;
  optionId?: string;
  alreadyVoted?: boolean;
  total?: number;
  counts?: Record<string, number>;
  error?: string;
}> {
  try {
    const clientId = getPollClientId();
    const session = readGoogleSession();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (session?.idToken) {
      headers.Authorization = `Bearer ${session.idToken}`;
    }

    const res = await fetch(`${API_BASE}/polls`, {
      method: "POST",
      headers,
      body: JSON.stringify({ pollId, optionId, clientId }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not save your vote right now." };
    }
    const lockedOptionId =
      typeof data.optionId === "string" && data.optionId ? data.optionId : optionId;
    saveLocalPollVote(pollId, lockedOptionId);
    return {
      ok: true,
      optionId: lockedOptionId,
      alreadyVoted: Boolean(data.alreadyVoted),
      total: Number(data.total || 0),
      counts: (data.counts || {}) as Record<string, number>,
    };
  } catch {
    return { ok: false, error: "Network error — please try voting again." };
  }
}
