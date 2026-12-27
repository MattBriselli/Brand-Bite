/**
 * Single source of truth for BrandBite's seasonal site themes.
 *
 * To switch the entire site (palette, ribbon, ambient backdrop, mascot hat,
 * and header/hero emojis), change ACTIVE_SEASONAL_THEME below and deploy.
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
  /** Accessory worn by the BrandBite burger mascot. */
  mascotHat: MascotHatStyle;
  /** Show the 4px seasonal ribbon along SiteHeader and SiteFooter. */
  showRibbon: boolean;
  /** Show subtle GPU-composited ambient backdrop particles (confetti, snow, etc.). */
  showParticles: boolean;
}

/**
 * 👉 SWAP THIS ONE LINE TO CHANGE THE SITE THEME:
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
    showRibbon: true,
    showParticles: true,
  },
  winter: {
    id: "winter",
    label: "Winter Edition",
    liveEmoji: "❄️",
    bannerEmoji: "❄️",
    mascotHat: "beanie",
    showRibbon: true,
    showParticles: true,
  },
  valentines: {
    id: "valentines",
    label: "Valentine's Edition",
    liveEmoji: "💘",
    bannerEmoji: "💘",
    mascotHat: "none",
    showRibbon: true,
    showParticles: false,
  },
  spring: {
    id: "spring",
    label: "Spring Edition",
    liveEmoji: "🌸",
    bannerEmoji: "🌸",
    mascotHat: "none",
    showRibbon: true,
    showParticles: false,
  },
  summer: {
    id: "summer",
    label: "Summer Edition",
    liveEmoji: "☀️",
    bannerEmoji: "☀️",
    mascotHat: "none",
    showRibbon: true,
    showParticles: false,
  },
  halloween: {
    id: "halloween",
    label: "Halloween Edition",
    liveEmoji: "🎃",
    bannerEmoji: "🎃",
    mascotHat: "none",
    showRibbon: true,
    showParticles: false,
  },
  christmas: {
    id: "christmas",
    label: "Christmas Edition",
    liveEmoji: "🎄",
    bannerEmoji: "🎄",
    mascotHat: "santa-hat",
    showRibbon: true,
    showParticles: true,
  },
};

export function getActiveSeasonalTheme(): SeasonalThemeConfig {
  return SEASONAL_THEMES[ACTIVE_SEASONAL_THEME];
}
