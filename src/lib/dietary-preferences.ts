"use client";

import { useEffect, useState } from "react";
import {
  AUTH_CHANGED_EVENT,
  readGoogleSession,
} from "@/lib/google-auth";
import type { BrandCatalogItem } from "@/data/brand-catalogs";

export type DietaryFilterId =
  | "oat-milk"
  | "almond-milk"
  | "coconut-milk"
  | "soy-milk"
  | "dairy-free"
  | "vegan"
  | "gluten-free";

export interface DietaryOption {
  id: DietaryFilterId;
  label: string;
  shortLabel: string;
  group: "alt-milk" | "restriction";
  description: string;
}

export const DIETARY_OPTIONS: DietaryOption[] = [
  {
    id: "oat-milk",
    label: "Oat Milk",
    shortLabel: "Oat Milk",
    group: "alt-milk",
    description: "Oat-milk pints, lattes, creamers & drinks",
  },
  {
    id: "almond-milk",
    label: "Almond Milk",
    shortLabel: "Almond Milk",
    group: "alt-milk",
    description: "Almond-milk coffee drinks, creamers & desserts",
  },
  {
    id: "coconut-milk",
    label: "Coconut Milk",
    shortLabel: "Coconut Milk",
    group: "alt-milk",
    description: "Coconut-milk & coconut-cream pints, shakes & sips",
  },
  {
    id: "soy-milk",
    label: "Soy Milk",
    shortLabel: "Soy Milk",
    group: "alt-milk",
    description: "Soy-milk espresso drinks, creamers & treats",
  },
  {
    id: "dairy-free",
    label: "Dairy-Free",
    shortLabel: "Dairy-Free",
    group: "restriction",
    description: "Non-dairy & plant-based menu picks (includes alt-milk & vegan)",
  },
  {
    id: "vegan",
    label: "Vegan",
    shortLabel: "Vegan",
    group: "restriction",
    description: "100% plant-based food, cookies, ice cream & snacks",
  },
  {
    id: "gluten-free",
    label: "Gluten-Free",
    shortLabel: "Gluten-Free",
    group: "restriction",
    description: "Gluten-free & wheat-free menu items, pints & snacks",
  },
];

export const DIETARY_OPTION_MAP: Record<DietaryFilterId, DietaryOption> =
  Object.fromEntries(DIETARY_OPTIONS.map((o) => [o.id, o])) as Record<
    DietaryFilterId,
    DietaryOption
  >;

const VALID_IDS = new Set<string>(DIETARY_OPTIONS.map((o) => o.id));
const LOCAL_DIETARY_KEY = "brandbite:dietary-prefs-v1";
const API_BASE = "https://api.eatbrandbite.com";
export const DIETARY_CHANGED_EVENT = "brandbite:dietary-prefs-changed";

function sanitizeIds(raw: unknown): DietaryFilterId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<DietaryFilterId>();
  const out: DietaryFilterId[] = [];
  for (const item of raw) {
    const id = String(item || "").trim().toLowerCase();
    if (VALID_IDS.has(id) && !seen.has(id as DietaryFilterId)) {
      seen.add(id as DietaryFilterId);
      out.push(id as DietaryFilterId);
    }
  }
  return out;
}

export function readLocalDietaryPrefs(): DietaryFilterId[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_DIETARY_KEY);
    if (!raw) return [];
    return sanitizeIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeLocalDietaryPrefs(ids: DietaryFilterId[]): void {
  if (typeof window === "undefined") return;
  try {
    const clean = sanitizeIds(ids);
    if (clean.length === 0) {
      localStorage.removeItem(LOCAL_DIETARY_KEY);
    } else {
      localStorage.setItem(LOCAL_DIETARY_KEY, JSON.stringify(clean));
    }
    window.dispatchEvent(
      new CustomEvent(DIETARY_CHANGED_EVENT, { detail: clean })
    );
  } catch {
    // Ignore storage quota errors
  }
}

async function syncDietaryToCloud(ids: DietaryFilterId[]): Promise<void> {
  const session = readGoogleSession();
  if (!session?.idToken) return;
  try {
    await fetch(`${API_BASE}/me/dietary`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.idToken}`,
      },
      body: JSON.stringify({ dietaryPrefs: ids }),
    });
  } catch {
    // Local preference remains source of truth offline
  }
}

let cloudLoadedForToken: string | null = null;

async function hydrateDietaryFromCloud(): Promise<DietaryFilterId[] | null> {
  const session = readGoogleSession();
  if (!session?.idToken) {
    cloudLoadedForToken = null;
    return null;
  }
  if (cloudLoadedForToken === session.idToken) return null;
  cloudLoadedForToken = session.idToken;
  try {
    const res = await fetch(`${API_BASE}/me/dietary`, {
      headers: { Authorization: `Bearer ${session.idToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; dietaryPrefs?: unknown };
    if (!data?.ok) return null;
    const remote = sanitizeIds(data.dietaryPrefs);
    const local = readLocalDietaryPrefs();
    // If local has prefs and cloud is empty, push local up; otherwise union cleanly
    if (local.length > 0 && remote.length === 0) {
      void syncDietaryToCloud(local);
      return local;
    }
    if (remote.length > 0) {
      const merged = sanitizeIds([...remote, ...local]);
      if (merged.length !== remote.length) {
        void syncDietaryToCloud(merged);
      }
      writeLocalDietaryPrefs(merged);
      return merged;
    }
    return remote;
  } catch {
    return null;
  }
}

export function setDietaryPrefs(ids: DietaryFilterId[]): DietaryFilterId[] {
  const clean = sanitizeIds(ids);
  writeLocalDietaryPrefs(clean);
  void syncDietaryToCloud(clean);
  return clean;
}

export function toggleDietaryPref(id: DietaryFilterId): DietaryFilterId[] {
  const current = readLocalDietaryPrefs();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  return setDietaryPrefs(next);
}

export function clearDietaryPrefs(): DietaryFilterId[] {
  return setDietaryPrefs([]);
}

export function useDietaryPreferences(): {
  dietaryPrefs: DietaryFilterId[];
  hydrated: boolean;
  toggle: (id: DietaryFilterId) => void;
  setAll: (ids: DietaryFilterId[]) => void;
  clear: () => void;
} {
  const [dietaryPrefs, setState] = useState<DietaryFilterId[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setState(readLocalDietaryPrefs());
    setHydrated(true);
    void hydrateDietaryFromCloud();

    const onChanged = (e: Event) => {
      const custom = e as CustomEvent<DietaryFilterId[]>;
      setState(Array.isArray(custom.detail) ? custom.detail : readLocalDietaryPrefs());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_DIETARY_KEY) {
        setState(readLocalDietaryPrefs());
      }
    };
    const onAuth = () => {
      cloudLoadedForToken = null;
      void hydrateDietaryFromCloud();
    };
    window.addEventListener(DIETARY_CHANGED_EVENT, onChanged);
    window.addEventListener("storage", onStorage);
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    return () => {
      window.removeEventListener(DIETARY_CHANGED_EVENT, onChanged);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
    };
  }, []);

  return {
    dietaryPrefs,
    hydrated,
    toggle: (id) => setState(toggleDietaryPref(id)),
    setAll: (ids) => setState(setDietaryPrefs(ids)),
    clear: () => setState(clearDietaryPrefs()),
  };
}

// ---------------------------------------------------------------------------
// Smart Dietary Matching Engine (Catalog Items + Free-Text Articles/Wire/Deals)
// ---------------------------------------------------------------------------

const TEXT_PATTERNS: { id: DietaryFilterId; re: RegExp }[] = [
  { id: "oat-milk", re: /\b(?:oat\s*milk|oatmilk|oat\s+creamer|oat\s+beverage|oat\s+latte|oat\s+base)\b/i },
  { id: "almond-milk", re: /\b(?:almond\s*milk|almondmilk|almond\s+creamer|almond\s+beverage)\b/i },
  { id: "coconut-milk", re: /\b(?:coconut\s*milk|coconutmilk|coconut\s+water\s+sherbet|coconut\s+base)\b/i },
  { id: "soy-milk", re: /\b(?:soy\s*milk|soymilk|soy\s+creamer|soy\s+beverage)\b/i },
  { id: "vegan", re: /(?:\b(?:vegan|plant[- ]based)\b|\(v\))/i },
  { id: "dairy-free", re: /\b(?:dairy[- ]free|non[- ]dairy|lactose[- ]free)\b/i },
  { id: "gluten-free", re: /\b(?:gluten[- ]free|wheat[- ]free|certified\s+gf|\bgf\b)\b/i },
];

/**
 * Extracts all dietary & alt-milk tags applicable to a Menu Tracker item.
 */
export function getCatalogItemDietaryTags(item: BrandCatalogItem): DietaryFilterId[] {
  const set = new Set<DietaryFilterId>();
  const text = `${item.name || ""} ${item.group || ""} ${item.summary || ""}`;

  if (item.oatMilk || item.altMilk === "oat") {
    set.add("oat-milk");
    set.add("dairy-free");
  }
  if (item.altMilk === "almond") {
    set.add("almond-milk");
    set.add("dairy-free");
  }
  if (item.altMilk === "coconut") {
    set.add("coconut-milk");
    set.add("dairy-free");
  }
  if (item.altMilk === "soy") {
    set.add("soy-milk");
    set.add("dairy-free");
  }
  if (item.vegan) {
    set.add("vegan");
    set.add("dairy-free");
  }
  if (item.dairyFree) {
    set.add("dairy-free");
  }
  if (item.glutenFree) {
    set.add("gluten-free");
  }

  // Supplement from structured item text for coconut/vegan/GF cues
  for (const { id, re } of TEXT_PATTERNS) {
    if (re.test(text)) {
      if (id === "coconut-milk" && !item.dairyFree && !item.vegan && !item.altMilk) {
        continue;
      }
      set.add(id);
      if (id === "vegan" || id === "oat-milk" || id === "almond-milk" || id === "coconut-milk" || id === "soy-milk") {
        set.add("dairy-free");
      }
    }
  }
  if ((item.dairyFree || item.vegan) && /\bcoconut\s+cream\b/i.test(text)) {
    set.add("coconut-milk");
    set.add("dairy-free");
  }

  return Array.from(set);
}

/**
 * Extracts dietary & alt-milk tags from article/wire/special text.
 */
export function getTextDietaryTags(text: string): DietaryFilterId[] {
  if (!text) return [];
  // Strip editorial section headers ("Dairy-free options:", "Dairy-free watch:") and negated mentions
  // ("no dairy-free or plant-based options", "not gluten-free", "isn't vegan") so disclaimers don't trigger badges
  const cleaned = text
    .replace(
      /(?:\*\*)?\b(?:dairy[- ]free|non[- ]dairy|plant[- ]based|vegan|gluten[- ]free)\s+(?:options?|watch|note|status|update|alternatives?)\s*:(?:\*\*)?/gi,
      ""
    )
    .replace(
      /\b(?:no|without|zero)\s+(?:dedicated\s+|announced\s+)?(?:dairy[- ]free|non[- ]dairy|plant[- ]based|vegan|gluten[- ]free|oat[- ]?milk|almond[- ]?milk|coconut[- ]?milk|soy[- ]?milk)(?:\s*(?:,|\/|\bor\b|\band\b)\s*(?:dairy[- ]free|non[- ]dairy|plant[- ]based|vegan|gluten[- ]free|oat[- ]?milk|almond[- ]?milk|coconut[- ]?milk|soy[- ]?milk))*\b/gi,
      ""
    )
    .replace(
      /\b(?:not|isn't|aren't|is\s+not|are\s+not)\s+(?:certified\s+)?(?:dairy[- ]free|non[- ]dairy|plant[- ]based|vegan|gluten[- ]free)(?:\s*(?:,|\/|\bor\b|\band\b)\s*(?:dairy[- ]free|non[- ]dairy|plant[- ]based|vegan|gluten[- ]free))*\b/gi,
      ""
    );

  const set = new Set<DietaryFilterId>();
  for (const { id, re } of TEXT_PATTERNS) {
    if (re.test(cleaned)) {
      set.add(id);
      if (id === "vegan" || id === "oat-milk" || id === "almond-milk" || id === "coconut-milk" || id === "soy-milk") {
        set.add("dairy-free");
      }
    }
  }
  // Only treat "coconut cream" as coconut-milk when dairy-free/vegan context is also present
  if ((set.has("dairy-free") || set.has("vegan")) && /\bcoconut\s+cream\b/i.test(cleaned)) {
    set.add("coconut-milk");
  }
  // Never falsely badge a dairy-only item as oat-milk/dairy-free/vegan just because the article suggests pairing it with oat milk
  if (
    /\b(?:is\s+currently\s+dairy[- ]only|dairy[- ]only|no\s+(?:dedicated\s+)?dairy[- ]free\s+version|contain[s]?\s+milk)\b/i.test(
      text
    )
  ) {
    set.delete("dairy-free");
    set.delete("vegan");
    set.delete("oat-milk");
    set.delete("almond-milk");
    set.delete("coconut-milk");
    set.delete("soy-milk");
  }
  return Array.from(set);
}

/**
 * Returns the subset of a user's active dietary preferences that match an item's tags.
 */
export function getMatchingUserDietaryPrefs(
  itemTags: DietaryFilterId[],
  userPrefs: DietaryFilterId[]
): DietaryFilterId[] {
  if (!userPrefs.length || !itemTags.length) return [];
  const tagSet = new Set(itemTags);
  return userPrefs.filter((pref) => tagSet.has(pref));
}

/**
 * Checks whether an article/item explicitly calls out containing dairy or wheat/gluten
 * when the user has conflicting dietary restrictions enabled.
 */
export function detectDietaryHeadsUp(
  text: string,
  userPrefs: DietaryFilterId[]
): string | null {
  if (!text || !userPrefs.length) return null;
  const wantsDairyFree =
    userPrefs.includes("dairy-free") ||
    userPrefs.includes("vegan") ||
    userPrefs.includes("oat-milk") ||
    userPrefs.includes("almond-milk") ||
    userPrefs.includes("coconut-milk") ||
    userPrefs.includes("soy-milk");
  const wantsGf = userPrefs.includes("gluten-free");

  if (
    wantsDairyFree &&
    /\b(?:is\s+currently\s+dairy[- ]only|dairy[- ]only|no\s+(?:dedicated\s+)?dairy[- ]free\s+version|contain[s]?\s+milk)\b/i.test(
      text
    )
  ) {
    return "Heads up: Contains dairy (see dairy-free note inside)";
  }
  if (
    wantsGf &&
    /\b(?:contains\s+(?:milk,\s*eggs,\s*)?wheat|not\s+gluten[- ]free)\b/i.test(text)
  ) {
    return "Heads up: Contains wheat / gluten";
  }
  return null;
}
