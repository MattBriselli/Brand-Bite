# BrandBite Design Ethos: The Supermarket Front Page

BrandBite sits at the intersection of **fast-food journalism** and **everyday grocery/menu discovery**. Our layout rules combine three proven attention disciplines:

1. **Newspaper Front-Page Design** *(Poynter EyeTrack, Mario Garcia modular broadsheet)*
2. **Grocery Store Merchandising** *(Decompression Zone, Eye-Level = Buy-Level, Endcaps, Brand Blocking, Perimeter Loop)*
3. **Editorial UX & Choice-Load Science** *(Hick's Law, Variable Card Density, Magazine Visual Pacing)*

---

## The 9 Core Rules

### 1. One Undisputed Centerpiece (Newspaper CVI + Eye-Level Buy-Level)
- Every top-level page gets **one clear Center of Visual Impact (CVI)** above the fold — never three competing banners of equal weight.
- On the homepage, the Lead Story commands **8 of 12 columns** (large appetizing product photo, crisp brand logo badge, bold headline, 1-line hook, clear CTA), flanked by a tight **4-column "Today's Top Bites" rail** of 4 photo-backed scannable stories.
- *Poynter EyeTrack:* Eyes lock onto the dominant food photo first, then the headline, and almost never read dense gray blurbs before deciding to click.

### 2. Respect the Decompression Zone (Zero Doorway Clutter)
- Grocery stores keep the first 15 feet inside the door clear so shoppers orient themselves before making choices.
- Never dump search inputs, multi-row filter bars, sort switches, or account-customization toolbars at the top of the homepage. Keep heavy filtering inside dedicated aisles (`/live`, `/brands`, `/deals`, `/trackers`).

### 3. Endcap Zoning & Strict Choice Caps (Hick's Law)
- Like grocery endcaps, every homepage band serves **one focused job**, caps visible items at **3–4 cards (1 clean row)**, and offers **one unmistakable doorway** into its deeper aisle (`/specials`, `/trackers`, `/brands`, `/deals`, `/map`, `/polls`, `/live`).
- Never repeat the same module twice on one page (e.g., no duplicate Specials or Polls inside feeds).

### 4. Photography First, Brand Logos Second (Show the Actual Food!)
- **Default to real article & product photography everywhere content appears** — hero stories, "Today's Top Bites" rails, wire digests, promo/deal cards, global map previews, coming-soon sightings, and menu tracker items.
- **Never use a brand logo where a real article or product photo belongs.** Food readers click because a cookie, drink, or burger looks mouthwatering — a corporate logo alone is wallpaper.
- Reserve standalone `BrandLogo` tiles (`40–64px`, crisp high-res only) for pure brand-navigation aisles (like the Brand Blocking shelf or `/brands` directory), compact corner badges layered onto product photos, or last-resort fallbacks when no verified product image exists.

### 5. Variable Density & Magazine Pacing
- Never stack two identical 4-column card grids back-to-back.
- Deliberately alternate visual shapes and whitespace (`space-y-10 sm:space-y-14`):
  1. **Asymmetric Broadsheet Split (8 + 4)** — Hero Photo Centerpiece + 4 Photo-Backed Top Bites Rail
  2. **Pure Visual Brand Shelf** — 8 crisp BrandLogos (zero body copy)
  3. **4-Card Visual Endcap** — Specials On Now (full-bleed product photography)
  4. **2-Column Interactive Palette Cleanser** — 1 Live Poll + Photo-Backed Verified Deal & Global Map spotlights
  5. **3-Card Sneak Peek Row** — Coming Soon & Early Sightings (real product photos + source attribution)
  6. **4-Card Photo Row** — Interactive Menu Trackers (zero orphan wrap)
  7. **2-Column Photo Digest** — 6 photo-backed wire headlines leading to `/live`
  8. **Checkout Lane** — Compact Social & Newsletter follow bar

### 6. Trail-Making Over Dead Ends (Multi-Click Session Depth)
- The homepage is a **front page and store directory**, not a 3,000-item dumping ground.
- Every zone should pull curious readers one click deeper into a focused destination (an original review, a brand hub, a menu tracker, a live poll, or the global map) where related trails keep them exploring.

### 7. Every Link Must Be Significant (Zero Generic Homepage Dead-Ends)
- **Every clickable link on an item must take the reader somewhere genuinely useful for that exact item** — never bounce a reader from a specific drop or spoiler to a generic root homepage (e.g., `crumbl.com`).
- **Coming Soon / Spoiler items MUST link to the evidence ("how we know"):** link directly to our BrandBite Original preview (`/reviews/...`), the official brand press release/announcement, or the verified news report that broke the drop.
- **Live catalog items** should link to the specific product page, official flavor search, or BrandBite coverage. If no deep product/source URL exists for an item, keep its title as clean plain text rather than faking a link to the chain's homepage (reserve a single explicit `"Official Menu"` link at the tracker header).

### 8. Keep Track of Everything Timely (Self-Destruct Timers & Site-Wide Garbage Collection)
- **Stale dates destroy reader trust instantly.** Showing `"Drops Dec 7 – Dec 13"` as `"Coming Soon"` in late December is a critical defect.
- **Mandatory Self-Destruct Timers:** Every `upcoming` item, dated `new-drop`, rotating special, or poll MUST carry an explicit machine-readable expiration/launch date (`launchesAt` / `expiresAt`). Runtime UI auto-retires expired items immediately on the client even before the next deploy.
- **Automated Site-Wide Garbage Collection:** `scripts/garbage-collect-timely.mjs` runs daily on GitHub Actions (and `scripts/verify-site-integrity.mjs` gates every build) to automatically archive expired upcoming/dated drops (preserving slugs and reader ratings), prune expired specials, and block builds if any past-date `upcoming` item or missing self-destruct timer sneaks in.

### 9. Effortless Deep-Linking (Copy Any Section Without Visual Clutter)
- **Every major section on BrandBite should be 1 tap away from sharing** — homepage zones, menu trackers, verified promo codes, global menu comparisons, polls, and articles.
- **Zero visual burden:** Never slap noisy floating share bars onto every module. Instead, pair clean `#section-anchor` IDs (`scroll-mt-24`) with click-to-copy `CopyableTitle` headings featuring a whisper-quiet inline link icon (`opacity-25` at rest, crisp accent on hover/focus, instant checkmark + toast on click) so sharing any exact slice of the site feels effortless and native.

### 10. Committed House Uniform System (Home + Alternate Jersey)
- **Never drift into generic black & white.** BrandBite commits to two cohesive, unmistakable house uniforms controlled in `src/config/brand-uniform.ts` (`ACTIVE_BRAND_UNIFORM`) — modeled after baseball uniforms, almost never mixed (at most once per year):
  - **Home Uniform — `Coral & Ink` (default):** Midnight Ink masthead & footer (`#111827` / `#0F172A`), crisp snow canvas (`#F7F8FA`, dark `#0B1120`), Electric Coral CTAs, active pills & chomp emblem (`#FF385C` / `#E11D48`), and soft rose-ice tinted endcap bands (`#FFF0F3`, dark `#221626`).
  - **Alternate Uniform — `Cobalt & Butter` (rare switch-up):** Crisp white masthead (`#FFFFFF`) with bold Cobalt wordmark & 3px top bar, editorial cream paper (`#FAF8F1`, dark `#0D1220`), Electric Cobalt CTAs & chomp emblem (`#2563EB` / `#1D4ED8`), and warm butter-yellow endcap bands & highlight pops (`#FEF3C7` / `#FDE047`). Preview live anytime via `?uniform=alt`.
- **Seasonal flair stays purely additive** (mascot hat, emoji, optional particles) and never hijacks house uniform surfaces or active pill colors.

---

## Rollout Across Aisles (Shipped)
All major aisles follow the 10-rule ethos and adapt automatically to both house uniforms (`Coral & Ink` + `Cobalt & Butter`):
1. **`/deals`:** Photo-first deal & code cards inside `.theme-band` hero endcaps (`#ending-soon`, `#verified-codes`) + deep-linkable `#birthday-freebies`.
2. **`/brands`:** Prominent `56px` (`lg`) directory logos anchoring active/expanded brand cards, house-token badges, and `#active-brands` / `#quiet-brands` deep-links.
3. **`/trackers`:** Prominent `56px` (`lg`) brand logos layered on real food photography, `.theme-band` Taste Profile doorway, and verified product photos.
4. **`/map`:** Brand logos inside Global Menu Comparator chain tabs, `.theme-band` country compare bar, uniform-colored US map pin, and photo/logo-backed Worldwide Drops cards.
5. **`/polls`:** Full product photography across active poll options (BrandLogo fallback only).
