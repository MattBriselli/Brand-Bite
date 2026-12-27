# BrandBite Design Ethos: The Supermarket Front Page

BrandBite sits at the intersection of **fast-food journalism** and **everyday grocery/menu discovery**. Our layout rules combine three proven attention disciplines:

1. **Newspaper Front-Page Design** *(Poynter EyeTrack, Mario Garcia modular broadsheet)*
2. **Grocery Store Merchandising** *(Decompression Zone, Eye-Level = Buy-Level, Endcaps, Brand Blocking, Perimeter Loop)*
3. **Editorial UX & Choice-Load Science** *(Hick's Law, Variable Card Density, Magazine Visual Pacing)*

---

## The 6 Core Rules

### 1. One Undisputed Centerpiece (Newspaper CVI + Eye-Level Buy-Level)
- Every top-level page gets **one clear Center of Visual Impact (CVI)** above the fold — never three competing banners of equal weight.
- On the homepage, the Lead Story commands **8 of 12 columns** (large appetizing product photo, crisp brand logo, bold headline, 1-line hook, clear CTA), flanked by a tight **4-column "Today's Top Bites" rail** of 4 scannable headlines.
- *Poynter EyeTrack:* Eyes lock onto the dominant food photo or brand mark first, then the headline, and almost never read dense gray blurbs before deciding to click.

### 2. Respect the Decompression Zone (Zero Doorway Clutter)
- Grocery stores keep the first 15 feet inside the door clear so shoppers orient themselves before making choices.
- Never dump search inputs, multi-row filter bars, sort switches, or account-customization toolbars at the top of the homepage. Keep heavy filtering inside dedicated aisles (`/live`, `/brands`, `/deals`, `/trackers`).

### 3. Endcap Zoning & Strict Choice Caps (Hick's Law)
- Like grocery endcaps, every homepage band serves **one focused job**, caps visible items at **3–4 cards (1 clean row)**, and offers **one unmistakable doorway** into its deeper aisle (`/specials`, `/trackers`, `/brands`, `/deals`, `/map`, `/polls`, `/live`).
- Never repeat the same module twice on one page (e.g., no duplicate Specials or Polls inside feeds).

### 4. Brand Blocking (Logo-First Visual Anchors)
- Shoppers recognize a brand mark in milliseconds, far faster than reading a 10-word headline.
- Use crisp, high-resolution `BrandLogo` anchors (`40–64px`, never blurry favicons) on brand aisles, endcaps, deal codes, early sightings, and matchup polls so the page scans visually like a well-stocked shelf.

### 5. Variable Density & Magazine Pacing
- Never stack two identical 4-column card grids back-to-back.
- Deliberately alternate visual shapes and whitespace (`space-y-10 sm:space-y-14`):
  1. **Asymmetric Broadsheet Split (8 + 4)** — Hero Centerpiece + Top Bites Rail
  2. **Pure Visual Brand Shelf** — 8 crisp BrandLogos (zero body copy)
  3. **4-Card Visual Endcap** — Specials On Now
  4. **2-Column Interactive Palette Cleanser** — 1 Live Poll + Verified Deals & Global Map spotlights
  5. **3-Card Sneak Peek Row** — Coming Soon & Early Sightings
  6. **4-Card Photo Row** — Interactive Menu Trackers (zero orphan wrap)
  7. **2-Column Broadsheet Digest** — 6 crisp wire headlines leading to `/live`
  8. **Checkout Lane** — Compact Social & Newsletter follow bar

### 6. Trail-Making Over Dead Ends (Multi-Click Session Depth)
- The homepage is a **front page and store directory**, not a 3,000-item dumping ground.
- Every zone should pull curious readers one click deeper into a focused destination (an original review, a brand hub, a menu tracker, a live poll, or the global map) where related trails keep them exploring.

---

## Next-Phase Rollout Across Aisles
Apply the same ethos sequentially after the main page:
1. **`/deals`:** Add crisp `BrandLogo` badges to Verified Promo Codes and deal cards; surface top code as a clear hero endcap.
2. **`/brands`:** Anchor directory cards around larger `56–64px` brand logos so brand identity outweighs nested thumbnails.
3. **`/trackers`:** Scale tracker hero logos to `48–56px` and keep card density crisp.
4. **`/map`:** Add brand logos to Worldwide Drops and chain comparison tabs.
5. **`/polls`:** Keep `40px` brand logos on matchup options with generous breathing room between active vs. archived polls.
