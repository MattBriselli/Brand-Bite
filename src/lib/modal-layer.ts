"use client";

let activeScrollLocks = 0;
let savedBodyOverflow: string | null = null;

/**
 * Reference-counted body scroll lock so nested modals/drawers (e.g. Sign-In
 * opened over ArticleActionModal or MyBrandBiteDrawer) never leave
 * `document.body.style.overflow = "hidden"` stuck when closing in the same commit.
 */
export function lockBodyScroll(): () => void {
  if (typeof document === "undefined") {
    return () => {};
  }
  if (activeScrollLocks === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  activeScrollLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (activeScrollLocks === 0) {
      document.body.style.overflow = savedBodyOverflow ?? "";
      savedBodyOverflow = null;
    }
  };
}

/**
 * Determines whether `dialogEl` is the highest stacked `[role="dialog"]`
 * by comparing computed `z-index` first (breaking ties by DOM order),
 * so high-z portals or inline modals (e.g. z-[120] auth modal) always beat
 * lower-z modals (z-[60]) regardless of DOM tree position.
 */
export function isTopmostDialog(dialogEl: HTMLElement | null): boolean {
  if (!dialogEl || typeof document === "undefined") return true;
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"]')
  );
  if (dialogs.length <= 1) return true;

  let topEl = dialogs[0];
  let topZ = Number.parseInt(window.getComputedStyle(topEl).zIndex, 10);
  if (!Number.isFinite(topZ)) topZ = 0;

  for (let i = 1; i < dialogs.length; i += 1) {
    const candidate = dialogs[i];
    const parsedZ = Number.parseInt(window.getComputedStyle(candidate).zIndex, 10);
    const z = Number.isFinite(parsedZ) ? parsedZ : 0;
    if (z >= topZ) {
      topZ = z;
      topEl = candidate;
    }
  }

  return topEl === dialogEl;
}
