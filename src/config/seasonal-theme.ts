/**
 * Single source of truth for BrandBite's seasonal additive flair.
 *
 * House uniforms (Coral & Ink home, Cobalt & Butter alternate in brand-uniform.ts)
 * ALWAYS own colors, mastheads, buttons, and section bands. Seasonal themes only
 * layer non-clashing additive flair: mascot hat (color-checked against both coral
 * and cobalt emblems), live/banner emoji, and uniform-neutral ambient particles.
 */

export type SeasonalThemeId =
  | "classic"
  | "new-years"
  | "winter"
  | "valentines"
  | "spring"
  | "summer"
  | "halloween"
  | "christmas";

export type MascotHatStyle = "none" | "party-hat" | "santa-hat" | "beanie";

export interface SeasonalThemeConfig {
  id: SeasonalThemeId;
  label: string;
  /** Shown in the header Live pill (e.g. "🥂 Live"). */
  liveEmoji: string;
  /** Shown in the home social follow bar. */
  bannerEmoji: string;
  /** Uniform-safe accessory worn by the BrandBite burger mascot. */
  mascotHat: MascotHatStyle;
  /** Reserved for optional uniform-aware accent ribbon (off by default so .uniform-top-bar stays clean). */
  showRibbon: boolean;
  /** Show subtle GPU-composited uniform-neutral ambient backdrop particles (sparkles/snow). */
  showParticles: boolean;
}

/**
 * 👉 SWAP THIS ONE LINE TO CHANGE THE SEASONAL FLAIR:
 */
export const ACTIVE_SEASONAL_THEME: SeasonalThemeId = "new-years";

export const SEASONAL_THEMES: Record<SeasonalThemeId, SeasonalThemeConfig> = {
  classic: {
    id: "classic",
    label: "Classic BrandBite",
    liveEmoji: "🔥",
    bannerEmoji: "🍔",
    mascotHat: "none",
    showRibbon: false,
    showParticles: false,
  },
  "new-years": {
    id: "new-years",
    label: "New Year's Edition",
    liveEmoji: "🥂",
    bannerEmoji: "🥂",
    mascotHat: "party-hat",
    showRibbon: false,
    showParticles: true,
  },
  winter: {
    id: "winter",
    label: "Winter Edition",
    liveEmoji: "❄️",
    bannerEmoji: "❄️",
    mascotHat: "beanie",
    showRibbon: false,
    showParticles: true,
  },
  valentines: {
    id: "valentines",
    label: "Valentine's Edition",
    liveEmoji: "💘",
    bannerEmoji: "💘",
    mascotHat: "none",
    showRibbon: false,
    showParticles: false,
  },
  spring: {
    id: "spring",
    label: "Spring Edition",
    liveEmoji: "🌸",
    bannerEmoji: "🌸",
    mascotHat: "none",
    showRibbon: false,
    showParticles: false,
  },
  summer: {
    id: "summer",
    label: "Summer Edition",
    liveEmoji: "☀️",
    bannerEmoji: "☀️",
    mascotHat: "none",
    showRibbon: false,
    showParticles: false,
  },
  halloween: {
    id: "halloween",
    label: "Halloween Edition",
    liveEmoji: "🎃",
    bannerEmoji: "🎃",
    mascotHat: "none",
    showRibbon: false,
    showParticles: false,
  },
  christmas: {
    id: "christmas",
    label: "Christmas Edition",
    liveEmoji: "🎄",
    bannerEmoji: "🎄",
    mascotHat: "santa-hat",
    showRibbon: false,
    showParticles: true,
  },
};

export function getActiveSeasonalTheme(): SeasonalThemeConfig {
  return SEASONAL_THEMES[ACTIVE_SEASONAL_THEME];
}
