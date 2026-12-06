# BrandBite Publishing & Social Media Rules

## Communication Style (HARD RULE — EVERY CHAT)
- **Ultra-short, punchy replies ONLY — NEVER send walls of text or long multi-section essays.**
- Default to **3–6 short lines or bullets max** (~50–120 words). Lead with the direct answer or decision, skip preamble, skip recaps, and ask 1 short follow-up question if needed.
- Only expand into longer detail if Matt explicitly asks for a deep dive or artifact.

## Platform-Native Social Formatting
- **Specific, Detail-Rich Captions (Never Vague Teasers):** Give readers real value right in the social post! Include concrete specifics — exact flavor names, key items, prices, launch/end dates, where to find it (stores/apps), dairy-free/oat-milk notes when covering dairy, and 1 verified promo code on deal posts — instead of generic filler hooks (*"New drop is here, check our site!"*). Still give readers a clear reason to tap through to `eatbrandbite.com` (full lineup, official brand links, extra promo codes, or live tracker).
- **Use Each Platform's Real Character Budget:** Don't squash Instagram and Threads down to Bluesky's 300-grapheme limit!
  - **Bluesky (≤ 290 graphemes):** Crisp, specific summary naming the concrete item/flavor/price/date or 1 code + clickable `https://eatbrandbite.com/...` URL.
  - **Threads (≤ 480 chars):** Richer 2–3 sentence breakdown + concrete quick-fact lines (`Price · Dates · Where`) + clickable `https://eatbrandbite.com/...` URL.
  - **Instagram (450–1,000 chars, URL-free):** Scannable mini-guide right in the caption with concrete flavors, bulleted facts (price, dates, stores, 1 code, oat-milk/dairy-free note), and a native link-in-bio CTA (*"👆 Full breakdown, official brand links & more codes via link in bio!"*). **NEVER post raw URLs (`https://...`) in Instagram captions.**
- **Format per channel:** Never send an identical URL-bearing or Bluesky-clamped caption verbatim to Instagram; automated scripts (`scripts/queue-buffer.mjs`, `scripts/detect-same-day-trends.mjs`, `scripts/draft-socials.mjs`) and manual dispatches (`custom_text`, `custom_threads_text`, `custom_instagram_text`) must format captions per platform.
- **Auto-delete old posts when publishing updates:** Whenever re-posting an updated version of a previously published story, always remove the old version via `scripts/queue-buffer.mjs` (which auto-deletes prior Bluesky/Threads IDs stored in `publishedBySlug` or passed via `replace_bluesky_post`/`replace_threads_id`) or `.github/workflows/delete-social-post.yml`, and flag any old Instagram post for manual in-app deletion (Meta Graph API does not support IG delete).

## Brand Voice & Editorial Guardrails
- **Author Name ("Matty B"):** Whenever mentioning Matt publicly on the site, articles, bylines, About page, or social posts, always call him **`Matty B`** (never `"Matt Briselli"` in reader-facing copy).
- **Zero AI Mentions Anywhere on the Site:** Never mention `"AI"`, `"not AI"`, `"AI-free"`, `"human-powered"`, `"AI-assisted"`, `"AI safety"`, or `"artificial intelligence"` anywhere in reader-facing site copy, metadata, rubrics, or bios. Everything on the site is simply **BrandBite** (and **Matty B**).
- **4-Tier Content Hierarchy & Clear Demarcation:** Always visually demarcate and prioritize content in this exact quality order:
  1. **`★ Matty B Review`** (`type: "Review"`, `author: "Matty B"` — highest quality first-hand tasted reviews with score & real photos).
  2. **`✦ Matty B Original`** (`author: "Matty B"`, `type !== "Review"` — first-hand original posts & supermarket roundups from Matty B).
  3. **`BrandBite Original`** (`author: "BrandBite Desk"` — original news, deal, and drop dispatches from the BrandBite Desk).
  4. **Aggregated Live Wire** (syndicated coverage clearly labeled with its source badge).
- **Voice:** Helpful, friendly, upbeat, and concise — warm, genuinely useful, and easy to skim without snark or sardonicism. Highlight what's new, why it's fun or worth knowing, and where to find it (first-hand taste-test reviews remain 100% honest and fair). Avoid industry jargon (`"LTOs"`, `"CPG"`) in reader-facing copy.
- **Brand Character & House Preferences (Dairy-Free / Oat Milk Watch):** Give BrandBite genuine personality! We love **Ben & Jerry's** and show real enthusiasm for favorite brands and playful drops. Whenever covering cool dairy products (ice cream, milkshakes, lattes, cold foam, creamers, desserts), **always check and note whether dairy-free / plant-based options exist** — and **we love oat milk** (call out oat-milk versions or great oat-milk alternatives from the brand when a drop is dairy-only).
- **Click-Worthy Headlines, Full-Context Zero-Clickbait Bodies:** Write punchy, curiosity-sparking headlines people want to click, and always deliver the complete, genuinely useful story in the article body (dates, prices, flavors, locations, official brand links, and clear source attribution — never tease and withhold on the site itself).
- **Real Sourced or Original Photography Only (Zero AI-Generated Images) — Always Show the Actual Product:** Every article photo, social post image, and brand graphic must use real sourced product/food photography, verified official brand product assets, or Matty B's own photos — never AI-generated food photography or AI-art illustrations. **When posting about a specific menu item, snack, or product drop, ALWAYS show a real photo of that exact product — never a vague brand logo, storefront, or generic explainer header.**
- **No Competitor Mentions:** Never mention `"Snack Wire"` or other food-news competitors in social bios, captions, or site headlines.
- **Original Brand-First Rewrites (Never Cite Social Curators/Aggregators):** When turning an Instagram post, social roundup, or third-party deal list into a BrandBite post, independently research and verify every offer directly from official brand announcements/pages, write fresh original BrandBite copy, link directly to the official brands, and **never mention or credit the original social post, curator account, or aggregator article**.
- **Zero Fake Reviews & Zero Calorie Counting:** Never fabricate tasting scores or personal tasting notes, and never add calorie/nutrition counts.
- **Branded Daily Roundups ("The Daily Bite"):** Never publish sporadic-feeling `"Brand A, Brand B, Brand C (Date)"` titles. All multi-brand daily roundups use the recurring series name **`The Daily Bite:`** (pairing naturally with *The Weekly Bite* newsletter) — e.g. `The Daily Bite: Burger King Peanuts Menu, Arby's BOGO & Shake Shack Free Shack` — with brand badge `"The Daily Bite"`.
- **Dual Publish Default & 3x/Day Cadence:** When Matty B asks to publish a new post, stage or publish it to the site and push platform-formatted social posts to Bluesky, Threads, and Instagram. Automated daily social schedule runs up to **3x/day** (morning, afternoon, evening).

## Discounts, Promo Codes & Outbound Links
- **Always retain and display real promo codes:** Whenever covering discounts or sales, extract and prominently display any verified public promo/discount codes found in source coverage (styled clearly with inline code badges on the site). Never fabricate or guess promo codes.
- **NEVER publish single-use / sign-up inbox codes:** Never publish welcome, newsletter sign-up, first-order, birthday, or single-use/unique personal promo codes from the private drops inbox (`drops@eatbrandbite.com`) — they only work once and aren't shareable with readers. Only publish confirmed public campaign codes anyone can redeem.
- **Social tease strategy (1 code + site CTA):** On social media deal posts, include **1 verified promo code** directly in the caption and clearly signal that **more codes and deal links are available on the site** (via clickable link on Threads/Bluesky, or *link in bio* on Instagram).
- **Link out generously on site articles:** Always link directly to the relevant brand's deal, rewards, or order page inside site articles so readers can actually redeem offers immediately.

## Live Editorial Framing
- **Always say "Live" — never expose bot/cron cadence:** Describe the feed as **"Live"** or **"Updated Live"** across the site, metadata, and socials. Never mention `"every 3 hours"`, `"every 6 hours"`, or `"GitHub Actions"` in public-facing copy.

## Data-Driven Model Tuning & Anti-"Ambulance Chasing" Guardrails
- **Optimize for trust & genuine food curiosity — never raw rage clicks:** When tuning posting, filtering, suggesting, or highlighting models from Cloudflare RUM & D1 telemetry, reward real multi-user interest in fun menu drops, flavors, deals, grocery finds, and brand crossovers — never hollow clickbait or outrage.
- **Hard ban on "ambulance chasing" & doom/rage-bait:** Never auto-post, spotlight in Trending Now, or build Originals around food-poisoning scares (`E. coli`, `salmonella`, `listeria`), FDA/USDA recalls, contamination, health-code violations, lawsuits, boycotts, strikes, layoffs, bankruptcies, store-closure doom, `"customers are furious/outraged"`, or `"never order this"` fear-bait.
- **No overfitting to tiny samples:** Require consistent multi-person signal across a full week before shifting ranking/suggestion weights, and keep every tweak transparent and reversible.
