# BrandBite (`eatbrandbite.com`)

**Live fast-food & packaged-snack drops across 168 chains and brands — with Menu Trackers, `/deals`, shareable Taste Profiles & Taste Twin matching, cross-device Flavor Watchlist drop alerts, weekly rotating specials, community polls, verified promo codes, and full-context Originals.**

Live at **[https://eatbrandbite.com](https://eatbrandbite.com)** · Follow **[@eatbrandbite.com](https://bsky.app/profile/eatbrandbite.com)** on Bluesky and **[@eat.brand.bite](https://www.instagram.com/eat.brand.bite/)** on Instagram & Threads.

---

## Highlights & Engineering

- **Menu Trackers Hub (`/trackers`) & Brand Catalogs:** 10 tracked rotating menus / 141 items (Crumbl, Trader Joe's, Aldi, Costco, Insomnia Cookies, Jeni's, Salt & Straw, PopUp Bagels, Krispy Kreme, Magnolia Bakery) with real Cloudflare R2 WebP photography, star ratings, *I Tried It* / *Want to Try* reactions, and Flavor Watchlist drop alerts.
- **Shareable Taste Profiles & Taste Twin Matching (`/taste`):** Cross-device synced flavor ratings, Taste DNA summaries, shareable profile links, Taste Twin compatibility matching, and D1-backed Flavor Watchlist (`/me/watchlist`) with Kit tag alerts.
- **Personalized Brand Following & In-Site Drop Alerts:** Readers can follow up to 50 chains and snack brands immediately (guest `localStorage` with seamless merge on sign-in), filter by **Following** (including brand crossovers), and receive deduplicated drop alerts synced across devices.
- **Zero-PII Pseudonymized Accounts & Bot-Filtered Telemetry (`workers/sightings-api` → `api.eatbrandbite.com`):** Cloudflare Worker + **Cloudflare D1** backend powering Google email-only sign-in, 6-digit email code auth, HMAC-derived anonymous personas (`bb1.` 180-day sliding sessions), followed brands, synced ratings & watchlist, upvotes, threaded comments, community polls, reader sightings, and bot-filtered daily D1 feature counters (promo code copies, auth funnel, search queries, newsletter placements, share clicks).
- **Live Wire, Dedicated Deals & Weekly Polls (`/live`, `/deals`, `/specials`, `/polls`, `/brands/[slug]`):** Aggregates, filters, and deduplicates menu drops, deals, and brand collaborations across 168 tracked U.S. chains and snack brands with Card & Concise modes, verified promo codes, and rotating Weekly & Evergreen matchup polls.
- **BrandBite Originals, *The Daily Bite* & Crossovers (`/reviews`, `/crossovers`):** Full-context menu guides, *The Daily Bite* roundup series, verified promo code roundups, brand crossovers, and first-hand reviews with R2 WebP photo uploads (`scripts/upload-review-photo.mjs`) and 7-day semantic topic deduplication (`scripts/topic-dedupe.mjs`).
- **Full Static SSR HTML, SEO & AI Agent Discovery (`/llms.txt`, `/llms-full.txt`, `/catalogs.json`, `/feed.json`, `/rss.xml`, `/live.xml`, `/polls.json`):** Build-time generation of structured markdown corpora, Menu JSON-LD & AI-agent catalog feeds, RFC 8288 discovery headers (`scripts/site-worker.mjs`), and complete Schema.org JSON-LD across 200+ static pages.
- **Multi-Channel Publishing Pipeline (`scripts/`):** Platform-native social formatting (Bluesky, Threads, and URL-free Instagram carousels) and ad-free **The Weekly Bite** newsletter drafting (Kit).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15 (App Router, static SSR export), React 19, TypeScript, Tailwind CSS |
| Edge Hosting & Media | Cloudflare Workers Static Assets (`wrangler.jsonc`, `scripts/site-worker.mjs`) + Cloudflare R2 (WebP photography) |
| Community, Personalization & Telemetry API | Cloudflare Workers + Cloudflare D1 + Workers AI (`workers/sightings-api/`) |
| Newsletter & Socials | Kit API, Bluesky AT Protocol, Meta Graph API (Instagram & Threads) |

---

## Repository Structure

```text
├── src/app/            # Next.js App Router pages (/, /live, /trackers, /deals, /specials, /taste, /polls, /crossovers, /brands, /reviews, /about, /newsletter, /press, /privacy)
├── src/components/     # Feed, Menu Trackers, Taste Profile, Flavor Star Rater, Watchlist alerts, Brand hubs, Polls, My BrandBite drawer & auth modals
├── workers/            # Cloudflare Worker + D1 API for auth, follows, watchlist, ratings, alerts, polls, upvotes, comments & daily telemetry
├── scripts/            # Live feed sync, R2 WebP photo uploader, 7-day topic deduplication, agent/catalog feeds, poll rotation, newsletter & socials
├── public/             # Static assets, live feed JSON, robots.txt & generated AI/catalog/RSS/JSON feeds
└── wrangler.jsonc      # Cloudflare Workers Static Assets deployment config
```

---

## Local Development

```bash
npm install
npm run dev
```

### Common Scripts

```bash
npm run build              # Generate AI/catalog/RSS/JSON agent feeds + Next.js static export into ./out
npm run lint               # ESLint checks
npm run sync-feeds         # Sync and filter live news wire feeds
npm run new-review         # Interactive CLI wizard to draft a first-hand review
npm run draft-newsletter   # Draft The Weekly Bite newsletter
npm run draft-socials      # Generate platform-formatted social drafts
```
