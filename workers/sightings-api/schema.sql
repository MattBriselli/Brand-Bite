-- Cloudflare D1 Schema for BrandBite Community Sightings
CREATE TABLE IF NOT EXISTS sightings (
  id TEXT PRIMARY KEY,
  brand_slug TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  item_name TEXT NOT NULL,
  sighting_type TEXT NOT NULL,
  category TEXT NOT NULL,
  location TEXT,
  price TEXT,
  notes TEXT NOT NULL,
  spotted_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sightings_status_created
  ON sightings (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sightings_brand_status
  ON sightings (brand_slug, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sightings_ip_created
  ON sightings (ip_hash, created_at DESC);

-- Cloudflare D1 Schema for Fully Pseudonymized Article Comments (Zero PII)
-- pseudo_id is a one-way keyed HMAC-SHA256 derived using a Worker Secret.
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  pseudo_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_avatar TEXT NOT NULL,
  is_author INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_comments_slug_status_created
  ON comments (article_slug, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_comments_pseudo_created
  ON comments (pseudo_id, created_at DESC);

-- Cloudflare D1 Schema for Fully Pseudonymized Comment Likes (Zero PII)
CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id TEXT NOT NULL,
  pseudo_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (comment_id, pseudo_id)
);

CREATE INDEX IF NOT EXISTS idx_comment_likes_comment
  ON comment_likes (comment_id);

-- Cloudflare D1 Schema for "I Tried It" / "Want to Try" Special Reactions
CREATE TABLE IF NOT EXISTS reactions (
  item_id TEXT NOT NULL,
  reaction_type TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (item_id, reaction_type, voter_hash)
);

CREATE INDEX IF NOT EXISTS idx_reactions_item
  ON reactions (item_id, reaction_type);

-- Cloudflare D1 Schema for Card-Level Click Tracking (Trending Signal)
CREATE TABLE IF NOT EXISTS card_clicks (
  item_id TEXT NOT NULL,
  brand_slug TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  day_bucket TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (item_id, voter_hash, day_bucket)
);

CREATE INDEX IF NOT EXISTS idx_card_clicks_created
  ON card_clicks (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_card_clicks_item
  ON card_clicks (item_id, created_at DESC);

-- Cloudflare D1 Schema for Fully Pseudonymized Upvotes (No Downvotes, Zero PII)
CREATE TABLE IF NOT EXISTS upvotes (
  item_id TEXT NOT NULL,
  pseudo_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (item_id, pseudo_id)
);

CREATE INDEX IF NOT EXISTS idx_upvotes_item
  ON upvotes (item_id);

CREATE INDEX IF NOT EXISTS idx_upvotes_created
  ON upvotes (created_at DESC);

-- Cloudflare D1 Schema for Pseudonymized Users (New vs Returning Tracking, Zero PII)
CREATE TABLE IF NOT EXISTS users (
  pseudo_id TEXT PRIMARY KEY,
  handle TEXT NOT NULL,
  avatar_seed TEXT NOT NULL,
  is_author INTEGER NOT NULL DEFAULT 0,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  login_count INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_users_last_seen
  ON users (last_seen_at DESC);

CREATE TABLE IF NOT EXISTS user_login_days (
  pseudo_id TEXT NOT NULL,
  day_bucket TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  PRIMARY KEY (pseudo_id, day_bucket)
);

CREATE INDEX IF NOT EXISTS idx_user_login_days_day
  ON user_login_days (day_bucket DESC);

-- Cloudflare D1 Schema for Auth-State Pageview Telemetry (Logged In vs Logged Out, Zero PII)
CREATE TABLE IF NOT EXISTS auth_pageviews_hourly (
  hour_bucket TEXT NOT NULL,
  auth_state TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  visits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hour_bucket, auth_state)
);

CREATE TABLE IF NOT EXISTS auth_pageviews_paths (
  day_bucket TEXT NOT NULL,
  auth_state TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_bucket, auth_state, path)
);

CREATE TABLE IF NOT EXISTS auth_pageviews_geo (
  day_bucket TEXT NOT NULL,
  auth_state TEXT NOT NULL,
  country TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day_bucket, auth_state, country)
);

CREATE TABLE IF NOT EXISTS auth_pageviews_visitors (
  day_bucket TEXT NOT NULL,
  auth_state TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  PRIMARY KEY (day_bucket, auth_state, visitor_hash)
);

-- Cloudflare D1 Schema for Site-Wide Community Polls (1 vote per voter per poll, Zero PII)
CREATE TABLE IF NOT EXISTS poll_votes (
  poll_id TEXT NOT NULL,
  option_id TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (poll_id, voter_hash)
);

CREATE INDEX IF NOT EXISTS idx_poll_votes_poll_option
  ON poll_votes (poll_id, option_id);

-- Cloudflare D1 Schema for Card View Telemetry (By User, By Card, By Brand, Zero PII)
CREATE TABLE IF NOT EXISTS card_views (
  day_bucket TEXT NOT NULL,
  item_id TEXT NOT NULL,
  card_title TEXT NOT NULL,
  brand_slug TEXT NOT NULL,
  brand_name TEXT NOT NULL,
  card_type TEXT NOT NULL DEFAULT 'live',
  viewer_key TEXT NOT NULL,
  pseudo_id TEXT,
  auth_state TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 1,
  first_viewed_at TEXT NOT NULL,
  last_viewed_at TEXT NOT NULL,
  PRIMARY KEY (day_bucket, item_id, viewer_key)
);

CREATE INDEX IF NOT EXISTS idx_card_views_day
  ON card_views (day_bucket DESC);

CREATE INDEX IF NOT EXISTS idx_card_views_item
  ON card_views (item_id, day_bucket DESC);

CREATE INDEX IF NOT EXISTS idx_card_views_brand
  ON card_views (brand_slug, day_bucket DESC);

CREATE INDEX IF NOT EXISTS idx_card_views_pseudo
  ON card_views (pseudo_id, day_bucket DESC);

-- Cloudflare D1 Schema for User Followed Brands (Zero PII, keyed by pseudo_id)
CREATE TABLE IF NOT EXISTS user_followed_brands (
  pseudo_id TEXT NOT NULL,
  brand_slug TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (pseudo_id, brand_slug)
);

CREATE INDEX IF NOT EXISTS idx_followed_brands_pseudo
  ON user_followed_brands (pseudo_id, created_at DESC);

-- Cloudflare D1 Schema for User Personalization & Alert Watermark (Zero PII)
CREATE TABLE IF NOT EXISTS user_preferences (
  pseudo_id TEXT PRIMARY KEY,
  last_alerts_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  hub_layout_json TEXT,
  dietary_prefs_json TEXT
);

-- Cloudflare D1 Schema for Ephemeral 6-Digit Email Login Codes (Zero raw email stored!)
-- Stores only a keyed HMAC of the email + HMAC of the 6-digit code, deleted immediately on verify.
CREATE TABLE IF NOT EXISTS email_login_codes (
  email_hmac TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_codes_expires
  ON email_login_codes (expires_at);

CREATE INDEX IF NOT EXISTS idx_email_codes_ip_created
  ON email_login_codes (ip_hash, created_at DESC);

-- Cloudflare D1 Schema for Lightweight Daily-Aggregated Feature Telemetry (Zero PII)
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

CREATE TABLE IF NOT EXISTS auth_funnel_daily (
  day_bucket TEXT NOT NULL,
  step TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, step)
);

CREATE TABLE IF NOT EXISTS search_queries_daily (
  day_bucket TEXT NOT NULL,
  query_norm TEXT NOT NULL,
  zero_results INTEGER NOT NULL DEFAULT 0,
  searches INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, query_norm, zero_results)
);

CREATE INDEX IF NOT EXISTS idx_search_queries_daily_day
  ON search_queries_daily (day_bucket DESC);

CREATE TABLE IF NOT EXISTS newsletter_signups_daily (
  day_bucket TEXT NOT NULL,
  placement TEXT NOT NULL,
  signups INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, placement)
);

CREATE TABLE IF NOT EXISTS share_clicks_daily (
  day_bucket TEXT NOT NULL,
  path TEXT NOT NULL,
  channel TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, path, channel)
);

CREATE INDEX IF NOT EXISTS idx_share_clicks_daily_day
  ON share_clicks_daily (day_bucket DESC);

CREATE TABLE IF NOT EXISTS outbound_clicks_daily (
  day_bucket TEXT NOT NULL,
  surface TEXT NOT NULL,
  brand_slug TEXT NOT NULL,
  item_slug TEXT NOT NULL DEFAULT '',
  target_host TEXT NOT NULL DEFAULT '',
  clicks INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, surface, brand_slug, item_slug, target_host)
);

CREATE INDEX IF NOT EXISTS idx_outbound_clicks_daily_day
  ON outbound_clicks_daily (day_bucket DESC);

-- Site-Wide Daily-Aggregated UI Click Telemetry (Nav, Shelves, Cards, CTAs — Zero PII)
CREATE TABLE IF NOT EXISTS ui_clicks_daily (
  day_bucket TEXT NOT NULL,
  page_path TEXT NOT NULL,
  section TEXT NOT NULL,
  element_type TEXT NOT NULL,
  label TEXT NOT NULL,
  target_path TEXT NOT NULL DEFAULT '',
  clicks INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, page_path, section, element_type, label, target_path)
);

CREATE INDEX IF NOT EXISTS idx_ui_clicks_daily_day
  ON ui_clicks_daily (day_bucket DESC);

CREATE INDEX IF NOT EXISTS idx_ui_clicks_daily_section
  ON ui_clicks_daily (section, day_bucket DESC);

-- Cloudflare D1 Schema for 1-5 Star Flavor / Drop Ratings (Collaborative Filtering, Zero PII)
CREATE TABLE IF NOT EXISTS item_ratings (
  item_id TEXT NOT NULL,
  flavor_key TEXT NOT NULL DEFAULT 'overall',
  brand_slug TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  user_id TEXT,
  rating INTEGER NOT NULL,
  note TEXT,
  label TEXT NOT NULL DEFAULT '',
  brand TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (item_id, flavor_key, voter_hash)
);

CREATE INDEX IF NOT EXISTS idx_item_ratings_item
  ON item_ratings (item_id, flavor_key);

CREATE INDEX IF NOT EXISTS idx_item_ratings_voter
  ON item_ratings (voter_hash, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_item_ratings_user
  ON item_ratings (user_id, updated_at DESC);

-- Cloudflare D1 Schema for Cross-Device Flavor Watchlist (Zero PII, keyed by pseudo_id)
CREATE TABLE IF NOT EXISTS user_flavor_watchlist (
  pseudo_id TEXT NOT NULL,
  catalog_id TEXT NOT NULL,
  flavor_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  brand TEXT NOT NULL,
  brand_slug TEXT NOT NULL,
  status_at_save TEXT NOT NULL DEFAULT 'upcoming',
  window_label TEXT,
  added_at TEXT NOT NULL,
  PRIMARY KEY (pseudo_id, catalog_id, flavor_slug)
);

CREATE INDEX IF NOT EXISTS idx_watchlist_pseudo
  ON user_flavor_watchlist (pseudo_id, added_at DESC);

-- Site Feedback Submissions (footer Send Feedback modal -> emailed to owner)
CREATE TABLE IF NOT EXISTS site_feedback (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL DEFAULT 'general',
  message TEXT NOT NULL,
  reply_email TEXT,
  page_path TEXT,
  ip_hash TEXT,
  emailed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_feedback_created
  ON site_feedback (created_at DESC);

-- Brand-Direct Newsletter & Promo Drops ingested via drops@eatbrandbite.com Email Worker
CREATE TABLE IF NOT EXISTS brand_drop_emails (
  id TEXT PRIMARY KEY,
  from_address TEXT NOT NULL,
  from_name TEXT,
  sender_domain TEXT,
  subject TEXT NOT NULL,
  received_at TEXT NOT NULL,
  text_body TEXT,
  extracted_links_json TEXT,
  extracted_images_json TEXT,
  extracted_codes_json TEXT,
  is_confirmation INTEGER NOT NULL DEFAULT 0,
  processed INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_brand_drop_emails_received
  ON brand_drop_emails (received_at DESC);

-- Rolling 48h salted hashes of owner IPs (shared with God Mode) so logged-out / incognito
-- owner & QA sessions on the owner's network never pollute public analytics.
CREATE TABLE IF NOT EXISTS owner_ip_hashes (
  ip_hash TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'god_mode',
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);




