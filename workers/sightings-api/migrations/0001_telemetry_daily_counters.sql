-- Migration: Lightweight daily-aggregated telemetry counters (Zero PII, 1 row per day/key)

-- 1. Promo code copy clicks
CREATE TABLE IF NOT EXISTS promo_code_copies (
  day_bucket TEXT NOT NULL,
  brand_slug TEXT NOT NULL,
  promo_code TEXT NOT NULL,
  article_slug TEXT NOT NULL DEFAULT '',
  copies INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, brand_slug, promo_code, article_slug)
);

CREATE INDEX IF NOT EXISTS idx_promo_code_copies_day
  ON promo_code_copies (day_bucket DESC);

-- 2. Pseudonymization / login interstitial funnel
-- step IN ('interstitial_shown', 'auth_started', 'handle_shown', 'completed')
CREATE TABLE IF NOT EXISTS auth_funnel_daily (
  day_bucket TEXT NOT NULL,
  step TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, step)
);

-- 3. On-site search queries (debounced, normalized)
CREATE TABLE IF NOT EXISTS search_queries_daily (
  day_bucket TEXT NOT NULL,
  query_norm TEXT NOT NULL,
  zero_results INTEGER NOT NULL DEFAULT 0,
  searches INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, query_norm, zero_results)
);

CREATE INDEX IF NOT EXISTS idx_search_queries_daily_day
  ON search_queries_daily (day_bucket DESC);

-- 4. Newsletter signup placement attribution
CREATE TABLE IF NOT EXISTS newsletter_signups_daily (
  day_bucket TEXT NOT NULL,
  placement TEXT NOT NULL,
  signups INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, placement)
);

-- 5. Share / copy-link clicks
CREATE TABLE IF NOT EXISTS share_clicks_daily (
  day_bucket TEXT NOT NULL,
  path TEXT NOT NULL,
  channel TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, path, channel)
);

CREATE INDEX IF NOT EXISTS idx_share_clicks_daily_day
  ON share_clicks_daily (day_bucket DESC);
