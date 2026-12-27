"use client";

import React, { useEffect } from "react";
import { Moon, Sun } from "lucide-react";
import { trackThemeToggle } from "@/lib/analytics";

const STORAGE_KEY = "color-scheme";

function applySchemeToDom(stored: string | null) {
  const valid = stored === "light" || stored === "dark" ? stored : null;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", valid ?? "light dark");
  }
  if (valid) {
    document.documentElement.dataset.theme = valid;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

interface ThemeToggleProps {
  variant?: "icon" | "menu-row";
  className?: string;
}

export function ThemeToggle({ variant = "icon", className = "" }: ThemeToggleProps) {
  useEffect(() => {
    // Sync across open tabs if localStorage changes elsewhere
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        applySchemeToDom(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleToggle = () => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }

    const systemScheme = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
    const currentlyRendered =
      stored === "light" || stored === "dark" ? stored : systemScheme;

    // Select the opposite of what the user currently sees
    const target = currentlyRendered === "dark" ? "light" : "dark";
    const matchesSystem = target === systemScheme;
    trackThemeToggle({ targetTheme: target, matchesSystem });

    try {
      if (matchesSystem) {
        // User is undoing their override — remove entry so site follows OS preference again
        localStorage.removeItem(STORAGE_KEY);
        applySchemeToDom(null);
      } else {
        localStorage.setItem(STORAGE_KEY, target);
        applySchemeToDom(target);
      }
    } catch {
      applySchemeToDom(target);
    }
  };

  if (variant === "menu-row") {
    return (
      <button
        type="button"
        onClick={handleToggle}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] px-3 py-2 text-sm font-bold text-[var(--text-primary)] transition-colors cursor-pointer ${className}`}
      >
        <span className="theme-show-when-light inline-flex items-center gap-2">
          <Moon className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
          <span>Dark Mode</span>
        </span>
        <span className="theme-show-when-dark items-center gap-2">
          <Sun className="w-4 h-4 text-[#fbbf24] shrink-0" aria-hidden="true" />
          <span>Light Mode</span>
        </span>
        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
          Tap to switch
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      className={`items-center justify-center rounded-xl border border-[var(--header-control-border)] bg-[var(--header-control-bg)] hover:bg-[var(--header-hover)] p-2 text-[var(--header-text)] transition-colors cursor-pointer ${
        className || "inline-flex"
      }`}
    >
      <span className="theme-show-when-light inline-flex items-center gap-1.5">
        <Moon className="w-4 h-4 text-[var(--header-accent)]" aria-hidden="true" />
        <span className="visually-hidden">Switch to dark theme</span>
      </span>
      <span className="theme-show-when-dark items-center gap-1.5">
        <Sun className="w-4 h-4 text-[#fbbf24]" aria-hidden="true" />
        <span className="visually-hidden">Switch to light theme</span>
      </span>
    </button>
  );
}
