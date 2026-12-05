# BrandBite (`eatbrandbite.com`)

**Live fast-food & packaged-snack drops across 168 chains and brands — with personalized brand following, in-site drop alerts, weekly rotating specials, community polls, verified promo codes, and full-context Originals.**

Live at **[https://eatbrandbite.com](https://eatbrandbite.com)** · Follow **[@eatbrandbite.com](https://bsky.app/profile/eatbrandbite.com)** on Bluesky and **[@eat.brand.bite](https://www.instagram.com/eat.brand.bite/)** on Instagram & Threads.

---

## Highlights & Engineering

- **Personalized Brand Following & In-Site Drop Alerts:** Readers can follow up to 50 chains and snack brands immediately (guest `localStorage` with seamless merge on sign-in), filter by **Following** (including brand crossovers), and receive deduplicated drop alerts that start at 0 unread and build progressively as new articles roll in.
- **Zero-PII Pseudonymized Accounts (`workers/` → `api.eatbrandbite.com`):** Cloudflare Worker + **Cloudflare D1** backend powering Google email-only sign-in, 6-digit email code auth, HMAC-derived anonymous personas (`bb1.` 180-day sliding sessions), followed brands, alert read watermarks, upvotes, threaded comments, community polls, and reader sightings — zero real names or emails stored or displayed.
- **Live Fast-Food & Snack Wire (`/live`, `/brands/[slug]`):** Aggregates, filters, and deduplicates menu drops, deals, and brand collaborations across 168 tracked U.S. chains and snack brands with Card & Concise modes, verified promo codes, and direct official links.
- **Weekly Rotating Specials & Community Polls (`/specials`, `/polls`):** Live rotating menus (Crumbl, PopUp Bagels, Trader Joe's, Insomnia Cookies, Jeni's, Salt & Straw, Magnolia Bakery) with *I Tried It* / *Want to Try* reactions, plus rotating Weekly & Evergreen community matchup polls with unvoted-first delivery.
- **BrandBite Originals & Crossovers (`/reviews`, `/crossovers`):** Full-context menu guides, verified promo code roundups, brand crossovers, and honest taste-test reviews — backed by 7-day semantic topic deduplication (`scripts/topic-dedupe.mjs`) so topics never repeat within the same week.
- **SEO & AI Agent Discovery (`/llms.txt`, `/llms-full.txt`, `/feed.json`, `/rss.xml`, `/live.xml`, `/polls.json`):** Build-time generation of structured markdown corpora, JSON/RSS feeds, RFC 8288 discovery headers (`scripts/site-worker.mjs`), and complete Schema.org JSON-LD across 200+ static pages.
- **Multi-Channel Publishing Pipeline (`scripts/`):** Platform-native social formatting (Bluesky, Threads, and URL-free Instagram carousels) and ad-free **The Weekly Bite** newsletter drafting (Kit).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15 (App Router, static export), React 19, TypeScript, Tailwind CSS |
| Edge Hosting | Cloudflare Workers Static Assets (`wrangler.jsonc`, `scripts/site-worker.mjs`) |
| Community & Personalization API | Cloudflare Workers + Cloudflare D1 + Workers AI (`workers/sightings-api/`) |
| Newsletter & Socials | Kit API, Bluesky AT Protocol, Meta Graph API (Instagram & Threads) |

---

## Repository Structure

```text
├── src/app/            # Next.js App Router pages (/, /live, /specials, /polls, /crossovers, /brands, /reviews, /press, /privacy)
├── src/components/     # Feed, brand hubs, specials, polls, follow buttons, My BrandBite drawer & auth modals
├── workers/            # Cloudflare Worker + D1 API for auth, followed brands, alerts, polls, upvotes & comments
├── scripts/            # Live feed sync, 7-day topic deduplication, agent feeds, poll rotation, newsletter & socials
├── public/             # Static assets, live feed JSON, robots.txt & generated AI/RSS/JSON feeds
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
npm run build              # Generate AI/RSS/JSON agent feeds + Next.js static export into ./out
npm run lint               # ESLint checks
npm run sync-feeds         # Sync and filter live news wire feeds
npm run new-review         # Interactive CLI wizard to draft a first-hand review
npm run draft-newsletter   # Draft The Weekly Bite newsletter
npm run draft-socials      # Generate platform-formatted social drafts
```
