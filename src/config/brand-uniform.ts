/**
 * Single source of truth for BrandBite's committed house color uniforms.
 *
 * BrandBite uses a two-uniform system modeled after baseball jerseys:
 * - "coral-ink"     (Home Uniform — default): Midnight Ink masthead, crisp snow
 *                   canvas, Electric Coral CTAs & logo, rose-ice tinted zone bands.
 * - "cobalt-butter" (Alternate Uniform — rare switch-up): Crisp white masthead,
 *                   editorial cream paper, Electric Cobalt accents, butter-yellow
 *                   endcaps & highlight badges.
 *
 * Swap ACTIVE_BRAND_UNIFORM below to suit up in the alternate jersey site-wide.
 * You can also preview the alternate uniform live on any page via ?uniform=alt.
 */

export type BrandUniformId = "coral-ink" | "cobalt-butter";

export interface BrandUniformConfig {
  id: BrandUniformId;
  name: string;
  role: "home" | "alternate";
  summary: string;
  accentHex: string;
}

/**
 * 👉 SWAP THIS ONE LINE TO SWITCH BETWEEN HOME & ALTERNATE UNIFORM:
 */
export const ACTIVE_BRAND_UNIFORM: BrandUniformId = "coral-ink";

export const BRAND_UNIFORMS: Record<BrandUniformId, BrandUniformConfig> = {
  "coral-ink": {
    id: "coral-ink",
    name: "Coral & Ink",
    role: "home",
    summary: "Midnight Ink masthead, crisp snow canvas, Electric Coral CTAs & rose-ice bands.",
    accentHex: "#ff385c",
  },
  "cobalt-butter": {
    id: "cobalt-butter",
    name: "Cobalt & Butter",
    role: "alternate",
    summary: "Alternate uniform: editorial cream paper, Electric Cobalt masthead/CTAs & butter-yellow bands.",
    accentHex: "#2563eb",
  },
};

export function getActiveBrandUniform(): BrandUniformConfig {
  return BRAND_UNIFORMS[ACTIVE_BRAND_UNIFORM];
}
